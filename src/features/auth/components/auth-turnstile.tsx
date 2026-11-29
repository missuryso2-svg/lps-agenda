"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { turnstileOrigin } from "@/lib/security/csp";

export type AuthChallenge = { siteKey: string };

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    size: "flexible";
    language: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
    "timeout-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window { turnstile?: TurnstileApi }
}

const subscribeToDocument = () => () => {};
const serverNonce = () => undefined;
// The CSP of a document persists across Next client-side navigation.
const documentNonce = () => document.documentElement.dataset.lpsAuthTurnstile === "on"
  ? document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || null
  : null;

function Widget({ challenge, onToken }: {
  challenge: AuthChallenge;
  onToken: (token: string | undefined) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const nonce = useSyncExternalStore(subscribeToDocument, documentNonce, serverNonce);

  useEffect(() => {
    if (nonce !== null) return;
    const [initial] = performance.getEntriesByType("navigation");
    if (initial && initial.name !== window.location.href) window.location.reload();
  }, [nonce]);

  useEffect(() => {
    if (!ready || !container.current || !window.turnstile) return;
    const api = window.turnstile;
    const result = (token?: string) => {
      onToken(token);
      setFailed(!token);
    };
    const id = api.render(container.current, {
      sitekey: challenge.siteKey,
      size: "flexible",
      language: "pt-br",
      callback: result,
      "expired-callback": () => result(),
      "error-callback": () => result(),
      "timeout-callback": () => result(),
    });
    return () => api.remove(id);
  }, [challenge.siteKey, onToken, ready]);

  return (
    <div className="min-w-0">
      {nonce && <Script
        src={turnstileOrigin + "/turnstile/v0/api.js?render=explicit"}
        nonce={nonce}
        onReady={() => setReady(true)}
        onError={() => { onToken(undefined); setFailed(true); }}
      />}
      <div ref={container} />
      {(failed || nonce === null) && <p role="status" className="account-field-feedback">
        A verificação de segurança está indisponível ou expirou. Aguarde a nova tentativa ou recarregue a página.
      </p>}
    </div>
  );
}

export function useAuthChallenge(challenge: AuthChallenge | undefined, disabled: boolean) {
  const token = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const updateToken = useCallback((value: string | undefined) => {
    token.current = value;
    setReady(Boolean(value));
  }, []);

  return {
    blocked: Boolean(challenge && !ready),
    widget: challenge && !disabled ? <Widget key={attempt} challenge={challenge} onToken={updateToken} /> : null,
    takeToken() {
      const value = token.current;
      updateToken(undefined);
      if (value) setAttempt(previous => previous + 1);
      return value;
    },
  };
}
