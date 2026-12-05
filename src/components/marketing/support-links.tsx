import Link from "next/link";
import { support, supportEmailUrl, supportWhatsAppUrl } from "@/lib/support";

export function SupportLinks({ privacy = false }: { privacy?: boolean }) {
  const style = "break-all text-sm font-medium text-foreground underline decoration-gold/50 underline-offset-4 hover:text-gold";
  return (
    <ul className="mt-3 space-y-2">
      <li><a className={style} href={supportWhatsAppUrl} target="_blank" rel="noopener noreferrer">
        WhatsApp comercial {support.whatsappLabel}
      </a></li>
      <li><a className={style} href={supportEmailUrl}>
        {privacy ? "Privacidade e LGPD" : "E-mail de suporte"} · {support.email}
      </a></li>
      {privacy && <li><Link className={style} href={support.path}>
        Página de contato do LPS Agenda
      </Link></li>}
    </ul>
  );
}
