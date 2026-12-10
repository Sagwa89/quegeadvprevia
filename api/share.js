const SITE_URL = String(process.env.SITE_URL || "https://www.quege.adv.br").replace(/\/$/, "");

function configuredFeed() {
  try {
    const url = new URL(String(process.env.SUBSTACK_FEED_URL || "").trim());
    return url.protocol === "https:" ? url : null;
  } catch (error) {
    return null;
  }
}

function decodeXml(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).trim();
}

function tag(item, name) {
  const escaped = name.replace(":", "\\:");
  const match = item.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function attribute(item, element, name) {
  const escaped = element.replace(":", "\\:");
  const match = item.match(new RegExp(`<${escaped}\\b[^>]*\\b${name}=["']([^"']+)["'][^>]*>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function stripHtml(value = "") {
  return decodeXml(value).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function escapeHtml(value = "") {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function findPost(xml, slug) {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const item of items) {
    const link = tag(item, "link") || tag(item, "guid");
    let itemSlug = "";
    try { itemSlug = new URL(link).pathname.split("/").filter(Boolean).at(-1) || ""; } catch (error) {}
    if (itemSlug !== slug) continue;
    const content = tag(item, "content:encoded") || tag(item, "description");
    const imageMatch = content.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
    return {
      title: stripHtml(tag(item, "title")) || "Artigo da Quege Advocacia",
      description: stripHtml(content).slice(0, 220) || "Leia este artigo da Quege Advocacia.",
      image: imageMatch ? decodeXml(imageMatch[1]) : attribute(item, "media:content", "url"),
      publishedAt: tag(item, "pubDate")
    };
  }
  return null;
}

module.exports = async function handler(request, response) {
  const slug = String(request.query?.slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,159}$/.test(slug)) return response.status(404).send("Artigo não encontrado");
  const feed = configuredFeed();
  if (!feed) return response.redirect(302, `${SITE_URL}/blog.html`);

  try {
    feed.searchParams.set("refresh", String(Date.now()));
    const feedResponse = await fetch(feed, { headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "QuegeAdvocaciaShare/1.0", "Cache-Control": "no-cache" } });
    const xml = await feedResponse.text();
    const post = feedResponse.ok ? findPost(xml, slug) : null;
    if (!post) return response.status(404).send("Artigo não encontrado");

    const shareUrl = `${SITE_URL}/artigo/${encodeURIComponent(slug)}`;
    const destination = `${SITE_URL}/blog.html?post=${encodeURIComponent(slug)}`;
    const image = /^https:\/\//i.test(post.image || "") ? post.image : `${SITE_URL}/imagens/ogimage.jpg`;
    const publishedAt = post.publishedAt && !Number.isNaN(Date.parse(post.publishedAt)) ? new Date(post.publishedAt).toISOString() : "";
    const structuredData = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      url: shareUrl,
      mainEntityOfPage: shareUrl,
      ...(publishedAt ? { datePublished: publishedAt, dateModified: publishedAt } : {}),
      image: [image],
      author: { "@type": "Organization", name: "Quege Advocacia", url: SITE_URL },
      publisher: { "@type": "Organization", name: "Quege Advocacia", url: SITE_URL },
      inLanguage: "pt-BR"
    }).replace(/</g, "\\u003c");

    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    return response.status(200).send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index, follow, max-image-preview:large"><title>${escapeHtml(post.title)} | Quege Advocacia</title><meta name="description" content="${escapeHtml(post.description)}"><link rel="canonical" href="${shareUrl}"><meta property="og:type" content="article"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="Quege Advocacia"><meta property="og:title" content="${escapeHtml(post.title)}"><meta property="og:description" content="${escapeHtml(post.description)}"><meta property="og:url" content="${shareUrl}"><meta property="og:image" content="${escapeHtml(image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(post.title)}"><meta name="twitter:description" content="${escapeHtml(post.description)}"><meta name="twitter:image" content="${escapeHtml(image)}"><script type="application/ld+json">${structuredData}<\/script><script>location.replace(${JSON.stringify(destination)})<\/script></head><body><p><a href="${destination}">Ler o artigo da Quege Advocacia</a></p></body></html>`);
  } catch (error) {
    console.error("Falha ao preparar compartilhamento", error);
    return response.redirect(302, `${SITE_URL}/blog.html`);
  }
};
