import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

import { LandingPage } from "./landing-page";

export function MarketingHome({ trialAvailable, institutional = false }: { trialAvailable: boolean; institutional?: boolean }) {
  return (
    <div className="j2-site">
      <a className="j2-skip" href="#conteudo">Ir para o conteúdo</a>
      <SiteHeader landing institutional={institutional} />
      <main id="conteudo" tabIndex={-1}>
        <LandingPage trialAvailable={trialAvailable} institutional={institutional} />
      </main>
      <SiteFooter institutional={institutional} />
    </div>
  );
}
