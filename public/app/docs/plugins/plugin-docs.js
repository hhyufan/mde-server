(function () {
  const root = document.documentElement;
  if (new URLSearchParams(location.search).get('transparent') === '1')
    root.dataset.embedded = 'true';
  const themeButton = document.getElementById('theme-toggle');
  const reportScheme = () => {
    if (window.parent === window) return;
    const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    window.parent.postMessage({ type: 'mokidown:preview-scheme', theme, scheme: theme }, '*');
  };
  const setTheme = (theme) => {
    root.dataset.theme = theme;
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    reportScheme();
  };
  let initialTheme = new URLSearchParams(location.search).get('theme');
  if (!initialTheme) {
    try {
      initialTheme = localStorage.getItem('mokidown-home-theme');
    } catch {
      /* 没有存储权限时回退到应用主题。 */
    }
  }
  setTheme(initialTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  themeButton.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(theme);
    try {
      localStorage.setItem('mokidown-home-theme', theme);
    } catch {
      /* 仅保存本页状态，避免存储失败中断主题切换。 */
    }
  });
  const sidebar = document.querySelector('.docs-sidebar'),
    menu = document.getElementById('menu-toggle');
  menu.addEventListener('click', () => {
    const open = sidebar.classList.toggle('is-open');
    menu.setAttribute('aria-expanded', String(open));
  });
  if (document.body.dataset.page === 'components') return;
  const links = [...document.querySelectorAll('.docs-sidebar nav a')];
  for (const link of links)
    link.addEventListener('click', () => {
      sidebar.classList.remove('is-open');
      menu.setAttribute('aria-expanded', 'false');
    });
  const sections = [...document.querySelectorAll('[data-section]')];
  // 交叉观察器只报告进出边界的章节，快速跳转、折叠或长章节中途滚动时可能只收到离开事件。
  // 按滚动锚点下方当前章节更新目录，同一帧只读取一次布局，只有章节改变时才更新属性。
  const topLinks = [...document.querySelectorAll('.top-links a')];
  const outline = document.getElementById('page-outline');
  const outlineItems = [];
  function fillOutline(section) {
    const api = section.id === 'api';
    const items = api
      ? [...section.querySelectorAll('[data-capability]')]
      : [...section.querySelectorAll('h3')];
    if (!items.length) items.push(...sections.filter((s) => s.id !== 'overview'));
    outlineItems.length = 0;
    outline.replaceChildren(
      ...items.map((item, index) => {
        if (!item.id) item.id = section.id + '-' + index;
        const link = document.createElement('a');
        link.href = '#' + item.id;
        link.textContent = (item.querySelector('h2,h3') || item).textContent;
        outlineItems.push({ link, item });
        return link;
      }),
    );
  }
  function jumpToMethod() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.matches('.api-member')) return;
    const filter = document.getElementById('api-filter');
    if (target.closest('[hidden]') && filter.value) {
      filter.value = '';
      filter.dispatchEvent(new Event('input'));
    }
    target.open = true;
    target.scrollIntoView({ behavior: 'instant' });
  }
  window.addEventListener('hashchange', jumpToMethod);
  jumpToMethod();
  let currentSection;
  let pendingFrame;
  function syncNavigation() {
    pendingFrame = null;
    const inset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    const bottom = window.scrollY + window.innerHeight >= root.scrollHeight - 1;
    const section = bottom
      ? sections.at(-1)
      : sections.findLast((item) => {
          const margin = parseFloat(getComputedStyle(item).scrollMarginTop) || 0;
          return item.getBoundingClientRect().top <= Math.max(128, inset + margin) + 1;
        }) || sections[0];
    if (currentSection !== section) fillOutline(section);
    const current = outlineItems.findLast(
      ({ item }) => !item.hidden && item.getBoundingClientRect().top <= inset + 120,
    );
    for (const entry of outlineItems) {
      entry.link.hidden = entry.item.hidden;
      entry.link.classList.toggle('is-active', current === entry);
    }
    if (currentSection === section) return;
    const hash =
      section.id === 'overview' ? '#overview' : section.id === 'api' ? '#api' : '#quickstart';
    for (const link of topLinks) {
      if (link.hash === hash) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    currentSection = section;
    for (const link of links) {
      const active = link.hash === '#' + section.id;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  function scheduleNavigation() {
    pendingFrame ??= requestAnimationFrame(syncNavigation);
  }
  window.addEventListener('scroll', scheduleNavigation, { passive: true });
  window.addEventListener('resize', scheduleNavigation);
  const observer = new ResizeObserver(scheduleNavigation);
  sections.forEach((section) => observer.observe(section));
  scheduleNavigation();
  const search = document.getElementById('docs-search'),
    results = document.getElementById('search-results');
  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    results.replaceChildren();
    results.hidden = !query;
    if (!query) return;
    const matches = sections.filter((section) => section.textContent.toLowerCase().includes(query));
    const count = document.createElement('p');
    count.textContent = `找到 ${matches.length} 个相关章节`;
    results.append(count);
    const entries = document.querySelectorAll('[data-guide],.api-member,#blocks h3');
    for (const item of entries) {
      const label = item.dataset.guide
        ? item.dataset.guide + ' ' + item.textContent
        : (item.querySelector('summary code')?.textContent ?? item.textContent);
      if (!label.toLowerCase().includes(query)) continue;
      const link = document.createElement('a');
      link.href = item.getAttribute('href') ?? '#' + item.id;
      link.textContent = label;
      link.addEventListener('click', () => {
        sidebar.classList.remove('is-open');
        menu.setAttribute('aria-expanded', 'false');
      });
      results.append(link);
      if (results.childElementCount > 8) break;
    }
    count.textContent =
      '找到 ' + (results.childElementCount - 1) + ' 项匹配，' + matches.length + ' 个相关章节';
    for (const section of matches) {
      const link = document.createElement('a');
      link.href = '#' + section.id;
      link.textContent = section.querySelector('h1,h2').textContent;
      link.addEventListener('click', () => {
        sidebar.classList.remove('is-open');
        menu.setAttribute('aria-expanded', 'false');
      });
      results.append(link);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (
      event.key === '/' &&
      !event.target?.isContentEditable &&
      !/input|textarea|select/i.test(document.activeElement?.tagName)
    ) {
      event.preventDefault();
      sidebar.classList.add('is-open');
      menu.setAttribute('aria-expanded', 'true');
      search.focus();
    }
    if (event.key === 'Escape') {
      sidebar.classList.remove('is-open');
      menu.setAttribute('aria-expanded', 'false');
      search.blur();
    }
  });
  // 匹配能力名或权限时保留整张卡片。共享约束仅关联本命名空间，命中单个方法时也保留其约束。
  const groups = [...document.querySelectorAll('.api-card')].map((card) => ({
    card,
    title: [
      card.dataset.capability,
      card.querySelector('.api-card-header').textContent,
      card.querySelector('p').textContent,
    ]
      .join(' ')
      .toLowerCase(),
    namespaces: [...card.querySelectorAll('.api-methods')].map((section) => ({
      section,
      note: section.querySelector('.api-namespace')?.textContent.toLowerCase() ?? '',
      rows: [...section.querySelectorAll('.api-member')].map((row) => ({
        row,
        text: row.textContent.toLowerCase(),
      })),
    })),
  }));
  document.getElementById('api-filter').addEventListener('input', (event) => {
    const query = event.target.value.toLowerCase().trim();
    let count = 0;
    for (const { card, title, namespaces } of groups) {
      const all = title.includes(query);
      for (const { section, note, rows } of namespaces) {
        const showAll = all || note.includes(query);
        for (const { row, text } of rows) row.hidden = !showAll && !text.includes(query);
        section.hidden = !rows.some(({ row }) => !row.hidden);
      }
      card.hidden = !namespaces.some(({ section }) => !section.hidden);
      if (!card.hidden) count++;
    }
    scheduleNavigation();
    document.getElementById('api-empty').hidden = count !== 0;
  });
  for (const button of document.querySelectorAll('[data-copy]'))
    button.addEventListener('click', async () => {
      const code = button.closest('.code-block').querySelector('code');
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = '已复制';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selected = getSelection();
        selected.removeAllRanges();
        selected.addRange(range);
        button.textContent = '已选中代码';
      }
      setTimeout(() => {
        button.textContent = '复制';
      }, 1600);
    });
  // 静态示例只通过文本节点着色，避免把示例内容解析为 HTML。
  for (const code of document.querySelectorAll('pre code')) {
    const text = code.textContent;
    const parts = text.split(
      /(\/\/[^\n]*|'[^'\n]*'|"[^"\n]*"|\b(?:import|from|const|let|await|async|return|if|new|true|false)\b)/g,
    );
    code.replaceChildren(
      ...parts.map((part) => {
        if (!part) return document.createTextNode('');
        const span = document.createElement('span');
        span.textContent = part;
        if (part.startsWith('//')) span.className = 'token-comment';
        else if (/^['"]/.test(part)) span.className = 'token-string';
        else if (/^(import|from|const|let|await|async|return|if|new|true|false)$/.test(part))
          span.className = 'token-keyword';
        return span;
      }),
    );
  }
})();
