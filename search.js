(function () {
  'use strict';

  const normalize = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const pageFile = () => window.location.pathname.split('/').filter(Boolean).pop() || 'index.html';
  const contextualSearchUrl = () => {
    if (document.body.classList.contains('search-page')) return 'busca.html';
    return `busca.html?from=${encodeURIComponent(pageFile())}`;
  };

  let quickBackdrop;
  let quickInput;
  let quickResults;
  let quickSuggestions;
  let quickAll;
  let quickIndexPromise;

  const quickTopics = ['Direito Tributário', 'Direito Societário', 'Direito Bancário', 'Lucro Presumido', 'Recuperação de Créditos', 'Reforma Tributária'];

  function quickData() {
    if (quickIndexPromise) return quickIndexPromise;
    quickIndexPromise = Promise.allSettled([
      fetch('search-index.json', { cache: 'no-cache' }).then((response) => response.ok ? response.json() : []),
      fetch('/api/substack').then((response) => response.ok ? response.json() : { posts: [] })
    ]).then(([localResult, substackResult]) => {
      const localItems = localResult.status === 'fulfilled' ? localResult.value : [];
      const posts = substackResult.status === 'fulfilled' ? (substackResult.value.posts || []) : [];
      const remoteItems = posts.map((post) => ({
        title: post.title || 'Artigo',
        url: `/artigo/${encodeURIComponent(post.slug)}`,
        type: 'Artigo',
        description: post.excerpt || '',
        content: stripHtml(post.content || ''),
        image: post.image || '',
        keywords: [post.category || '', 'Substack', 'Quege Advocacia'].join(' ')
      }));
      return localItems.concat(remoteItems);
    });
    return quickIndexPromise;
  }

  function quickItemPage(item) {
    try {
      return new URL(item.url, window.location.href).pathname.split('/').filter(Boolean).pop() || 'index.html';
    } catch (error) {
      return item.url;
    }
  }

  function quickRelated(query) {
    const value = normalize(query);
    const related = [];
    if (value.includes('lucro') || value.includes('tribut')) related.push('Planejamento Tributário', 'Reforma Tributária', 'Equiparação Hospitalar');
    if (value.includes('societ') || value.includes('empresa')) related.push('Proteção Patrimonial', 'Recuperação Judicial', 'Processos Societários');
    if (value.includes('banc') || value.includes('credito')) related.push('Direito Bancário', 'Recuperação de Créditos', 'Cooperativas de Crédito');
    return [...new Set(related.concat(quickTopics))].filter((item) => normalize(item) !== value).slice(0, 6);
  }

  function renderQuickSuggestions(query) {
    const label = document.createElement('p');
    label.className = 'quick-search-label';
    label.textContent = query ? 'Sugestões relacionadas' : 'Sugestões de pesquisa';
    const chips = document.createElement('div');
    chips.className = 'quick-search-suggestions';
    quickRelated(query).forEach((topic) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quick-search-suggestion';
      button.textContent = topic;
      button.addEventListener('click', () => {
        quickInput.value = topic;
        renderQuickSearch();
        quickInput.focus();
      });
      chips.appendChild(button);
    });
    quickSuggestions.replaceChildren(label, chips);
  }

  function quickResult(item, current) {
    const link = document.createElement('a');
    link.className = `quick-result${current ? ' current' : ''}${item.image ? '' : ' no-image'}`;
    link.href = item.url;
    if (item.image) {
      const image = document.createElement('img');
      image.src = item.image;
      image.alt = '';
      image.loading = 'lazy';
      link.appendChild(image);
    }
    const body = document.createElement('div');
    const type = document.createElement('span');
    type.className = 'quick-result-type';
    type.textContent = current ? `${item.type} · Nesta página` : item.type;
    const title = document.createElement('strong');
    title.textContent = item.title;
    const description = document.createElement('p');
    description.textContent = item.description || String(item.content || '').slice(0, 130);
    body.append(type, title, description);
    link.appendChild(body);
    return link;
  }

  function quickGroup(title, matches, current) {
    const group = document.createElement('section');
    group.className = `quick-result-group${current ? ' current' : ''}`;
    const heading = document.createElement('div');
    heading.className = 'quick-result-group-title';
    heading.textContent = title;
    group.appendChild(heading);
    matches.forEach(({ item }) => group.appendChild(quickResult(item, current)));
    return group;
  }

  async function renderQuickSearch() {
    const query = quickInput.value.trim();
    renderQuickSuggestions(query);
    const params = new URLSearchParams({ from: pageFile() });
    if (query) params.set('q', query);
    quickAll.href = `busca.html?${params.toString()}`;
    if (normalize(query).length < 2) {
      const empty = document.createElement('div');
      empty.className = 'quick-search-empty';
      empty.textContent = 'Digite ao menos duas letras para pesquisar sem sair desta página.';
      quickResults.replaceChildren(empty);
      return;
    }
    const items = await quickData();
    const phrase = normalize(query);
    const terms = phrase.split(' ').filter((term) => term.length > 1);
    const matches = items
      .map((item) => ({ item, points: score(item, terms, phrase) }))
      .filter(({ points }) => points > 0)
      .sort((a, b) => b.points - a.points);
    const currentMatches = matches.filter(({ item }) => quickItemPage(item) === pageFile()).slice(0, 1);
    const otherMatches = matches.filter(({ item }) => quickItemPage(item) !== pageFile()).slice(0, 5);
    const fragment = document.createDocumentFragment();
    if (currentMatches.length) fragment.appendChild(quickGroup('Nesta página', currentMatches, true));
    if (otherMatches.length) fragment.appendChild(quickGroup('Outros resultados', otherMatches, false));
    if (!currentMatches.length && !otherMatches.length) {
      const empty = document.createElement('div');
      empty.className = 'quick-search-empty';
      empty.textContent = 'Nenhum resultado imediato. Experimente uma das sugestões ou abra a busca completa.';
      fragment.appendChild(empty);
    }
    quickResults.replaceChildren(fragment);
  }

  function closeQuickSearch() {
    if (!quickBackdrop) return;
    quickBackdrop.classList.remove('open');
    document.body.classList.remove('quick-search-open');
  }

  function buildQuickSearch() {
    if (quickBackdrop) return;
    quickBackdrop = document.createElement('div');
    quickBackdrop.className = 'quick-search-backdrop';
    quickBackdrop.innerHTML = '<aside class="quick-search-panel" role="dialog" aria-modal="true" aria-label="Busca rápida"><div class="quick-search-head"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.4-3.4"></path></svg><label for="quick-site-search" style="position:absolute;left:-10000px">Pesquisar no site</label><input class="quick-search-input" id="quick-site-search" type="search" placeholder="Pesquisar nesta página e no site…" autocomplete="off"><button class="quick-search-close" type="button" aria-label="Fechar busca">×</button></div><div class="quick-search-content"><div data-quick-suggestions></div><div class="quick-search-results" aria-live="polite" data-quick-results></div><a class="quick-search-all" href="busca.html">Ver todos os resultados</a></div></aside>';
    document.body.appendChild(quickBackdrop);
    quickInput = quickBackdrop.querySelector('.quick-search-input');
    quickResults = quickBackdrop.querySelector('[data-quick-results]');
    quickSuggestions = quickBackdrop.querySelector('[data-quick-suggestions]');
    quickAll = quickBackdrop.querySelector('.quick-search-all');
    quickInput.addEventListener('input', renderQuickSearch);
    quickBackdrop.querySelector('.quick-search-close').addEventListener('click', closeQuickSearch);
    quickBackdrop.addEventListener('click', (event) => {
      if (event.target === quickBackdrop) closeQuickSearch();
    });
    renderQuickSearch();
  }

  function openQuickSearch() {
    buildQuickSearch();
    quickBackdrop.classList.add('open');
    document.body.classList.add('quick-search-open');
    window.setTimeout(() => quickInput.focus(), 30);
  }

  document.querySelectorAll('.site-search-trigger').forEach((trigger) => {
    if (!document.body.classList.contains('search-page')) trigger.href = contextualSearchUrl();
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      const pageInput = document.querySelector('[data-search-input]');
      if (pageInput) pageInput.focus();
      else openQuickSearch();
    });
  });

  function openSearch(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    const input = document.querySelector('[data-search-input]');
    if (input) input.focus();
    else openQuickSearch();
  }

  document.addEventListener('keydown', openSearch);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeQuickSearch();
  });

  const searchPageHeader = document.querySelector('.search-page header');
  if (searchPageHeader) {
    const updateSearchHeader = () => searchPageHeader.classList.toggle('scrolled', window.scrollY > 24);
    updateSearchHeader();
    window.addEventListener('scroll', updateSearchHeader, { passive: true });
  }

  const form = document.querySelector('[data-search-form]');
  if (!form) return;

  const input = form.querySelector('[data-search-input]');
  const resultsNode = document.querySelector('[data-search-results]');
  const statusNode = document.querySelector('[data-search-status]');
  const suggestionsNode = document.querySelector('[data-search-suggestions]');
  const filterButtons = Array.from(document.querySelectorAll('[data-search-filter]'));
  const searchParams = new URLSearchParams(window.location.search);
  const sourcePage = searchParams.get('from') || '';
  const mobileMenu = document.getElementById('mobileMenu');
  const mobileButton = document.querySelector('.menu-btn');
  const setMobileMenu = (open) => {
    mobileMenu?.classList.toggle('open', open);
    mobileButton?.setAttribute('aria-expanded', String(open));
  };
  mobileButton?.addEventListener('click', () => setMobileMenu(true));
  document.querySelector('.mobile-close')?.addEventListener('click', () => setMobileMenu(false));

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
      image: post.image || '',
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

  const popularSuggestions = [
    'Direito Tributário',
    'Direito Societário',
    'Direito Bancário',
    'Lucro Presumido',
    'Recuperação de Créditos',
    'Reforma Tributária'
  ];

  function suggestionLabels(query) {
    const value = normalize(query);
    const related = [];
    if (value.includes('lucro') || value.includes('tribut')) related.push('Planejamento Tributário', 'Reforma Tributária', 'Equiparação Hospitalar');
    if (value.includes('societ') || value.includes('empresa')) related.push('Proteção Patrimonial', 'Recuperação Judicial', 'Processos Societários');
    if (value.includes('banc') || value.includes('credito')) related.push('Direito Bancário', 'Recuperação de Créditos', 'Cooperativas de Crédito');
    return [...new Set(related.concat(popularSuggestions))]
      .filter((label) => normalize(label) !== value)
      .slice(0, 6);
  }

  function renderSuggestions(query) {
    const label = document.createElement('span');
    label.className = 'suggestions-label';
    label.textContent = query ? 'Pesquisas relacionadas' : 'Sugestões';
    const fragment = document.createDocumentFragment();
    fragment.appendChild(label);
    suggestionLabels(query).forEach((text) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'suggestion-chip';
      button.textContent = text;
      button.addEventListener('click', () => {
        input.value = text;
        submitSearch();
        input.focus();
      });
      fragment.appendChild(button);
    });
    suggestionsNode.replaceChildren(fragment);
  }

  function itemPage(item) {
    try {
      return new URL(item.url, window.location.href).pathname.split('/').filter(Boolean).pop() || 'index.html';
    } catch (error) {
      return item.url;
    }
  }

  function resultCard(item, query, currentPage) {
    const card = document.createElement('a');
    card.className = `search-result${item.image ? '' : ' no-image'}`;
    card.href = item.url;
    if (item.image) {
      const image = document.createElement('img');
      image.className = 'result-image';
      image.src = item.image;
      image.alt = '';
      image.loading = 'lazy';
      card.appendChild(image);
    }
    const body = document.createElement('div');
    body.className = 'result-body';
    const type = document.createElement('span');
    type.className = 'result-type';
    type.textContent = item.type;
    if (currentPage) {
      const badge = document.createElement('span');
      badge.className = 'current-page-badge';
      badge.textContent = 'Página atual';
      type.appendChild(badge);
    }
    const title = document.createElement('h2');
    appendHighlighted(title, item.title, query);
    const description = document.createElement('p');
    appendHighlighted(description, item.description || item.content.slice(0, 220), query);
    const url = document.createElement('span');
    url.className = 'result-url';
    url.textContent = item.url;
    body.append(type, title, description, url);
    card.appendChild(body);
    return card;
  }

  function resultSection(title, subtitle, matches, query, currentPage) {
    const section = document.createElement('section');
    section.className = `search-section${currentPage ? ' current' : ''}`;
    const head = document.createElement('div');
    head.className = 'search-section-head';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const detail = document.createElement('p');
    detail.textContent = subtitle;
    head.append(heading, detail);
    section.appendChild(head);
    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'section-empty';
      empty.textContent = currentPage
        ? 'O termo não aparece nesta página. Veja os resultados encontrados no restante do site.'
        : 'Nenhum outro conteúdo corresponde a esta pesquisa.';
      section.appendChild(empty);
    } else {
      matches.forEach(({ item }) => section.appendChild(resultCard(item, query, currentPage)));
    }
    return section;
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
      const params = new URLSearchParams({ q: label });
      if (sourcePage) params.set('from', sourcePage);
      link.href = `busca.html?${params.toString()}`;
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
    renderSuggestions(query);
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
    if (!matches.length && !sourcePage) {
      emptyState(true);
      return;
    }
    const fragment = document.createDocumentFragment();
    if (sourcePage) {
      const currentMatches = matches.filter(({ item }) => itemPage(item) === sourcePage);
      const otherMatches = matches.filter(({ item }) => itemPage(item) !== sourcePage);
      const sourceItem = index.find((item) => itemPage(item) === sourcePage);
      fragment.appendChild(resultSection(
        'Nesta página',
        sourceItem ? sourceItem.title : sourcePage,
        currentMatches,
        query,
        true
      ));
      fragment.appendChild(resultSection(
        'Outros resultados no site',
        `${otherMatches.length} ${otherMatches.length === 1 ? 'conteúdo relacionado' : 'conteúdos relacionados'}`,
        otherMatches,
        query,
        false
      ));
    } else {
      fragment.appendChild(resultSection(
        'Resultados em todo o site',
        `${matches.length} ${matches.length === 1 ? 'conteúdo encontrado' : 'conteúdos encontrados'}`,
        matches,
        query,
        false
      ));
    }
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

  const initialQuery = searchParams.get('q') || '';
  input.value = initialQuery;
  loadIndex().then(render).catch(() => {
    statusNode.textContent = 'A busca está temporariamente indisponível.';
    emptyState(Boolean(initialQuery));
  });
})();
