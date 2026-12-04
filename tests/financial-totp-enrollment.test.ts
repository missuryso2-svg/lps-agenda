import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const manager = "75e80913-de36-41e7-9dbe-fd6105f752d9";
const factor = "bd88cae9-c666-494c-b148-4be68c81f48d";
const auth = {
  getUser: vi.fn(),
  mfa: { listFactors: vi.fn(), enroll: vi.fn(), challengeAndVerify: vi.fn() },
};
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, rpc }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

import { startFinancialTotpEnrollment, verifyInitialFinancialTotp } from "@/app/admin/mfa/actions";

describe("inscrição do TOTP financeiro", () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LPS_FINANCIAL_TOTP_ENROLLMENT_USER_ID", manager);
    auth.getUser.mockResolvedValue({ data: { user: { id: manager } } });
    rpc.mockResolvedValue({ error: { code: "LP037" } });
    auth.mfa.listFactors.mockResolvedValue({ data: { all: [] } });
    auth.mfa.enroll.mockResolvedValue({ data: {
      id: factor, totp: { qr_code: "data:image/svg+xml;utf-8,<svg/>", secret: "never-return-this-field" },
    } });
  });

  it("inicia pelo titular mesmo quando o banco exige AAL2 para operações financeiras", async () => {
    await expect(startFinancialTotpEnrollment()).resolves.toEqual({
      enrollment: { factor, qr: "data:image/svg+xml;utf-8,%3Csvg%2F%3E" },
    });
    expect(auth.mfa.enroll).toHaveBeenCalledWith({ factorType: "totp", issuer: "LPS Agenda" });
  });

  it("bloqueia terceiros e também bloqueia o titular quando a habilitação for removida", async () => {
    auth.getUser.mockResolvedValueOnce({ data: { user: { id: "another-user" } } });
    await expect(startFinancialTotpEnrollment()).resolves.toHaveProperty("message");
    vi.stubEnv("LPS_FINANCIAL_TOTP_ENROLLMENT_USER_ID", "");
    await expect(startFinancialTotpEnrollment()).resolves.toHaveProperty("message");
    expect(auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it("não substitui um fator existente nem atende a uma conta sem autorização financeira", async () => {
    auth.mfa.listFactors.mockResolvedValueOnce({ data: { all: [{ status: "verified" }] } });
    await expect(startFinancialTotpEnrollment()).resolves.toHaveProperty("message");
    rpc.mockResolvedValueOnce({ error: { code: "42501" } });
    await expect(startFinancialTotpEnrollment()).resolves.toHaveProperty("message");
    expect(auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it("só verifica um fator TOTP pendente listado na própria conta", async () => {
    const form = new FormData();
    form.set("factor", factor);
    form.set("code", "123456");
    await expect(verifyInitialFinancialTotp("", form)).resolves.toContain("Inicie");
    expect(auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
    auth.mfa.listFactors.mockResolvedValue({ data: { all: [
      { id: factor, factor_type: "totp", status: "unverified" },
    ] } });
    auth.mfa.challengeAndVerify.mockResolvedValue({ error: null });
    await expect(verifyInitialFinancialTotp("", form)).rejects.toThrow("/admin/assinaturas");
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: factor, code: "123456" });
  });
});
