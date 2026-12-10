const SITE_URL = String(process.env.SITE_URL || "https://www.quege.adv.br").replace(/\/$/, "");
const STATIC_PATHS = [
  "/", "/quem-somos.html", "/felipe-quege.html", "/areas-de-atuacao.html", "/blog.html", "/postagem-blog.html",
  "/imprensa.html", "/cursos.html", "/contato.html", "/politica-de-privacidade.html",
  "/utilitarios.html", "/lei-do-bem.html", "/equiparacao-hospitalar.html",
  "/lucro-presumido-lc-239.html", "/inss-acima-do-teto.html"
];

function feedUrl() {
  try {
    const url = new URL(String(process.env.SUBSTACK_FEED_URL || "").trim());
    return url.protocol === "https:" ? url : null;
  } catch (error) {
    return null;
  }
}

function decodeXml(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
}

function tag(item, name) {
  const escaped = name.replace(":", "\\:");
  const match = item.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function escapeXml(value = "") {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function entry(location, lastModified = "") {
  const lastmod = lastModified ? `<lastmod>${escapeXml(lastModified)}</lastmod>` : "";
  return `<url><loc>${escapeXml(location)}</loc>${lastmod}</url>`;
}

module.exports = async function handler(request, response) {
  const entries = STATIC_PATHS.map((path) => entry(`${SITE_URL}${path}`));
  const feed = feedUrl();
  if (feed) {
    try {
      feed.searchParams.set("refresh", String(Date.now()));
      const feedResponse = await fetch(feed, { headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "QuegeAdvocaciaSitemap/1.0", "Cache-Control": "no-cache" } });
      if (feedResponse.ok) {
        const xml = await feedResponse.text();
        const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
        for (const item of items) {
          const link = tag(item, "link") || tag(item, "guid");
          let slug = "";
          try { slug = new URL(link).pathname.split("/").filter(Boolean).at(-1) || ""; } catch (error) {}
          if (!/^[a-z0-9][a-z0-9-]{0,159}$/i.test(slug)) continue;
          const published = tag(item, "pubDate");
          const lastModified = published && !Number.isNaN(Date.parse(published)) ? new Date(published).toISOString() : "";
          entries.push(entry(`${SITE_URL}/artigo/${encodeURIComponent(slug)}`, lastModified));
        }
      }
    } catch (error) {
      console.error("Falha ao atualizar o sitemap com o Substack", error);
    }
  }

  response.setHeader("Content-Type", "application/xml; charset=utf-8");
  response.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  return response.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`);
};
