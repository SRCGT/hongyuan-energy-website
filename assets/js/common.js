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

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    initTheme();
    initYear();
    initActiveNav();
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

