import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { supportEmailUrl, supportWhatsAppUrl } from "@/lib/support";
import { createEmailHandler, resendSender } from "../ops/staging-k2/supabase/functions/k3a2-auth-email/handler.mjs";

const key = Buffer.alloc(32, 37);
const recipient = "owner@example.test";
const site = "https://staging.example.test";
const auth = "https://auth.example.test";
const time = 1_800_000_000;
const template = (name: string) => readFileSync(new URL("../supabase/templates/" + name + ".html", import.meta.url), "utf8");
const templates = { signup: template("confirmation"), recovery: template("recovery") };

function payload(action = "signup", email = recipient) {
  return {
    user: { email },
    email_data: {
      email_action_type: action, token_hash: "a".repeat(64),
      redirect_to: site + "/auth/callback?next=" + (action === "recovery" ? "%2Fredefinir-senha" : "%2Fdashboard"),
    },
  };
}

function signed(value: unknown, { id = "evt_1", timestamp = time, wrong = false } = {}) {
  const body = typeof value === "string" ? value : JSON.stringify(value);
  const signature = createHmac("sha256", wrong ? Buffer.alloc(32, 55) : key)
    .update(id + "." + timestamp + "." + body).digest("base64");
  return new Request(site, { method: "POST", body, headers: {
    "webhook-id": id, "webhook-timestamp": String(timestamp), "webhook-signature": "v1," + signature,
  } });
}

async function harness() {
  const eventKeys = new Map<string, string>();
  const challenges = new Map<string, boolean>();
  const send = vi.fn<(message: { html: string; subject: string; to: string[] }, challenge: string) => Promise<void>>(async () => {});
  const reserve = vi.fn(async (event: string, challenge: string) => {
    const existing = eventKeys.get(event);
    if (existing && existing !== challenge) return "duplicate";
    if (challenges.has(challenge)) return challenges.get(challenge) ? "delivered" : "duplicate";
    if (challenges.size === 4) return "limit";
    challenges.set(challenge, false);
    eventKeys.set(event, challenge);
    return "reserved";
  });
  const handler = await createEmailHandler({
    secret: "v1,whsec_" + key.toString("base64"),
    recipient, appOrigin: site, authOrigin: auth, templates, reserve, send,
    now: () => time * 1000,
    complete: async (challenge: string) => { challenges.set(challenge, true); },
  });
  return { handler, reserve, send };
}

describe("staging Auth email hook", () => {
  it("requires a fresh HMAC and rejects an unsigned body before reserving", async () => {
    const { handler, reserve } = await harness();
    const changed = signed(payload());
    expect((await handler(new Request(site, { method: "POST", headers: changed.headers, body: "{}" }))).status).toBe(401);
    for (const request of [new Request(site, { method: "POST", body: "{}" }),
      signed(payload(), { wrong: true }), signed(payload(), { timestamp: time - 301 }),
      signed(payload(), { timestamp: time + 301 })]) expect((await handler(request)).status).toBe(401);
    expect(reserve).not.toHaveBeenCalled();
  });

  it("rejects oversized or invalid signed payloads", async () => {
    const { handler, reserve } = await harness();
    expect((await handler(signed(" ".repeat(16_385)))).status).toBe(413);
    expect((await handler(signed("{"))).status).toBe(400);
    expect(reserve).not.toHaveBeenCalled();
  });

  it.each(["signup", "recovery", "invite", "magiclink", "email_change", "reauthentication", "unknown"])(
    "denies unauthorized recipients for %s",
    async action => {
      const { handler, send } = await harness();
      expect((await handler(signed(payload(action, "other@example.test")))).status).toBe(403);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("denies recipient aliases, secondary recipients, unsupported types and other callback origins", async () => {
    const { handler, send } = await harness();
    const cases = [
      payload("signup", "owner+alias@example.test"),
      payload("email_change"),
      { ...payload(), user: { email: recipient, new_email: "other@example.test" } },
      { ...payload(), email_data: { ...payload().email_data, token_new: "other-token" } },
      { ...payload(), email_data: { ...payload().email_data, redirect_to: "https://elsewhere.example.test/" } },
    ];
    for (const p of cases) expect((await handler(signed(p))).status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["signup", "recovery"])("renders the existing template and preserves the GoTrue %s link", async action => {
    const { handler, send } = await harness();
    const p = payload(action);
    expect((await handler(signed(p))).status).toBe(200);
    const [message, challenge] = send.mock.calls[0];
    expect(message.to).toEqual([recipient]);
    expect(message.html).not.toContain("{{");
    const href = /href="([^"]+)"/.exec(message.html)?.[1]?.replaceAll("&amp;", "&");
    const link = new URL(href!);
    expect(link.origin + link.pathname).toBe(auth + "/auth/v1/verify");
    expect(link.searchParams.get("redirect_to")).toBe(p.email_data.redirect_to);
    expect(link.searchParams.get("type")).toBe(action);
    expect(link.searchParams.get("token")).toBe(p.email_data.token_hash);
    expect(challenge).toMatch(/^[a-f0-9]{64}$/);
  });

  it("serializes concurrent delivery and deduplicates the challenge even when the event is re-signed", async () => {
    const { handler, send } = await harness();
    const responses = await Promise.all([handler(signed(payload())), handler(signed(payload()))]);
    for (const response of responses) expect([200, 409]).toContain(response.status);
    expect(responses.some(response => response.ok)).toBe(true);
    expect((await handler(signed(payload(), { id: "evt_new" }))).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("fails closed after an ambiguous delivery error without retrying the provider", async () => {
    const { handler, send } = await harness();
    send.mockRejectedValueOnce(new Error("synthetic failure"));
    expect((await handler(signed(payload()))).status).toBe(503);
    expect((await handler(signed(payload()))).status).toBe(409);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("consumes four dispatch slots and then rejects further requests", async () => {
    const { handler, send } = await harness();
    for (let i = 0; i < 5; i++) {
      const p = payload();
      p.email_data.token_hash = String(i).repeat(64);
      expect((await handler(signed(p, { id: "evt_" + i }))).status).toBe(i < 4 ? 200 : 429);
    }
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("addresses only the official API and uses an opaque idempotency key", async () => {
    const provider = vi.fn<typeof fetch>(async () => Response.json({ id: "simulated-id" }));
    const send = resendSender("mock-provider-key", provider);
    const fingerprint = "f".repeat(64);
    await send({ to: [recipient], subject: "QA", html: "<p>QA</p>" }, fingerprint);
    const [url, options] = provider.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(options?.headers).toMatchObject({ "Idempotency-Key": "lps-staging-auth/" + fingerprint });
    expect(JSON.parse(String(options?.body))).toMatchObject({ from: "LPS Agenda <contato@mail.lpsagenda.com.br>", to: [recipient] });
  });
});

it.each(Object.entries(templates))("inclui atendimento e deixa claro que o remetente não recebe respostas em %s", (_flow, html) => {
  expect(html).toContain('href="' + supportEmailUrl + '"');
  expect(html).toContain('href="' + supportWhatsAppUrl + '"');
  expect(html).toContain("não recebe respostas");
});


it.each(Object.entries(templates))("exibe a logo estática com fallback de texto e mantém o link do Auth em %s", (_flow, html) => {
  expect(html.match(/<img\b/g)).toHaveLength(1);
  expect(html).toContain('<td align="center" bgcolor="#000000"');
  expect(html).toContain('src="https://lps-agenda-brand.lpsagenda-qa.workers.dev/lps-email-v1.png" width="108" height="42" alt="LPS Agenda"');
  expect(html.match(/href="\{\{ \.ConfirmationURL \}\}"/g)).toHaveLength(1);
});
