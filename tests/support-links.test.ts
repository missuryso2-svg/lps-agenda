import { afterEach, describe, expect, it, vi } from "vitest";
import { commercialContactUrl } from "@/features/marketing/commercial";
import { support, supportEmailUrl, supportWhatsAppUrl } from "@/lib/support";

afterEach(() => vi.unstubAllEnvs());

describe("canais oficiais de atendimento", () => {
  it("gera links exclusivos do número e endereço oficiais", () => {
    vi.stubEnv("LPS_COMMERCIAL_WHATSAPP", undefined);
    expect(supportEmailUrl).toBe("mailto:" + support.email);
    expect(new URL(supportWhatsAppUrl).pathname).toBe("/" + support.whatsappNumber);
    for (const inquiry of ["geral", "basico", "profissional", "premium"] as const) {
      const url = new URL(commercialContactUrl(inquiry)!);
      expect(url.origin + url.pathname).toBe(supportWhatsAppUrl);
      expect([...url.searchParams.keys()]).toEqual(["text"]);
    }
  });
});
