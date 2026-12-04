"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { canEnrollFinancialTotp, financialSession } from "@/lib/auth/financial-admin";

const input = z.object({ factor: z.uuid(), code: z.string().regex(/^\d{6}$/) });

type EnrollmentState =
  | { message: string; enrollment?: never }
  | { message?: never; enrollment: { factor: string; qr: string } };

export async function startFinancialTotpEnrollment(): Promise<EnrollmentState> {
  const session = await financialSession();
  if (
    (session.status !== "mfa_required" && session.status !== "authorized") ||
    !canEnrollFinancialTotp(session)
  ) return { message: "Inscrição do autenticador indisponível nesta sessão." };

  const { data: factors, error } = await session.db.auth.mfa.listFactors();
  if (error || factors.all.some((factor) => factor.status === "verified"))
    return { message: "Já existe um autenticador verificado ou não foi possível conferir a conta." };

  const result = await session.db.auth.mfa.enroll({ factorType: "totp", issuer: "LPS Agenda" });
  if (result.error) return { message: "Não foi possível iniciar a inscrição. Tente novamente." };

  const prefix = "data:image/svg+xml;utf-8,";
  const rawQr = result.data.totp.qr_code;
  if (!rawQr.startsWith(prefix)) return { message: "Não foi possível exibir o código de configuração." };
  return { enrollment: { factor: result.data.id, qr: prefix + encodeURIComponent(rawQr.slice(prefix.length)) } };
}

export async function verifyInitialFinancialTotp(_state: string, form: FormData) {
  const session = await financialSession();
  if (
    (session.status !== "mfa_required" && session.status !== "authorized") ||
    !canEnrollFinancialTotp(session)
  ) return "Inscrição do autenticador indisponível nesta sessão.";

  const parsed = input.safeParse({ factor: form.get("factor"), code: form.get("code") });
  if (!parsed.success) return "Informe o código de seis dígitos do autenticador.";
  const { data, error } = await session.db.auth.mfa.listFactors();
  if (error || data.all.some((factor) => factor.status === "verified") ||
      !data.all.some((factor) => factor.id === parsed.data.factor &&
        factor.factor_type === "totp" && factor.status === "unverified"))
    return "Inicie uma inscrição TOTP nesta conta.";

  const result = await session.db.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factor,
    code: parsed.data.code,
  });
  if (result.error) return "Não foi possível verificar o código. Confira o autenticador e tente novamente.";
  redirect("/admin/assinaturas");
}

export async function verifyFinancialTotp(_state: string, form: FormData) {
  const session = await financialSession();
  if (session.status !== "mfa_required") return "Abra a área financeira para verificar sua sessão.";
  const parsed = input.safeParse({ factor: form.get("factor"), code: form.get("code") });
  if (!parsed.success) return "Informe o código de seis dígitos do autenticador.";

  const { data: factors, error } = await session.db.auth.mfa.listFactors();
  if (error) return "Não foi possível consultar o autenticador. Tente novamente.";
  if (!factors.totp.some((factor) => factor.id === parsed.data.factor)) {
    return "Selecione um autenticador já verificado nesta conta.";
  }
  const result = await session.db.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factor,
    code: parsed.data.code,
  });
  if (result.error) return "Não foi possível verificar o código. Confira o autenticador e tente novamente.";
  redirect("/admin/assinaturas");
}
