import { createEmailHandler, resendSender } from "./handler.mjs";
import { templates } from "./templates.mjs";

const authOrigin = "https://kffhoimijhsddodqxezs.supabase.co";
const appOrigin = "https://lps-agenda-staging.lpsagenda-qa.workers.dev";
const appUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const mode = Deno.env.get("K3A2_EMAIL_MODE");
const resendKey = Deno.env.get("K3A2_RESEND_SENDING_KEY");

async function rpc(name, args) {
  const result = await fetch(authOrigin + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: serviceKey, authorization: "Bearer " + serviceKey, "content-type": "application/json",
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(900),
  });
  if (!result.ok) throw new Error("Email reservation unavailable");
  return result.json();
}

let handler;
if (appUrl === authOrigin && serviceKey && (mode === "simulate" || mode === "resend" && resendKey)) {
  handler = await createEmailHandler({
    secret: Deno.env.get("K3A2_EMAIL_SIGNING_SECRET"),
    recipient: Deno.env.get("K3A2_EMAIL_RECIPIENT"),
    appOrigin,
    authOrigin,
    templates,
    reserve: (event, challenge) => rpc("k3a2_email_reserve", { p_event: event, p_challenge: challenge }),
    complete: async challenge => {
      if (await rpc("k3a2_email_complete", { p_challenge: challenge }) !== true) {
        throw new Error("Email reservation unavailable");
      }
    },
    send: mode === "simulate" ? async () => {} : resendSender(resendKey),
    onFailure: phase => console.warn("auth-email hook failed at " + phase),
  }).catch(() => undefined);
}
Deno.serve(handler ?? (() => Response.json({ error: { http_code: 503, message: "Envio indisponível" } }, { status: 503 })));
