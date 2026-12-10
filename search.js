(function () {
  'use strict';

  const normalize = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  function openSearch(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    const input = document.querySelector('[data-search-input]');
    if (input) input.focus();
    else window.location.href = 'busca.html';
  }

  document.addEventListener('keydown', openSearch);

  const form = document.querySelector('[data-search-form]');
  if (!form) return;

  const input = form.querySelector('[data-search-input]');
  const resultsNode = document.querySelector('[data-search-results]');
  const statusNode = document.querySelector('[data-search-status]');
  const filterButtons = Array.from(document.querySelectorAll('[data-search-filter]'));
  const mobileMenu = document.getElementById('mobileMenu');
  document.querySelector('.menu-btn')?.addEventListener('click', () => mobileMenu?.classList.add('open'));
  document.querySelector('.mobile-close')?.addEventListener('click', () => mobileMenu?.classList.remove('open'));

  let index = [];
  let activeFilter = 'Todos';

  function stripHtml(value) {
    const documentValue = new DOMParser().parseFromString(String(value || ''), 'text/html');
    return (documentValue.body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function substackItem(post) {
    return {
      title: post.title || 'Artigo',
      url: `/artigo/${encodeURIComponent(post.slug)}`,
      type: 'Artigo',
      description: post.excerpt || '',
      content: stripHtml(post.content || ''),
      keywords: [post.category || '', 'Substack', 'Quege Advocacia'].join(' ')
    };
  }

  async function loadIndex() {
    const [localResponse, substackResponse] = await Promise.allSettled([
      fetch('search-index.json', { cache: 'no-cache' }).then((response) => {
        if (!response.ok) throw new Error('Índice local indisponível');
        return response.json();
      }),
      fetch('/api/substack').then((response) => response.ok ? response.json() : { posts: [] })
    ]);
    const localItems = localResponse.status === 'fulfilled' ? localResponse.value : [];
    const posts = substackResponse.status === 'fulfilled' ? (substackResponse.value.posts || []) : [];
    index = localItems.concat(posts.map(substackItem));
  }

  function score(item, terms, phrase) {
    const fields = {
      title: normalize(item.title),
      keywords: normalize(item.keywords),
      description: normalize(item.description),
      content: normalize(item.content)
    };
    let value = fields.title.includes(phrase) ? 30 : 0;
    if (fields.description.includes(phrase)) value += 12;
    terms.forEach((term) => {
      if (fields.title.includes(term)) value += 10;
      if (fields.keywords.includes(term)) value += 6;
      if (fields.description.includes(term)) value += 4;
      if (fields.content.includes(term)) value += 1;
    });
    return value;
  }

  function appendHighlighted(parent, text, query) {
    const terms = normalize(query).split(' ').filter((term) => term.length > 1);
    if (!terms.length) {
      parent.textContent = text;
      return;
    }
    const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const expression = new RegExp(`(${escaped.join('|')})`, 'gi');
    String(text || '').split(expression).forEach((part) => {
      if (terms.includes(normalize(part))) {
        const mark = document.createElement('mark');
        mark.textContent = part;
        parent.appendChild(mark);
      } else parent.appendChild(document.createTextNode(part));
    });
  }

  function emptyState(hasQuery) {
    const box = document.createElement('div');
    box.className = 'search-empty';
    const title = document.createElement('strong');
    title.textContent = hasQuery ? 'Nenhum conteúdo encontrado.' : 'Digite um tema para pesquisar no site.';
    const text = document.createElement('p');
    text.textContent = hasQuery ? 'Tente usar menos palavras ou um termo mais amplo.' : 'Você também pode começar por um destes assuntos:';
    const links = document.createElement('div');
    links.className = 'quick-links';
    ['Direito Tributário', 'Direito Societário', 'Lucro Presumido', 'Lei do Bem'].forEach((label) => {
      const link = document.createElement('a');
      link.href = `busca.html?q=${encodeURIComponent(label)}`;
      link.textContent = label;
      links.appendChild(link);
    });
    box.append(title, text, links);
    resultsNode.replaceChildren(box);
  }

  function render() {
    const query = input.value.trim();
    const phrase = normalize(query);
    const terms = phrase.split(' ').filter((term) => term.length > 1);
    if (!terms.length) {
      statusNode.textContent = '';
      emptyState(false);
      return;
    }
    const matches = index
      .map((item) => ({ item, points: score(item, terms, phrase) }))
      .filter(({ item, points }) => points > 0 && (activeFilter === 'Todos' || item.type === activeFilter))
      .sort((a, b) => b.points - a.points)
      .slice(0, 40);
    statusNode.textContent = `${matches.length} ${matches.length === 1 ? 'resultado encontrado' : 'resultados encontrados'} para “${query}”`;
    if (!matches.length) {
      emptyState(true);
      return;
    }
    const fragment = document.createDocumentFragment();
    matches.forEach(({ item }) => {
      const card = document.createElement('a');
      card.className = 'search-result';
      card.href = item.url;
      const type = document.createElement('span');
      type.className = 'result-type';
      type.textContent = item.type;
      const title = document.createElement('h2');
      appendHighlighted(title, item.title, query);
      const description = document.createElement('p');
      appendHighlighted(description, item.description || item.content.slice(0, 220), query);
      const url = document.createElement('span');
      url.className = 'result-url';
      url.textContent = item.url;
      card.append(type, title, description, url);
      fragment.appendChild(card);
    });
    resultsNode.replaceChildren(fragment);
  }

  function submitSearch() {
    const query = input.value.trim();
    const url = new URL(window.location.href);
    query ? url.searchParams.set('q', query) : url.searchParams.delete('q');
    history.replaceState({}, '', url);
    render();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitSearch();
  });
  filterButtons.forEach((button) => button.addEventListener('click', () => {
    activeFilter = button.dataset.searchFilter;
    filterButtons.forEach((item) => item.classList.toggle('active', item === button));
    render();
  }));

  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';
  input.value = initialQuery;
  loadIndex().then(render).catch(() => {
    statusNode.textContent = 'A busca está temporariamente indisponível.';
    emptyState(Boolean(initialQuery));
  });
})();
