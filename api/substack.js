function feedUrl() {
  const value = String(process.env.SUBSTACK_FEED_URL || "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url : null;
  } catch (error) {
    return null;
  }
}

function decodeXml(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .trim();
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
  return decodeXml(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function postSlug(link = "") {
  try {
    return new URL(link).pathname.split("/").filter(Boolean).at(-1) || "";
  } catch (error) {
    return "";
  }
}

function imageFrom(content, item) {
  const image = content.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  return image ? decodeXml(image[1]) : attribute(item, "media:content", "url");
}

function parseFeed(xml) {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  return items.slice(0, 30).map((item) => {
    const content = tag(item, "content:encoded") || tag(item, "description");
    const link = tag(item, "link") || tag(item, "guid");
    const slug = postSlug(link);
    const plainText = stripHtml(content);
    return {
      title: stripHtml(tag(item, "title")) || "Novo artigo",
      date: tag(item, "pubDate"),
      link,
      slug,
      category: stripHtml(tag(item, "category")) || "Artigo",
      excerpt: plainText.slice(0, 280),
      content,
      image: imageFrom(content, item)
    };
  }).filter((post) => post.link && /^[a-z0-9][a-z0-9-]{0,159}$/i.test(post.slug));
}

module.exports = async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido" });
  }

  const configuredFeed = feedUrl();
  if (!configuredFeed) {
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    return response.status(200).json({ posts: [], setupRequired: true });
  }

  try {
    configuredFeed.searchParams.set("refresh", String(Date.now()));
    const feedResponse = await fetch(configuredFeed, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
        "User-Agent": "QuegeAdvocaciaBlog/1.0",
        "Cache-Control": "no-cache",
        Pragma: "no-cache"
      },
      redirect: "follow"
    });
    const xml = await feedResponse.text();
    if (!feedResponse.ok || !/<rss\b|<feed\b/i.test(xml)) {
      return response.status(502).json({ posts: [], error: "Feed indisponível" });
    }

    const publicationUrl = `${configuredFeed.origin}/`;
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
    return response.status(200).json({ posts: parseFeed(xml), publicationUrl, source: "substack" });
  } catch (error) {
    console.error("Falha ao consultar o Substack", error);
    return response.status(502).json({ posts: [], error: "Não foi possível carregar os artigos agora" });
  }
};

module.exports.parseFeed = parseFeed;
