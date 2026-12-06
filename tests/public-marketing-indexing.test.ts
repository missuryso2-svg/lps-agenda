import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

afterEach(() => vi.unstubAllEnvs());

describe("indexação comercial", () => {
  it("não divulga URLs antes da liberação", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://lpsagenda.com.br");
    vi.stubEnv("LPS_PUBLIC_INDEXING_ENABLED", "false");

    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    expect(sitemap()).toEqual([]);
  });

  it("continua fechado fora do domínio comercial mesmo com o gate ativado", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://lps-agenda-staging.lpsagenda-qa.workers.dev");
    vi.stubEnv("LPS_PUBLIC_INDEXING_ENABLED", "true");

    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    expect(sitemap()).toEqual([]);
  });

  it("lista somente as páginas comerciais quando a indexação é liberada", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://lpsagenda.com.br");
    vi.stubEnv("LPS_PUBLIC_INDEXING_ENABLED", "true");

    expect(robots()).toMatchObject({
      sitemap: "https://lpsagenda.com.br/sitemap.xml",
      rules: { disallow: expect.arrayContaining(["/admin/", "/dashboard/"]) },
    });
    expect(sitemap()).toEqual([
      { url: "https://lpsagenda.com.br/" },
      { url: "https://lpsagenda.com.br/contato" },
    ]);
  });

  it("expõe somente os canônicos institucionais durante a abertura restrita", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://lpsagenda.com.br");
    vi.stubEnv("LPS_PUBLIC_INDEXING_ENABLED", "true");
    vi.stubEnv("LPS_INSTITUTIONAL_PUBLIC", "true");

    expect(sitemap()).toEqual([
      { url: "https://lpsagenda.com.br/inicio" },
      { url: "https://lpsagenda.com.br/contato" },
    ]);
  });
});
