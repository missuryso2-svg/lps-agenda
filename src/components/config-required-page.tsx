import { ArrowLeft, Settings2 } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { Button } from "@/components/ui/button";

export function ConfigRequiredPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="LPS Agenda — início">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pb-16 sm:px-8">
        <div className="w-full max-w-xl">
          <div className="rounded-3xl border border-border/80 bg-card p-7 shadow-premium sm:p-9">
            <span className="grid size-12 place-items-center rounded-2xl border border-gold/25 bg-gold-soft/60 text-gold">
              <Settings2 className="size-5" />
            </span>
            <h1 className="mt-5 font-display text-3xl leading-[1.1] tracking-[-0.03em]">
              Painel temporariamente indisponível
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Tente abrir o painel novamente em instantes. Se o problema continuar, fale com o atendimento.
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <Button asChild variant="outline" size="xl" className="flex-1">
                <Link href="/">
                  <ArrowLeft className="size-4" />
                  Voltar ao site
                </Link>
              </Button>
              <Button asChild variant="ghost" size="xl" className="flex-1">
                <Link href="/login">Ir para o login</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
