import { turnstileSiteKey } from "./turnstile-config";

export function authChallenge() {
  const siteKey = turnstileSiteKey();
  if (!siteKey) return undefined;
  return { siteKey };
}

export function validatedCaptchaToken(value: unknown) {
  return typeof value === "string" && value.length <= 2048 && /^[!-~]+$/.test(value)
    ? value
    : undefined;
}
