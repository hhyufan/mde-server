// Home-page behaviour that used to live in home.js: locale switching, page
// theme, reveal animation, and theme synchronisation with the embedded app.
(function () {
  var root = document.documentElement;
  var frame = document.querySelector('.demo-app-frame');
  // 桌面演示沿用应用默认的窗口尺寸，输入坐标与画面一起等比缩放。竖屏直接使用移动布局。
  if (frame && 'ResizeObserver' in window) {
    var demoWindow = frame.parentElement;
    var fitDemo = new ResizeObserver(function (entries) {
      var size = entries[0].contentRect;
      // 短竖屏保留足够的布局高度，避免欢迎页下方操作落在状态栏后面。
      var mobile = window.matchMedia('(orientation:portrait)').matches;
      var scale = mobile ? Math.min(1, size.height / 620) : Math.min(size.width / 1200, size.height / 800);
      demoWindow.style.setProperty('--demo-scale', scale);
      demoWindow.toggleAttribute('data-scaled', scale > 0 && scale !== 1);
    });
    fitDemo.observe(demoWindow);
  }
  var EN = {
  "编辑功能": "Features",
  "在线体验": "Try online",
  "插件文档": "Plugin docs",
  "主导航": "Main navigation",
  "切换语言": "Switch language",
  "切换深浅主题": "Toggle theme",
  "切换主题": "Toggle theme",
  "MokiDown 首页": "MokiDown home",
  "本地 Markdown": "Local Markdown",
  "与代码编辑器": "and code editor",
  "打开一个文件夹，把笔记和源码放在一起。边写边看排版，在文档里运行代码，再用 Git 对比每一次修改。": "Open a folder of notes and source files. Preview Markdown as you write, run code from a note and review changes with Git.",
  "下载桌面版": "Download",
  "在浏览器里试写": "Try the editor",
  "在新窗口打开": "Open in a new window",
  "MokiDown 在线编辑器": "MokiDown web editor",
  "发行记录": "Releases",
  "报告问题": "Report an issue",
  "点击「打开示例笔记」，修改表格、任务和流程图。文件访问取决于浏览器授权。运行本地代码、使用 Git 和语言服务需要桌面版。": "Choose “Open sample note” to edit a table, tasks and a diagram. File access depends on browser permissions. Local execution, Git and language servers require the desktop app."
};
  var ZH = {};
  Object.keys(EN).forEach(function (key) {
    ZH[EN[key]] = key;
  });

  var locale = localStorage.getItem('mokidown-home-locale') || (navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en');

  /** 按官网语言查找界面译文。 */
  function translate(localeName) {
    var dict = localeName === 'en' ? EN : ZH;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      var text = node.nodeValue.trim();
      if (!text || !dict[text]) continue;
      if (node.parentElement && node.parentElement.closest('[data-moki-features], [data-moki-posters]')) continue;
      node.nodeValue = node.nodeValue.replace(text, dict[text]);
    }
    document.querySelectorAll('[title], [aria-label], [placeholder]').forEach(function (element) {
      if (element.closest('[data-moki-features], [data-moki-posters]')) return;
      ['title', 'aria-label', 'placeholder'].forEach(function (attribute) {
        var value = element.getAttribute(attribute);
        if (value && dict[value]) element.setAttribute(attribute, dict[value]);
      });
    });
    document.title = localeName === 'en' ? 'MokiDown · Local Markdown and code editor' : 'MokiDown · 本地 Markdown 与代码编辑器';
    root.lang = localeName === 'en' ? 'en' : 'zh-CN';
  }

  /** 应用新语言并同步演示和语言按钮。 */
  function setLocale(next) {
    locale = next;
    localStorage.setItem('mokidown-home-locale', next);

    applyLocaleButton();
    translate(next);
    postLocale(next);
    window.dispatchEvent(new CustomEvent('moki:locale', { detail: next }));
  }

  /** 向嵌入的编辑器发送页面语言。 */
  function postLocale(next) {
    try {
      frame && frame.contentWindow
        ? frame.contentWindow.postMessage({ type: 'moki:locale', locale: next }, location.origin)
        : null;
    } catch (_) {
      /* iframe not ready */
    }
  }

  var languageButton = document.getElementById('language-toggle');
  /** 按语言状态刷新切换按钮。 */
  function applyLocaleButton() {
    if (!languageButton) return;
    languageButton.dataset.locale = locale;
    var label = locale === 'en' ? 'Switch language' : '切换语言';
    languageButton.setAttribute('aria-label', label);
    languageButton.title = label;
  }

  languageButton?.addEventListener('click', function () {
    languageButton.classList.remove('is-switching');
    void languageButton.offsetWidth;
    languageButton.classList.add('is-switching');
    setLocale(locale === 'zh' ? 'en' : 'zh');
    window.setTimeout(function () {
      languageButton.classList.remove('is-switching');
    }, 520);
  });

  // ---- page theme + embedded app theme ------------------------------------
  var storedTheme;
  try { storedTheme = localStorage.getItem('mokidown-home-theme'); } catch (_) {}
  root.dataset.theme = storedTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

  var themeRequest = 0;
  var pendingTheme = null;
  var messageThemeBridge = false;
  var appThemeObserver;
  /** 将官网的当前主题传给嵌入应用。 */
  function postTheme(next) {
    try {
      if (frame && frame.contentWindow) {
        pendingTheme = next;
        frame.contentWindow.postMessage({ type: 'moki:theme', theme: next, requestId: ++themeRequest }, location.origin);
      }
    } catch (_) {
      /* iframe not ready */
    }
  }

  /** 让嵌入的演示界面跟随官网配色。 */
  function syncAppToPageTheme() {
    postTheme(root.dataset.theme || 'light');
    // Set a target theme. Clicking the iframe toggle also starts an asynchronous
    // View Transition, which can invert a theme already applied by postMessage.
  }

  window.addEventListener('message', function (event) {
    if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow) return;
    var data = event.data;
    if (data?.type === 'moki:theme-ready') {
      messageThemeBridge = true;
      appThemeObserver?.disconnect();
      syncAppToPageTheme();
    } else if (data?.type === 'moki:theme-changed' && (data.theme === 'dark' || data.theme === 'light')) {
      if (data.requestId !== undefined && data.requestId !== themeRequest) return;
      if (pendingTheme && data.theme !== pendingTheme) return;
      pendingTheme = null;
      root.dataset.theme = data.theme;
      try { localStorage.setItem('mokidown-home-theme', data.theme); } catch (_) {}
    }
  });

  document.getElementById('theme-toggle')?.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('mokidown-home-theme', next); } catch (_) {}
    syncAppToPageTheme();
  });

  /** 监听应用主题变化以维护内外页面外观一致。 */
  function watchAppTheme() {
    try {
      var doc = frame && frame.contentDocument;
      if (!doc || messageThemeBridge) return;
      appThemeObserver?.disconnect();
      if (doc.documentElement.dataset.theme === root.dataset.theme) pendingTheme = null;
      appThemeObserver = new MutationObserver(function () {
        var theme = doc.documentElement.dataset.theme;
        if (pendingTheme && theme !== pendingTheme) return;
        if (theme === pendingTheme) pendingTheme = null;
        if ((theme === 'dark' || theme === 'light') && theme !== root.dataset.theme) {
          root.dataset.theme = theme;
          try { localStorage.setItem('mokidown-home-theme', theme); } catch (_) {}
        }
      });
      appThemeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch (_) {
      /* cross-origin: the in-app toggle cannot notify the page */
    }
  }

  if (frame) {
    frame.addEventListener('load', function () {
      syncAppToPageTheme();
      watchAppTheme();
      postLocale(locale);
    });
  }

  applyLocaleButton();
  setLocale(locale);
})();
