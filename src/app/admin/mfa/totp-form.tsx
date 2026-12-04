"use client";

import Image from "next/image";
import { useActionState } from "react";
import { startFinancialTotpEnrollment, verifyFinancialTotp, verifyInitialFinancialTotp } from "./actions";

export function TotpEnrollment() {
  const [state, start, starting] = useActionState(startFinancialTotpEnrollment, { message: "" });
  const [message, verify, verifying] = useActionState(verifyInitialFinancialTotp, "");
  if (!state.enrollment) return (
    <form action={start} className="mt-6 grid gap-3">
      <button type="submit" disabled={starting} className="rounded-md bg-primary p-2 text-primary-foreground">
        {starting ? "Preparando…" : "Configurar autenticador"}
      </button>
      <p role="status" aria-live="polite">{state.message}</p>
    </form>
  );
  return (
    <form action={verify} className="mt-6 grid gap-3">
      <p>Escaneie o QR com seu aplicativo autenticador e informe o código gerado.</p>
      <Image unoptimized src={state.enrollment.qr} alt="QR para configurar o autenticador" width={240} height={240} />
      <input type="hidden" name="factor" value={state.enrollment.factor} />
      <label htmlFor="enrollment-code">Código de seis dígitos</label>
      <input id="enrollment-code" name="code" inputMode="numeric" pattern="[0-9]{6}"
        autoComplete="one-time-code" maxLength={6} required className="rounded-md border p-2" />
      <button type="submit" disabled={verifying} className="rounded-md bg-primary p-2 text-primary-foreground">
        {verifying ? "Verificando…" : "Confirmar autenticador"}
      </button>
      <p role="status" aria-live="polite">{message}</p>
    </form>
  );
}

export function TotpForm({ factors }: { factors: { id: string; label: string }[] }) {
  const [message, action, pending] = useActionState(verifyFinancialTotp, "");
  return (
    <form action={action} className="mt-6 grid gap-3">
      <label htmlFor="factor">Autenticador</label>
      <select id="factor" name="factor" className="rounded-md border bg-background p-2">
        {factors.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
      <label htmlFor="code">Código de seis dígitos</label>
      <input id="code" name="code" inputMode="numeric" pattern="[0-9]{6}"
        autoComplete="one-time-code" maxLength={6} required className="rounded-md border p-2" />
      <button type="submit" disabled={pending} className="rounded-md bg-primary p-2 text-primary-foreground">
        {pending ? "Verificando…" : "Verificar e continuar"}
      </button>
      <p role="status" aria-live="polite">{message}</p>
    </form>
  );
}
