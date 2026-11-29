export function turnstileSiteKey() {
  return process.env.LPS_AUTH_TURNSTILE_SITE_KEY?.trim() || undefined;
}

export function authTurnstilePath(path: string) {
  return ["/login", "/cadastro", "/recuperar-senha"].includes(path.replace(/\/$/, ""));
}
