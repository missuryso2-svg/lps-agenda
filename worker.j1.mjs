import openNext from "./.open-next/worker.js";

const worker = {
  async fetch(request, env, ctx) {
    const { origin, pathname } = new URL(request.url);
    const institutionalPage = env.LPS_INSTITUTIONAL_PUBLIC === "true" &&
      ["/inicio", "/contato", "/privacidade", "/robots.txt", "/sitemap.xml"].includes(pathname);
    if (institutionalPage && request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const response = await openNext.fetch(request, env, ctx);
    const policy = response.headers.get("Content-Security-Policy-Report-Only");
    const indexable = env.LPS_PUBLIC_INDEXING_ENABLED === "true" &&
      origin === "https://lpsagenda.com.br" &&
      (pathname === (env.LPS_INSTITUTIONAL_PUBLIC === "true" ? "/inicio" : "/") ||
        pathname === "/contato");
    const enforceCsp = env.CSP_ENFORCE === "true" && Boolean(policy);

    if (indexable && !enforceCsp && !institutionalPage) return response;

    const finalized = new Response(response.body, response);
    if (!indexable) finalized.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (institutionalPage) finalized.headers.set("Referrer-Policy", "no-referrer");

    if (enforceCsp) {
      // Preserve the nonce supplied by the Proxy after applying route headers.
      finalized.headers.set("Content-Security-Policy", policy);
      finalized.headers.delete("Content-Security-Policy-Report-Only");
    }
    return finalized;
  },
};

export default worker;
