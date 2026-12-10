const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const excluded = new Set(['404.html', 'busca.html']);
const typeByFile = {
  'areas-de-atuacao.html': 'Área de atuação',
  'blog.html': 'Institucional',
  'contato.html': 'Institucional',
  'cursos.html': 'Curso e utilitário',
  'equiparacao-hospitalar.html': 'Artigo',
  'felipe-quege.html': 'Perfil profissional',
  'imprensa.html': 'Institucional',
  'index.html': 'Institucional',
  'inss-acima-do-teto.html': 'Artigo',
  'lei-do-bem.html': 'Artigo',
  'lucro-presumido-lc-239.html': 'Artigo',
  'politica-de-privacidade.html': 'Institucional',
  'postagem-blog.html': 'Artigo',
  'quem-somos.html': 'Institucional',
  'utilitarios.html': 'Curso e utilitário'
};

function decodeEntities(value) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(value || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1].toLowerCase() === 'x';
      return String.fromCodePoint(parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
    }
    return entities[entity.toLowerCase()] || `&${entity};`;
  });
}

function plainText(html) {
  return decodeEntities(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function capture(html, expression) {
  const match = html.match(expression);
  return match ? plainText(match[1]) : '';
}

const files = fs.readdirSync(root)
  .filter((name) => name.endsWith('.html') && !excluded.has(name))
  .sort();

const index = files.map((name) => {
  const html = fs.readFileSync(path.join(root, name), 'utf8');
  const title = capture(html, /<title[^>]*>([\s\S]*?)<\/title>/i).replace(/\s*[|–-]\s*Quege Advocacia.*$/i, '');
  const descriptionMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)
    || html.match(/<meta\s+content=["']([^"']*)["']\s+name=["']description["']/i);
  const keywordsMatch = html.match(/<meta\s+name=["']keywords["']\s+content=["']([^"']*)["']/i);
  const imageMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']*)["']/i)
    || html.match(/<meta\s+content=["']([^"']*)["']\s+property=["']og:image["']/i);
  const content = plainText(html);
  const image = imageMatch
    ? decodeEntities(imageMatch[1]).replace(/^https:\/\/www\.quege\.adv\.br\//i, '')
    : '';
  return {
    title: title || name,
    url: name,
    type: typeByFile[name] || 'Institucional',
    description: descriptionMatch ? decodeEntities(descriptionMatch[1]) : content.slice(0, 220),
    keywords: keywordsMatch ? decodeEntities(keywordsMatch[1]) : '',
    image,
    content: content.slice(0, 24000)
  };
});

fs.writeFileSync(path.join(root, 'search-index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`Índice de busca gerado com ${index.length} páginas.`);
