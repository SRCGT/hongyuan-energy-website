/* ============================================================
   鸿远集团 · 企业官网
   assets/js/common.js — 全站公共层（原生 JS）
   模块：路径与工具 / 本地存储 / 询价清单 / 主题 / 导航 / Toast
   ============================================================ */

(function () {
  'use strict';

  /* ---------- 1. 路径基准 ---------- */
  var isInPages = location.pathname.indexOf('/pages/') !== -1;
  var BASE = isInPages ? '../' : './';

  /* ---------- 2. DOM 工具 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html !== undefined) node.innerHTML = html;
    return node;
  }

  /* ---------- 3. 格式化 ---------- */
  // 金额按“万元”展示，超过 1 亿再升一级
  function money(value) {
    var n = Number(value) || 0;
    if (n >= 100000000) return (n / 100000000).toFixed(2) + ' 亿元';
    if (n >= 10000) return (n / 10000).toFixed(1) + ' 万';
    return n.toLocaleString('zh-CN');
  }
  function priceText(value) {
    return '¥ ' + money(value);
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dateText(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d.getTime())) return value;
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function query(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : '';
  }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // 关键词高亮：先转义再包 <mark>
  function highlight(text, keyword) {
    var safe = escapeHtml(text);
    if (!keyword) return safe;
    var kw = escapeHtml(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp('(' + kw + ')', 'gi'), '<mark>$1</mark>');
  }
  function imgUrl(path) {
    if (!path) return BASE + 'assets/img/product-wind.jpg';
    return /^(http|data:)/.test(path) ? path : BASE + path;
  }
  function link(path) {
    return /^(http|#|mailto)/.test(path) ? path : BASE + path;
  }

  /* ---------- 4. 本地存储 ---------- */
  var KEYS = {
    quote: 'hy:quote',        // 询价清单
    orders: 'hy:orders',      // 询价单
    user: 'hy:user',          // 注册用户
    token: 'hy:token',        // 登录态
    favorite: 'hy:favorite',  // 收藏
    history: 'hy:history',    // 浏览历史
    addr: 'hy:address',       // 收货/项目地址
    theme: 'hy:theme',
    messages: 'hy:messages',  // 联系表单留言
    cart: 'hy:quote'
  };

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      toast('本地存储不可用，请检查浏览器隐私设置');
      return false;
    }
  }

  /* ---------- 5. 询价清单 ---------- */
  function getQuote() {
    var list = read(KEYS.quote, []);
    return Array.isArray(list) ? list : [];
  }
  function saveQuote(list) {
    write(KEYS.quote, list);
    syncQuoteCount();
  }
  function quoteCount() {
    return getQuote().reduce(function (sum, item) { return sum + Number(item.qty || 0); }, 0);
  }
  function quoteSubtotal(item) {
    return (Number(item.price) + Number(item.delta || 0)) * Number(item.qty || 0);
  }
  function quoteTotal() {
    return getQuote().reduce(function (sum, item) { return sum + quoteSubtotal(item); }, 0);
  }
  function addQuote(product, configName, delta, qty) {
    if (!product) return { ok: false };
    var list = getQuote();
    var key = product.id + '|' + configName;
    var found = list.filter(function (i) { return i.id + '|' + i.config === key; })[0];
    if (found) {
      found.qty = Math.min(99, Number(found.qty) + Number(qty || 1));
    } else {
      list.push({
        id: product.id,
        name: product.name,
        model: product.model,
        cover: product.cover,
        unit: product.unit,
        price: Number(product.price),
        config: configName || '标准型',
        delta: Number(delta || 0),
        qty: Math.min(99, Number(qty || 1))
      });
    }
    saveQuote(list);
    return { ok: true, count: quoteCount() };
  }
  function updateQty(id, config, qty) {
    var list = getQuote();
    list.forEach(function (item) {
      if (item.id === id && item.config === config) {
        item.qty = Math.max(1, Math.min(99, Number(qty) || 1));
      }
    });
    saveQuote(list);
  }
  function removeQuote(id, config) {
    saveQuote(getQuote().filter(function (item) { return !(item.id === id && item.config === config); }));
  }
  function clearQuote() { saveQuote([]); }

  function syncQuoteCount() {
    $$('[data-quote-count]').forEach(function (node) {
      node.textContent = quoteCount();
    });
  }

  /* ---------- 6. 收藏 / 历史 ---------- */
  function getFavorite() { var v = read(KEYS.favorite, []); return Array.isArray(v) ? v : []; }
  function toggleFavorite(id) {
    var list = getFavorite();
    var idx = list.indexOf(id);
    if (idx > -1) { list.splice(idx, 1); } else { list.push(id); }
    write(KEYS.favorite, list);
    return idx === -1;
  }
  function isFavorite(id) { return getFavorite().indexOf(id) > -1; }

  function pushHistory(id) {
    if (!id) return;
    var list = read(KEYS.history, []);
    if (!Array.isArray(list)) list = [];
    list = list.filter(function (i) { return i !== id; });
    list.unshift(id);
    write(KEYS.history, list.slice(0, 12));
  }

  /* ---------- 7. 登录态 ---------- */
  function currentUser() {
    var token = null;
    try { token = localStorage.getItem(KEYS.token); } catch (e) {}
    return token ? read(KEYS.user, null) : null;
  }

  /* ---------- 8. Toast ---------- */
  var toastTimer = null;
  function toast(message) {
    var node = $('#toast');
    if (!node) {
      node = el('div', 'toast', '');
      node.id = 'toast';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('is-show'); }, 2600);
  }

  /* ---------- 9. 导航：滚动固化 / 抽屉 / 主题 ---------- */
  function initNav() {
    var header = $('#siteHeader');
    if (!header) return;

    function sync() { header.classList.toggle('is-solid', window.scrollY > 20); }
    sync();
    window.addEventListener('scroll', sync, { passive: true });

    var burger = $('#burgerBtn');
    var drawer = $('#mobileDrawer');
    if (burger) {
      burger.addEventListener('click', function () {
        var open = !header.classList.contains('is-open');
        header.classList.toggle('is-open', open);
        burger.setAttribute('aria-expanded', String(open));
        if (drawer) drawer.setAttribute('aria-hidden', String(!open));
        document.body.style.overflow = open ? 'hidden' : '';
      });
    }
    if (drawer) {
      drawer.addEventListener('click', function (e) {
        if (e.target.closest('a')) {
          header.classList.remove('is-open');
          if (burger) burger.setAttribute('aria-expanded', 'false');
          if (drawer) drawer.setAttribute('aria-hidden', 'true');
          document.body.style.overflow = '';
        }
      });
    }
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1024 && header.classList.contains('is-open')) {
        header.classList.remove('is-open');
        document.body.style.overflow = '';
      }
    });
  }

  function initTheme() {
    var btn = $('#themeBtn');
    var root = document.documentElement;
    var lock = document.body.getAttribute('data-theme-lock');
    var saved = null;
    try { saved = localStorage.getItem(KEYS.theme); } catch (e) {}

    function apply(theme, persist) {
      root.setAttribute('data-theme', theme);
      if (btn) btn.setAttribute('aria-pressed', String(theme === 'dark'));
      if (persist) { try { localStorage.setItem(KEYS.theme, theme); } catch (e) {} }
    }

    if (lock === 'light' || lock === 'dark') {
      // 后台等页面可用 data-theme-lock 固定主题，避免继承前台的深色偏好
      apply(lock, false);
      return;
    }

    apply(saved === 'dark' ? 'dark' : 'light', false);

    if (btn) {
      btn.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next, true);
        toast(next === 'dark' ? '已切换到深色模式' : '已切换到浅色模式');
      });
    }
  }

  /* ---------- 10. 页脚年份 ---------- */
  function initYear() {
    $$('[data-year]').forEach(function (node) { node.textContent = new Date().getFullYear(); });
  }

  /* ---------- 11. 本地文件协议提示 ---------- */
  function checkProtocol() {
    if (location.protocol !== 'file:') return;
    var bar = el('div', 'proto-tip', '<b>当前以文件方式打开，产品数据无法加载。</b> 请在站点根目录双击 <code>启动官网.bat</code>，或执行 <code>python -m http.server 8936</code> 后访问 http://127.0.0.1:8936');
    document.body.appendChild(bar);
  }

  /* ---------- 12. 页面路由高亮 ---------- */
  function initActiveNav() {
    var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
    $$('.nav__links a, .drawer__nav a').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (href.indexOf(page + '.html') > -1) a.classList.add('is-current');
    });
  }

  /* ---------- 13. 全局搜索：任意页面可检索产品 / 案例 / 新闻 / 页面 ---------- */
  var SEARCH_PAGES = [
    { title: '首页', href: 'index.html', meta: '品牌、产品线与项目总览' },
    { title: '关于我们', href: 'pages/about.html', meta: '集团简介、发展历程、资质认证、制造基地' },
    { title: '产品与方案', href: 'pages/products.html', meta: '12 款整机与系统，支持分类、场景与排序筛选' },
    { title: '项目案例', href: 'pages/cases.html', meta: '8 个已交付项目，按区域与容量查看' },
    { title: '新闻动态', href: 'pages/news.html', meta: '10 条集团与产品新闻' },
    { title: '联系我们', href: 'pages/contact.html', meta: '电话、邮箱、地址与在线留言' },
    { title: '询价清单', href: 'pages/quote.html', meta: '已选产品、配置与合计金额' },
    { title: '提交询价', href: 'pages/checkout.html', meta: '填写项目信息，生成询价单' },
    { title: '用户中心', href: 'pages/user.html', meta: '我的询价单、收藏与浏览历史' },
    { title: '登录与注册', href: 'pages/login.html', meta: '本机账号登录，纯前端演示' }
  ];

  function initGlobalSearch() {
    var triggers = [];
    $$('#searchBtn, #siteHeader .icon-btn[aria-label*="搜索"]').forEach(function (node) {
      if (triggers.indexOf(node) === -1) triggers.push(node);
    });
    if (!triggers.length) return;

    var TYPE_ORDER = ['产品', '案例', '新闻', '页面'];
    var dialog = null, input = null, bodyEl = null, countEl = null;
    var promise = null, flat = [], active = -1, lastFocus = null, timer = null;
    var dataLoading = null;

    /* 数据层按需加载：没有引入 data.js 的页面在首次搜索时再补上 */
    function ensureData() {
      if (window.HYData) return Promise.resolve(window.HYData);
      if (dataLoading) return dataLoading;
      dataLoading = new Promise(function (resolve) {
        var s = document.createElement('script');
        s.src = BASE + 'assets/js/data.js';
        s.onload = function () { resolve(window.HYData || null); };
        s.onerror = function () { resolve(null); };
        document.head.appendChild(s);
      });
      return dataLoading;
    }

    function buildIndex() {
      if (promise) return promise;
      promise = ensureData().then(function () {
        if (!window.HYData) return [];
        return Promise.all([
        window.HYData.getProducts(),
        window.HYData.getCases(),
        window.HYData.getNews(),
        window.HYData.getCategories()
      ]).then(function (res) {
        var products = res[0] || [], cases = res[1] || [], news = res[2] || [];
        var cats = res[3] || { list: [], scenes: [] };
        var catMap = {}, sceneMap = {};
        (cats.list || []).forEach(function (c) { catMap[c.id] = c.name; });
        (cats.scenes || []).forEach(function (s) { sceneMap[s.id] = s.name; });

        var items = [];
        products.forEach(function (p) {
          var scenes = (p.scenes || []).map(function (s) { return sceneMap[s] || s; }).join(' ');
          items.push({
            type: '产品',
            title: p.name,
            meta: [p.model, catMap[p.categoryId] || '', p.subtitle].filter(Boolean).join(' · '),
            href: window.HYData.productHref(p.id),
            hay: [p.name, p.model, p.subtitle, catMap[p.categoryId] || '', scenes,
                  (p.tags || []).join(' '), p.summary || ''].join(' ')
          });
        });
        cases.forEach(function (c) {
          items.push({
            type: '案例',
            title: c.title,
            meta: [c.region, c.capacity, catMap[c.categoryId] || ''].filter(Boolean).join(' · '),
            href: BASE + 'pages/case-detail.html?id=' + encodeURIComponent(c.id),
            hay: [c.title, c.region, c.capacity, c.year, c.summary || ''].join(' ')
          });
        });
        news.forEach(function (n) {
          items.push({
            type: '新闻',
            title: n.title,
            meta: [n.category, dateText(n.date)].filter(Boolean).join(' · '),
            href: BASE + 'pages/news-detail.html?id=' + encodeURIComponent(n.id),
            hay: [n.title, n.category, n.summary || ''].join(' ')
          });
        });
        SEARCH_PAGES.forEach(function (pg) {
          items.push({
            type: '页面',
            title: pg.title,
            meta: pg.meta,
            href: BASE + pg.href,
            hay: pg.title + ' ' + pg.meta
          });
        });
        return items;
      }).catch(function () { return []; });
      }).catch(function () { return []; });
      return promise;
    }

    function showHint() {
      flat = [];
      active = -1;
      bodyEl.innerHTML = '<p class="gsearch__hint">输入关键词，可检索 12 款产品、8 个项目案例、10 条新闻与全部页面。<br>试试「风电」「储能」「内蒙古」「认证」。</p>';
      if (countEl) countEl.textContent = '';
    }

    function render(list, kw) {
      flat = [];
      active = -1;
      if (!list.length) {
        bodyEl.innerHTML = '<p class="gsearch__empty"><strong>没有找到「' + escapeHtml(kw) + '」</strong><br>换一个关键词试试，例如「风电」「储能」「案例」或「联系」。</p>';
        countEl.textContent = '';
        return;
      }
      var groups = {};
      list.forEach(function (it) {
        if (!groups[it.type]) groups[it.type] = [];
        groups[it.type].push(it);
      });
      var out = '';
      TYPE_ORDER.forEach(function (type) {
        var arr = groups[type];
        if (!arr) return;
        out += '<div class="gsearch__group"><p class="gsearch__group-title">' +
               type + '<em>共 ' + arr.length + ' 条</em></p>';
        arr.slice(0, 5).forEach(function (it) {
          flat.push(it);
          out += '<a class="gsearch__item" href="' + it.href + '" data-gs-index="' + (flat.length - 1) + '">' +
                   '<span class="gsearch__text">' +
                     '<span class="gsearch__title">' + highlight(it.title, kw) + '</span>' +
                     '<span class="gsearch__meta">' + escapeHtml(it.meta) + '</span>' +
                   '</span>' +
                 '</a>';
        });
        out += '</div>';
      });
      bodyEl.innerHTML = out;
      countEl.textContent = '共 ' + list.length + ' 条结果';
      bodyEl.scrollTop = 0;
    }

    function run(kw) {
      var q = String(kw || '').trim();
      if (!q) { showHint(); return; }
      var low = q.toLowerCase();
      var words = low.split(/\s+/).filter(Boolean);
      buildIndex().then(function (items) {
        if (input.value.trim() !== q) return;
        var hits = [];
        items.forEach(function (it) {
          var title = it.title.toLowerCase(), hay = it.hay.toLowerCase();
          var score = 0;
          if (title === low) score = 6;
          else if (title.indexOf(low) > -1) score = 5;
          else if (hay.indexOf(low) > -1) score = 3;
          else if (words.length > 1 && words.every(function (w) { return hay.indexOf(w) > -1; })) score = 2;
          if (score) hits.push({ item: it, score: score });
        });
        hits.sort(function (a, b) { return b.score - a.score; });
        render(hits.map(function (h) { return h.item; }), q);
      });
    }

    function move(step) {
      if (!flat.length) return;
      active = (active + step + flat.length) % flat.length;
      $$('.gsearch__item', bodyEl).forEach(function (node, i) {
        node.classList.toggle('is-active', i === active);
        if (i === active && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' });
      });
    }

    function go() {
      if (active > -1 && flat[active]) { location.href = flat[active].href; return; }
      if (flat.length) location.href = flat[0].href;
    }

    function close() {
      if (!dialog || !dialog.classList.contains('is-open')) return;
      dialog.classList.remove('is-open');
      dialog.setAttribute('hidden', '');
      document.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function build() {
      if (dialog) return;
      dialog = el('div', 'gsearch', '');
      dialog.id = 'globalSearch';
      dialog.setAttribute('hidden', '');
      dialog.innerHTML =
        '<div class="gsearch__mask" data-gs-close></div>' +
        '<div class="gsearch__panel" role="dialog" aria-modal="true" aria-label="站内搜索">' +
          '<div class="gsearch__bar">' +
            '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16.4 16.4 21 21" stroke="currentColor" stroke-width="1.8"/></svg>' +
            '<input class="gsearch__input" id="gsearchInput" type="search" placeholder="搜索产品、案例、新闻或页面" autocomplete="off" spellcheck="false" aria-label="站内搜索关键词">' +
            '<button class="gsearch__esc" type="button" data-gs-close aria-label="关闭搜索">Esc</button>' +
          '</div>' +
          '<div class="gsearch__body" id="gsearchBody"></div>' +
          '<div class="gsearch__foot"><span>↑↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span><span class="gsearch__count" id="gsearchCount"></span></div>' +
        '</div>';
      document.body.appendChild(dialog);
      input = $('#gsearchInput', dialog);
      bodyEl = $('#gsearchBody', dialog);
      countEl = $('#gsearchCount', dialog);

      dialog.addEventListener('click', function (e) {
        if (e.target.closest('[data-gs-close]')) { close(); }
      });
      dialog.addEventListener('mousemove', function (e) {
        var link = e.target.closest('.gsearch__item');
        if (!link) return;
        var i = Number(link.getAttribute('data-gs-index'));
        if (i !== active) {
          active = i;
          $$('.gsearch__item', bodyEl).forEach(function (node, k) {
            node.classList.toggle('is-active', k === i);
          });
        }
      });
      input.addEventListener('input', function () {
        clearTimeout(timer);
        var val = input.value;
        timer = setTimeout(function () { run(val); }, 160);
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); go(); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
    }

    function open(kw) {
      build();
      lastFocus = document.activeElement;
      dialog.removeAttribute('hidden');
      dialog.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      input.value = kw || '';
      if (kw) run(kw); else showHint();
      setTimeout(function () { input.focus(); input.select(); }, 30);
    }

    triggers.forEach(function (node) {
      node.setAttribute('aria-haspopup', 'dialog');
      node.setAttribute('aria-label', '站内搜索');
      node.addEventListener('click', function (e) {
        e.preventDefault();
        open('');
      });
    });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        open('');
      } else if (e.key === 'Escape') {
        close();
      }
    });

    var preset = query('q');
    if (preset) open(preset);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    initTheme();
    initYear();
    initActiveNav();
    initGlobalSearch();
    syncQuoteCount();
    checkProtocol();
  });

  /* ---------- 13. 对外接口 ---------- */
  window.HY = {
    BASE: BASE,
    $: $,
    $$: $$,
    el: el,
    money: money,
    priceText: priceText,
    dateText: dateText,
    query: query,
    escapeHtml: escapeHtml,
    highlight: highlight,
    imgUrl: imgUrl,
    link: link,
    keys: KEYS,
    read: read,
    write: write,
    getQuote: getQuote,
    quoteCount: quoteCount,
    quoteTotal: quoteTotal,
    quoteSubtotal: quoteSubtotal,
    addQuote: addQuote,
    updateQty: updateQty,
    removeQuote: removeQuote,
    clearQuote: clearQuote,
    syncQuoteCount: syncQuoteCount,
    getFavorite: getFavorite,
    toggleFavorite: toggleFavorite,
    isFavorite: isFavorite,
    pushHistory: pushHistory,
    currentUser: currentUser,
    toast: toast
  };
})();

