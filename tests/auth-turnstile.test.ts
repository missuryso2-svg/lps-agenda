import { afterEach, describe, expect, it, vi } from "vitest";

const { signInWithPassword, signUp, resetPasswordForEmail } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword, signUp, resetPasswordForEmail } }),
}));
vi.mock("@/lib/env/public", () => ({ getSupabasePublicEnv: () => ({}) }));
vi.mock("@/lib/env/server", () => ({ getAppUrl: () => "http://127.0.0.1:59336" }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));

import { forgotPasswordAction, signInAction, signUpAction } from "@/features/auth/actions";
import { authTurnstilePath } from "@/features/auth/turnstile-config";
import { contentSecurityPolicy, turnstileOrigin } from "@/lib/security/csp";

const credentials = { email: "owner@example.test", password: "SenhaSintetica001!" };
const registration = { ...credentials, fullName: "QA Sintético", confirmPassword: credentials.password, acceptTerms: true };
const challenge = "synthetic-captcha-token";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("Turnstile para Auth", () => {
  it.each([undefined, "", "token com espaço", "x".repeat(2049)])("bloqueia challenge ausente ou inválido na aplicação", async value => {
    vi.stubEnv("LPS_AUTH_TURNSTILE_SITE_KEY", "local-fixture");
    expect((await signInAction(credentials, undefined, value)).status).toBe("error");
    expect((await signUpAction(registration, value)).status).toBe("error");
    expect((await forgotPasswordAction(credentials, value)).status).toBe("error");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(signUp).not.toHaveBeenCalled();
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("encaminha o token ao Supabase e mantém resposta neutra quando recuperação falha", async () => {
    vi.stubEnv("LPS_AUTH_TURNSTILE_SITE_KEY", "local-fixture");
    signInWithPassword.mockResolvedValueOnce({ error: { code: "captcha_failed" } });
    signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    resetPasswordForEmail.mockResolvedValueOnce({ error: { code: "captcha_failed" } });
    const denied = await signInAction(credentials, undefined, challenge);
    const signedUp = await signUpAction(registration, challenge);
    const neutral = await forgotPasswordAction(credentials, challenge);
    expect(denied.status).toBe("error");
    expect(signedUp.status).toBe("success");
    expect(neutral.status).toBe("success");
    expect(signInWithPassword).toHaveBeenCalledWith({ ...credentials, options: { captchaToken: challenge } });
    expect(signUp.mock.lastCall?.[0].options.captchaToken).toBe(challenge);
    expect(resetPasswordForEmail.mock.lastCall?.[1].captchaToken).toBe(challenge);
  });

  it("limita o iframe da CSP às rotas de autenticação e preserva strict-dynamic", () => {
    for (const route of ["/login", "/cadastro", "/recuperar-senha/"]) expect(authTurnstilePath(route)).toBe(true);
    for (const route of ["/", "/contato", "/redefinir-senha", "/dashboard"]) expect(authTurnstilePath(route)).toBe(false);
    expect(contentSecurityPolicy("test", undefined)).toContain("frame-src 'none'");
    const enabled = contentSecurityPolicy("test", undefined, false, true);
    expect(enabled).toContain("frame-src " + turnstileOrigin);
    expect(enabled).toContain("'nonce-test' 'strict-dynamic'");
  });
});
