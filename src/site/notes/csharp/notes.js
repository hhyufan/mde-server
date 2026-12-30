/**
 * C# notes reader.
 *
 * Left: the note's real `.mgtree` outline (indentation + optional code jump).
 * Right: the note rendered with MokiDown's own `.md-preview` styles.
 * Reading only — no source editor. Prev/next note, keyboard, swipe and pinch
 * zoom are supported.
 */
(function () {
  'use strict';

  const API = '/notes/csharp/api';
  const LAST_KEY = 'mokidown-notes-csharp-last';
  const SCALE_KEY = 'mokidown-notes-csharp-scale';

  const state = {
    notes: [],
    index: 0,
    note: null,
    scale: Number(localStorage.getItem(SCALE_KEY)) || 1,
    zoomMode: localStorage.getItem('mokidown-notes-zoom-mode') || 'unified',
    treeScale: Number(localStorage.getItem('mokidown-notes-tree-scale')) / 100 || 1,
    contentScale: Number(localStorage.getItem('mokidown-notes-content-scale')) / 100 || 1,
    expanded: new Set(),
  };

  // ── Markdown (dependency-free subset matching the editor's structure) ────
  /** 转义笔记内容中的 HTML 特殊字符。 */
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  /** 渲染笔记中的行内 Markdown。 */
  const inline = (text) => escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  const CODE_KEYWORDS = {
    csharp: 'using|namespace|class|struct|interface|record|public|private|protected|internal|static|readonly|const|void|int|string|bool|double|decimal|var|new|return|if|else|for|foreach|while|switch|case|break|continue|try|catch|finally|throw|async|await|Task|List|Dictionary|IEnumerable|System|true|false|null',
    bash: 'dotnet|nuget|git|npm|node|cd|mkdir|copy|echo|set|export',
    json: 'true|false|null',
    xml: '',
  };

  /** 为笔记代码示例生成语法着色片段。 */
  const highlightCode = (code, lang) => {
    const source = escapeHtml(code);
    const words = CODE_KEYWORDS[lang] || '';
    return source
      .replace(/(\/\/[^\n]*)/g, '<span class="tok-comment">$1</span>')
      .replace(/(&quot;[^&]*?&quot;)/g, '<span class="tok-string">$1</span>')
      .replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="tok-number">$1</span>')
      .replace(words ? new RegExp(`\\b(${words})\\b`, "g") : /$^/, '<span class="tok-keyword">$1</span>');
  };

  /** 将笔记源文解析成可阅读的正文。 */
  const renderMarkdown = (markdown) => {
    const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let paragraph = [];
    let list = null;
    let inCode = false;
    let codeLines = [];
    let codeLang = '';
    let inQuote = false;

    /** 输出积累的段落并清空文本缓冲。 */
    const flush = () => {
      if (!paragraph.length) return;
      html.push(`<p>${inline(paragraph.join(' '))}</p>`);
      paragraph = [];
    };
    /** 结束已打开的列表容器。 */
    const closeList = () => { if (list) { html.push(`</${list}>`); list = null; } };
    /** 结束当前引用区块。 */
    const closeQuote = () => { if (inQuote) { html.push('</blockquote>'); inQuote = false; } };

    for (const line of lines) {
      const fence = line.match(/^```(\w*)\s*$/);
      if (fence) {
        if (inCode) {
          html.push(`<pre><code data-lang="${escapeHtml(codeLang)}">${highlightCode(codeLines.join('\n'), codeLang)}</code></pre>`);
          inCode = false; codeLines = []; codeLang = '';
        } else {
          flush(); closeList(); closeQuote();
          inCode = true; codeLang = fence[1] || '';
        }
        continue;
      }
      if (inCode) { codeLines.push(line); continue; }
      if (!line.trim()) { flush(); closeList(); closeQuote(); continue; }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flush(); closeList(); closeQuote();
        const level = heading[1].length;
        html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
        continue;
      }

      if (/^>\s?/.test(line)) {
        flush(); closeList();
        if (!inQuote) { html.push('<blockquote>'); inQuote = true; }
        html.push(`<p>${inline(line.replace(/^>\s?/, ''))}</p>`);
        continue;
      }
      closeQuote();

      const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
      if (bullet) {
        flush();
        if (list !== 'ul') { closeList(); html.push('<ul>'); list = 'ul'; }
        html.push(`<li>${inline(bullet[1])}</li>`);
        continue;
      }
      const numbered = line.match(/^\s*\d+\.\s+(.*)$/);
      if (numbered) {
        flush();
        if (list !== 'ol') { closeList(); html.push('<ol>'); list = 'ol'; }
        html.push(`<li>${inline(numbered[1])}</li>`);
        continue;
      }
      closeList();

      if (/^\|.*\|$/.test(line)) {
        const rows = [];
        let cursor = lines.indexOf(line);
        while (cursor < lines.length && /^\|.*\|$/.test(lines[cursor])) { rows.push(lines[cursor]); cursor += 1; }
        if (rows.length >= 2) {
          flush();
          /** 把表格行拆为单元格文本。 */
          const cells = (row) => row.slice(1, -1).split('|').map((cell) => cell.trim());
          html.push('<table><thead><tr>');
          for (const cell of cells(rows[0])) html.push(`<th>${inline(cell)}</th>`);
          html.push('</tr></thead><tbody>');
          for (const row of rows.slice(2)) {
            html.push('<tr>');
            for (const cell of cells(row)) html.push(`<td>${inline(cell)}</td>`);
            html.push('</tr>');
          }
          html.push('</tbody></table>');
          lines.splice(lines.indexOf(line), rows.length);
          continue;
        }
      }

      if (/^---+$/.test(line.trim())) { flush(); html.push('<hr />'); continue; }
      paragraph.push(line.trim());
    }
    if (inCode) html.push(`<pre><code>${highlightCode(codeLines.join('\n'), '')}</code></pre>`);
    flush(); closeList(); closeQuote();
    return html.join('\n');
  };

  // ── DOM ──────────────────────────────────────────────────────────────────
  const treeEl = document.getElementById('notes-tree');
  const treeTitleEl = document.getElementById('notes-tree-title');
  const countEl = document.getElementById('notes-count');
  const previewEl = document.getElementById('notes-preview');
  const scrollEl = document.getElementById('notes-preview-scroll');
  const positionEl = document.getElementById('notes-position');
  const prevBtn = document.getElementById('notes-prev');
  const nextBtn = document.getElementById('notes-next');
  const zoomOut = document.getElementById('notes-zoom-out');
  const zoomIn = document.getElementById('notes-zoom-in');
  const zoomLabel = document.getElementById('notes-zoom-label');
  const themeBtn = document.getElementById('theme-toggle');

  // ── Theme ────────────────────────────────────────────────────────────────
  /** 应用阅读器主题并更新切换按钮。 */
  const setTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    themeBtn?.setAttribute('aria-pressed', String(theme === 'dark'));
  };
  setTheme(document.documentElement.dataset.theme || 'light');
  themeBtn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('mokidown-home-theme', next); } catch {}
  });

  // ── Tree ────────────────────────────────────────────────────────────────
  /** 递归统计笔记树的节点数量。 */
  const countNodes = (nodes) => nodes.reduce((sum, node) => sum + 1 + countNodes(node.children || []), 0);

  let treeViewer = null;
  let markdownViewer = null;

  /** 按笔记层级生成树形控件数据。 */
  const buildNodes = (nodes, parentKey = "") => nodes.map((node) => {
    const key = parentKey ? `${parentKey}/${node.title}` : node.title;
    return { key, title: node.title, jump: node.jump || null, children: buildNodes(node.children || [], key) };
  });

  /** 挂载笔记树并同步展开与选中项。 */
  const renderTree = (tree) => {
    countEl.textContent = String(countNodes(tree));
    const viewer = window.MokiNotesViewer;
    if (!viewer) return;
    if (treeViewer) treeViewer.unmount();
    treeViewer = viewer.mountTree(treeEl, buildNodes(tree), [...state.expanded], {
      /** 记录目录节点展开状态。 */
      onExpand: (keys) => { state.expanded = new Set(keys); },
      /** 根据选择的树节点打开笔记或定位章节。 */
      onSelect: (node) => jumpToNode(node),
    });
  };

  // Outline titles may contain inline code (`global.json`); render it as a chip.
  /** 为目录节点渲染标题与标记。 */
  const renderTitle = (element, title) => {
    for (const part of String(title).split(/(`[^`]+`)/g)) {
      if (!part) continue;
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = part.slice(1, -1);
        element.append(code);
      } else {
        element.append(document.createTextNode(part));
      }
    }
  };

  // Keys are text based: the API does not expose line numbers.
  /** 生成可在树中稳定定位笔记的键。 */
  const nodeKey = (node) => `${node.title}@${node.level}@${(node.children || []).length}`;

  /** 将阅读位置移至选中节点对应的正文。 */
  const jumpToNode = (node) => {
    // Tree nodes arrive either as API nodes (jump) or editor tree nodes
    // (jumpLanguage/jumpIndex).
    const jump = node.jump || (node.jumpLanguage ? { language: node.jumpLanguage, index: node.jumpIndex } : null);
    if (jump) {
      const blocks = previewEl.querySelectorAll('pre');
      const target = blocks[jump.index - 1];
      if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.add('knowledge-tree-target'); setTimeout(() => target.classList.remove('knowledge-tree-target'), 4000); return; }
    }
    const clean = String(node.title).replace(/`/g, '').trim();
    const headings = [...previewEl.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const match = headings.find((heading) => heading.textContent.includes(clean));
    if (match) { match.scrollIntoView({ behavior: 'smooth', block: 'start' }); match.classList.add('knowledge-tree-target'); setTimeout(() => match.classList.remove('knowledge-tree-target'), 4000); }
  };

  // ── Notes ───────────────────────────────────────────────────────────────
  /** 同步阅读器外围控件与当前笔记状态。 */
  const syncChrome = () => {
    positionEl.textContent = state.notes.length ? `${state.index + 1} / ${state.notes.length}` : '–';
    prevBtn.disabled = state.index <= 0;
    nextBtn.disabled = state.index >= state.notes.length - 1;
    if (state.note && treeTitleEl) treeTitleEl.textContent = state.note.title || '知识树';
    if (state.note && fileLabel) fileLabel.textContent = `${state.note.title || state.note.name}.mgtree`;
  };

  const ZOOM_MODE_KEY = 'mokidown-notes-zoom-mode';
  const TREE_SCALE_KEY = 'mokidown-notes-tree-scale';
  const CONTENT_SCALE_KEY = 'mokidown-notes-content-scale';

  /** 把字号比例应用到阅读区域。 */
  const applyScale = () => {
    const mode = state.zoomMode || 'unified';
    const unified = Math.min(2, Math.max(0.7, state.scale));
    const tree = Math.min(2, Math.max(0.7, state.treeScale || 1));
    const content = Math.min(2, Math.max(0.7, state.contentScale || 1));
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--notes-scale', String(unified));
    rootStyle.setProperty('--notes-content-scale', String(mode === 'separate' ? content : unified));
    rootStyle.setProperty('--notes-tree-scale', String(mode === 'separate' ? tree : unified));
    if (zoomLabel) {
      zoomLabel.textContent = mode === 'separate' ? `${Math.round(content * 100)}%` : `${Math.round(unified * 100)}%`;
    }
    if (typeof treeZoomLabel !== 'undefined' && treeZoomLabel) {
      treeZoomLabel.textContent = mode === 'separate' ? `${Math.round(tree * 100)}%` : `${Math.round(unified * 100)}%`;
    }
  };

  /** 载入目标笔记并更新正文和目录选中状态。 */
  const loadNote = async (index) => {
    const entry = state.notes[index];
    if (!entry) return;
    state.index = index;
    try {
      const response = await fetch(`${API}/note?name=${encodeURIComponent(entry.name)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.note = { ...entry, ...data };
      // The viewer auto-expands the first two levels when no keys are given.
      state.expanded = new Set();
      if (markdownViewer) markdownViewer.unmount();
      markdownViewer = window.MokiNotesViewer ? window.MokiNotesViewer.mountMarkdown(previewEl, data.markdown || '') : null;
      if (!markdownViewer) previewEl.textContent = data.markdown || '';
      renderTree(data.tree || []);
      scrollEl.scrollTop = 0;
      syncChrome();
      try { localStorage.setItem(LAST_KEY, entry.name); } catch {}
    } catch (error) {
      previewEl.innerHTML = `<p class="notes-placeholder">无法加载笔记：${escapeHtml(error.message)}</p>`;
    }
  };

  /** 按指定步长切换相邻笔记。 */
  const step = (delta) => {
    const next = state.index + delta;
    if (next >= 0 && next < state.notes.length) loadNote(next);
  };

  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  /** 限制缩放值以保证内容可读。 */
  const clampScale = (value) => Math.min(2, Math.max(0.7, Math.round(value * 100) / 100));
  /** 按方向调整当前缩放比例。 */
  const stepZoom = (delta) => {
    if (state.zoomMode === 'separate') {
      state.treeScale = clampScale((state.treeScale || 1) + delta);
      state.contentScale = clampScale((state.contentScale || 1) + delta);
      localStorage.setItem(TREE_SCALE_KEY, String(Math.round(state.treeScale * 100)));
      localStorage.setItem(CONTENT_SCALE_KEY, String(Math.round(state.contentScale * 100)));
    } else {
      state.scale = clampScale(state.scale + delta);
      localStorage.setItem(SCALE_KEY, String(state.scale));
    }
    applyScale();
    if (typeof applyZoomUI === "function") applyZoomUI();
  };
  zoomOut.addEventListener('click', () => stepContentZoom(-0.1));
  const treeZoomOut = document.getElementById('notes-tree-zoom-out');
  const treeZoomIn = document.getElementById('notes-tree-zoom-in');
  const treeZoomLabel = document.getElementById('notes-tree-zoom-label');
  /** 逐级调整笔记树的缩放。 */
  const stepTreeZoom = (delta) => {
    if (state.zoomMode === 'separate') {
      state.treeScale = clampScale((state.treeScale || 1) + delta);
      localStorage.setItem(TREE_SCALE_KEY, String(Math.round(state.treeScale * 100)));
    } else {
      state.scale = clampScale(state.scale + delta);
      localStorage.setItem(SCALE_KEY, String(state.scale));
    }
    applyScale();
    if (typeof applyZoomUI === "function") applyZoomUI();
  };
  /** 逐级调整正文区域的缩放。 */
  const stepContentZoom = (delta) => {
    if (state.zoomMode === 'separate') {
      state.contentScale = clampScale((state.contentScale || 1) + delta);
      localStorage.setItem(CONTENT_SCALE_KEY, String(Math.round(state.contentScale * 100)));
    } else {
      state.scale = clampScale(state.scale + delta);
      localStorage.setItem(SCALE_KEY, String(state.scale));
    }
    applyScale();
    if (typeof applyZoomUI === "function") applyZoomUI();
  };
  treeZoomOut?.addEventListener('click', () => stepTreeZoom(-0.1));
  treeZoomIn?.addEventListener('click', () => stepTreeZoom(0.1));
  zoomIn.addEventListener('click', () => stepContentZoom(0.1));


  // ── Outline width (drag the divider) ────────────────────────────────────
  const resizerEl = document.getElementById('notes-resizer');
  const sidebarEl = document.getElementById('notes-sidebar');
  const WIDTH_KEY = 'mokidown-notes-csharp-sidebar';
  /** 在可用宽度内更新目录栏大小。 */
  const applyWidth = (width) => {
    const limit = Math.max(360, Math.min(window.innerWidth * 0.5, window.innerWidth - 320));
    const clamped = Math.round(Math.max(220, Math.min(limit, width)));
    document.documentElement.style.setProperty('--notes-sidebar', clamped + 'px');
    try { localStorage.setItem(WIDTH_KEY, String(clamped)); } catch {}
  };
  applyWidth(Number(localStorage.getItem(WIDTH_KEY)) || 320);
  let dragging = null;
  resizerEl.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizerEl.setPointerCapture(event.pointerId);
    resizerEl.classList.add('is-dragging');
    dragging = { x: event.clientX, width: sidebarEl.getBoundingClientRect().width };
  });
  resizerEl.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    applyWidth(dragging.width + event.clientX - dragging.x);
  });
  /** 结束目录宽度调整并清理拖动监听。 */
  const endDrag = () => { dragging = null; resizerEl.classList.remove('is-dragging'); };
  resizerEl.addEventListener('pointerup', endDrag);
  resizerEl.addEventListener('pointercancel', endDrag);
  resizerEl.addEventListener('lostpointercapture', endDrag);
  resizerEl.addEventListener('dblclick', () => applyWidth(272));

  const expandAllBtn = document.getElementById('notes-expand-all');
  const collapseAllBtn = document.getElementById('notes-collapse-all');
  /** 递归收集目录键以批量调整展开状态。 */
  const collectKeys = (nodes, out = []) => { for (const node of nodes) { if (node.children?.length) { out.push(nodeKey(node)); collectKeys(node.children, out); } } return out; };
  expandAllBtn?.addEventListener('click', () => { state.expanded = new Set(collectKeys(state.note?.tree || [])); renderTree(state.note?.tree || []); });
  collapseAllBtn?.addEventListener('click', () => { state.expanded = new Set(); renderTree(state.note?.tree || []); });
  const fileLabel = document.getElementById('notes-file');

  // ── Zoom gestures ───────────────────────────────────────────────────────
  let pinchStart = 0;
  let pinchBase = 1;
  /** 计算双指触点间距用于缩放手势。 */
  const distance = (touches) => Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY,
  );
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 2) return;
    pinchStart = distance(event.touches);
    pinchBase = state.scale;
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length !== 2 || !pinchStart) return;
    event.preventDefault();
    state.scale = pinchBase * (distance(event.touches) / pinchStart);
    applyScale();
  }, { passive: false });
  document.addEventListener('touchend', (event) => {
    if (event.touches.length < 2) pinchStart = 0;
  }, { passive: true });

  // ── Swipe to change note ────────────────────────────────────────────────
  let swipeX = 0;
  let swipeY = 0;
  let swiping = false;
  scrollEl.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) return;
    swiping = true;
    swipeX = event.touches[0].clientX;
    swipeY = event.touches[0].clientY;
  }, { passive: true });
  scrollEl.addEventListener('touchend', (event) => {
    if (!swiping) return;
    swiping = false;
    const dx = event.changedTouches[0].clientX - swipeX;
    const dy = event.changedTouches[0].clientY - swipeY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  // ── Keyboard ────────────────────────────────────────────────────────────
  document.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    if ((event.ctrlKey || event.metaKey) && (event.key === '=' || event.key === '+')) {
      event.preventDefault(); state.scale += 0.1; applyScale();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === '-') {
      event.preventDefault(); state.scale -= 0.1; applyScale();
    }
  });

  // ── Appearance (background image, editor-style transparency) ─────────────
  const settingsBtn = document.getElementById('notes-settings');
  const appearance = document.getElementById('notes-appearance');
  const bgFile = document.getElementById('notes-bg-file');
  const bgEnabled = document.getElementById('notes-bg-enabled');
  const bgLight = document.getElementById('notes-bg-light');
  const bgDark = document.getElementById('notes-bg-dark');
  const bgClear = document.getElementById('notes-bg-clear');
  const BG_KEY = 'mokidown-notes-bg';
  const BG_ENABLED_KEY = 'mokidown-notes-bg-enabled';
  const BG_LIGHT_KEY = 'mokidown-notes-bg-light';
  const BG_DARK_KEY = 'mokidown-notes-bg-dark';
  /** 同步阅读区的壁纸与外观偏好。 */
  const applyAppearance = () => {
    const enabled = localStorage.getItem(BG_ENABLED_KEY) !== '0';
    const image = localStorage.getItem(BG_KEY) || '';
    const light = Number(localStorage.getItem(BG_LIGHT_KEY) ?? 40);
    const dark = Number(localStorage.getItem(BG_DARK_KEY) ?? 40);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--notes-bg-image', image && enabled ? `url("${image}")` : 'none');
    rootStyle.setProperty('--notes-mask-light', String(light / 100));
    rootStyle.setProperty('--notes-mask-dark', String(dark / 100));
    if (bgEnabled) bgEnabled.checked = enabled;
    if (bgLight) bgLight.value = String(light);
    if (bgDark) bgDark.value = String(dark);
  };
  applyAppearance();
  settingsBtn?.addEventListener('click', () => { appearance.hidden = !appearance.hidden; });
  bgEnabled?.addEventListener('change', () => { localStorage.setItem(BG_ENABLED_KEY, bgEnabled.checked ? '1' : '0'); applyAppearance(); });
  bgFile?.addEventListener('change', () => {
    const file = bgFile.files && bgFile.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) { window.alert('图片太大，请选择 3MB 以内的图片'); return; }
    const reader = new FileReader();
    /** 把已读取的本地图片应用为阅读背景。 */
    reader.onload = () => {
      try { localStorage.setItem(BG_KEY, String(reader.result)); localStorage.setItem(BG_ENABLED_KEY, '1'); } catch { window.alert('浏览器存储空间不足，无法保存背景图'); }
      applyAppearance();
    };
    reader.readAsDataURL(file);
  });
  bgLight?.addEventListener('input', () => { localStorage.setItem(BG_LIGHT_KEY, bgLight.value); applyAppearance(); });
  bgDark?.addEventListener('input', () => { localStorage.setItem(BG_DARK_KEY, bgDark.value); applyAppearance(); });
  bgClear?.addEventListener('click', () => { localStorage.removeItem(BG_KEY); localStorage.removeItem(BG_ENABLED_KEY); if (bgFile) bgFile.value = ''; applyAppearance(); });

  // Zoom controls inside the panel.
  const zoomModeSelect = document.getElementById('notes-zoom-mode');
  const treeScaleRange = document.getElementById('notes-tree-scale');
  const contentScaleRange = document.getElementById('notes-content-scale');
  /** 根据当前缩放刷新控件数值和可用状态。 */
  const applyZoomUI = () => {
    if (zoomModeSelect) zoomModeSelect.value = state.zoomMode || 'unified';
    if (treeScaleRange) treeScaleRange.value = String(Math.round((state.treeScale || 1) * 100));
    if (contentScaleRange) contentScaleRange.value = String(Math.round((state.contentScale || 1) * 100));
  };
  zoomModeSelect?.addEventListener('change', () => { state.zoomMode = zoomModeSelect.value; localStorage.setItem(ZOOM_MODE_KEY, state.zoomMode); applyScale(); });
  treeScaleRange?.addEventListener('input', () => { state.treeScale = Number(treeScaleRange.value) / 100; localStorage.setItem(TREE_SCALE_KEY, treeScaleRange.value); applyScale(); });
  contentScaleRange?.addEventListener('input', () => { state.contentScale = Number(contentScaleRange.value) / 100; localStorage.setItem(CONTENT_SCALE_KEY, contentScaleRange.value); applyScale(); });
  applyZoomUI();

  // ── Boot ────────────────────────────────────────────────────────────────
  (async () => {
    applyScale();
    try {
      const response = await fetch(`${API}/notes`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.notes = data.notes || [];
      const wanted = localStorage.getItem(LAST_KEY);
      const index = Math.max(0, state.notes.findIndex((note) => note.name === wanted));
      syncChrome();
      await loadNote(index);
    } catch (error) {
      previewEl.innerHTML = `<p class="notes-placeholder">无法加载笔记列表：${escapeHtml(error.message)}</p>`;
    }
  })();
})();
