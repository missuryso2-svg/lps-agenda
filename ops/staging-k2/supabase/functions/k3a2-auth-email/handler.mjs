const text = new TextEncoder();
const actions = new Map([
  ["signup", { next: "/dashboard", subject: "Confirme sua conta no LPS Agenda" }],
  ["recovery", { next: "/redefinir-senha", subject: "Redefina sua senha do LPS Agenda" }],
]);
const maxBodyBytes = 16_384;
const maxAgeSeconds = 300;
const b64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const error = (status, message) => Response.json({ error: { http_code: status, message } }, { status });
const ok = () => Response.json({});

async function signingKey(secret) {
  const match = /^(?:v1,)?whsec_([A-Za-z0-9+/]+={0,2})$/.exec(secret ?? "");
  if (!match) throw new Error("Invalid hook configuration");
  const bytes = b64(match[1]);
  if (bytes.length < 32) throw new Error("Invalid hook configuration");
  return crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function boundedBody(request) {
  if (Number(request.headers.get("content-length")) > maxBodyBytes || !request.body) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBodyBytes);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length));
      if (length + value.length > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

async function authentic(key, header, id, timestamp, body) {
  const input = text.encode(id + "." + timestamp + "." + body);
  for (const entry of header.split(" ")) {
    const signature = /^v1,([A-Za-z0-9+/]{43}=)$/.exec(entry);
    if (signature && await crypto.subtle.verify("HMAC", key, b64(signature[1]), input)) return true;
  }
  return false;
}

export async function createEmailHandler({ secret, recipient, appOrigin, authOrigin, templates, reserve, complete, send, now = Date.now, onFailure = () => {} }) {
  const key = await signingKey(secret);
  const allowed = recipient?.trim().toLowerCase();
  const linkTemplate = "{{ .ConfirmationURL }}";
  if (!allowed || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(allowed)
      || [...actions.keys()].some(action => templates[action]?.split(linkTemplate).length !== 2)) {
    throw new Error("Invalid hook configuration");
  }

  return async request => {
    if (request.method !== "POST") return error(405, "Método inválido");
    const id = request.headers.get("webhook-id") ?? "";
    const timestamp = request.headers.get("webhook-timestamp") ?? "";
    const signature = request.headers.get("webhook-signature") ?? "";
    if (!/^[\w-]{1,128}$/.test(id) || !/^\d{1,11}$/.test(timestamp) || !signature || signature.length > 512
        || Math.abs(Math.floor(now() / 1000) - Number(timestamp)) > maxAgeSeconds) {
      return error(401, "Solicitação não autenticada");
    }

    let phase = "request";
    try {
      const body = await boundedBody(request);
      if (body === null) return error(413, "Solicitação excede o limite");
      if (!await authentic(key, signature, id, timestamp, body)) return error(401, "Solicitação não autenticada");

      let payload;
      try { payload = JSON.parse(body); } catch { return error(400, "Solicitação inválida"); }
      const email = payload?.user?.email;
      const data = payload?.email_data;
      const action = actions.get(data?.email_action_type);
      if (!action || typeof email !== "string" || email.toLowerCase() !== allowed
          || payload?.user?.new_email || data?.token_new || data?.token_hash_new) {
        return error(403, "Envio não permitido em homologação");
      }
      const token = data.token_hash;
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{24,256}$/.test(token)) {
        return error(400, "Solicitação inválida");
      }
      const redirect = new URL("/auth/callback", appOrigin);
      redirect.searchParams.set("next", action.next);
      if (data.redirect_to !== redirect.href) return error(403, "Retorno não permitido em homologação");

      // Bind both the event and the challenge. Retries with a new webhook ID still share a challenge.
      const fingerprint = async (namespace, value) => {
        const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(namespace + ":" + value)));
        return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
      };
      const [event, challenge] = await Promise.all([
        fingerprint("event", id),
        fingerprint("challenge", JSON.stringify([allowed, data.email_action_type, token])),
      ]);
      phase = "reserve";
      const status = await reserve(event, challenge);
      if (status === "delivered") return ok();
      if (status === "limit") return error(429, "Limite de envio excedido");
      if (status === "duplicate") return error(409, "Solicitação já processada");
      if (status !== "reserved") return error(503, "Envio indisponível");

      phase = "template";
      const link = new URL("/auth/v1/verify", authOrigin);
      link.search = new URLSearchParams({ token, type: data.email_action_type, redirect_to: redirect.href }).toString();
      const html = templates[data.email_action_type].replace(linkTemplate, link.href.replaceAll("&", "&amp;"));
      phase = "provider";
      await send({ to: [allowed], subject: action.subject, html }, challenge);
      phase = "complete";
      await complete(challenge);
      return ok();
    } catch {
      onFailure(phase);
      return error(503, "Envio indisponível");
    }
  };
}

export function resendSender(apiKey, fetcher = fetch) {
  return async (message, challenge) => {
    const result = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: "Bearer " + apiKey,
        "content-type": "application/json",
        "Idempotency-Key": "lps-staging-auth/" + challenge,
      },
      body: JSON.stringify({ ...message, from: "LPS Agenda <contato@mail.lpsagenda.com.br>" }),
      signal: AbortSignal.timeout(2400),
    });
    if (!result.ok) throw new Error("Provider unavailable");
    const receipt = await result.json();
    if (typeof receipt.id !== "string" || !receipt.id) throw new Error("Provider receipt unavailable");
  };
}
