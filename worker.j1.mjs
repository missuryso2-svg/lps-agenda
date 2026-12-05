import openNext from "./.open-next/worker.js";

const worker = {
  async fetch(request, env, ctx) {
    const response = await openNext.fetch(request, env, ctx);
    const policy = response.headers.get("Content-Security-Policy-Report-Only");
    const { origin, pathname } = new URL(request.url);
    const indexable = env.LPS_PUBLIC_INDEXING_ENABLED === "true" &&
      origin === "https://lpsagenda.com.br" &&
      (pathname === "/" || pathname === "/contato");
    const enforceCsp = env.CSP_ENFORCE === "true" && Boolean(policy);

    if (indexable && !enforceCsp) return response;

    const finalized = new Response(response.body, response);
    if (!indexable) finalized.headers.set("X-Robots-Tag", "noindex, nofollow");

    if (enforceCsp) {
      // Preserve the nonce supplied by the Proxy after applying route headers.
      finalized.headers.set("Content-Security-Policy", policy);
      finalized.headers.delete("Content-Security-Policy-Report-Only");
    }
    return finalized;
  },
};

export default worker;
