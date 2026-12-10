/* ============================================================
   鸿远集团 · 企业官网
   assets/js/admin.js — 运营后台（登录 / 概览 / 内容 CRUD / 询价单 / 留言 / 数据发布）
   依赖：common.js（window.HY）、data.js（window.HYData）
   说明：纯静态演示后台，数据写入 localStorage 覆盖层，前台即时可见。
   ============================================================ */

(function () {
  'use strict';

  var HY = window.HY;
  var D = window.HYData;
  if (!HY || !D) return;

  var $ = HY.$, $$ = HY.$$;

  /* ---------------- 常量 ---------------- */
  var SESSION_KEY = 'hy:admin:session';
  var MSGREAD_KEY = 'hy:admin:msgread';
  var OV = 'hy:override:';
  var ADMIN = { user: 'admin', pass: 'hongyuan2026', name: '内容管理员' };
  var ORDER_STATUS = ['待报价', '已报价', '已完成', '已关闭'];
  var NEWS_CATS = ['集团新闻', '产品动态', '项目进展', '行业观察'];

  var TITLES = {
    dashboard: '数据概览',
    products: '产品管理',
    cases: '案例管理',
    news: '新闻管理',
    banners: '轮播管理',
    categories: '分类管理',
    orders: '询价单',
    messages: '在线留言',
    data: '数据与发布'
  };

  var state = {
    view: 'dashboard',
    ready: false,
    q: '',
    cat: '',
    status: '',
    data: { products: [], categories: [], scenes: [], banners: [], cases: [], news: [] }
  };

  var modal = $('#modal');

  /* ---------------- 小工具 ---------------- */
  function esc(v) { return HY.escapeHtml(String(v == null ? '' : v)); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function uid(prefix) { return prefix + Date.now().toString(36).slice(-5); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function debounce(fn, wait) {
    var t = null;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  }
  function catName(id) {
    var c = state.data.categories.filter(function (x) { return x.id === id; })[0];
    return c ? c.name : (id || '—');
  }
  function dateKey(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value).slice(0, 10);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------------- 业务数据 ---------------- */
  function getOrders() {
    var v = HY.read(HY.keys.orders, []);
    return Array.isArray(v) ? v : [];
  }
  function getMessages() {
    var v = HY.read(HY.keys.messages, []);
    return Array.isArray(v) ? v : [];
  }
  function readIds() {
    var v = HY.read(MSGREAD_KEY, []);
    return Array.isArray(v) ? v : [];
  }
  function markRead(id) {
    var ids = readIds();
    if (ids.indexOf(id) < 0) { ids.push(id); HY.write(MSGREAD_KEY, ids); }
  }

  /* ---------------- 登录 ---------------- */
  function bindLogin() {
    var form = $('#loginForm');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = $('#loginUser').value.trim();
      var p = $('#loginPass').value;
      if (u === ADMIN.user && p === ADMIN.pass) {
        HY.write(SESSION_KEY, { name: ADMIN.name, at: new Date().toISOString() });
        $('#loginErr').textContent = '';
        start();
      } else {
        $('#loginErr').textContent = '账号或密码不正确，请使用下方提示的演示账号。';
      }
    });
  }

  function logout() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    location.reload();
  }

  /* ---------------- 启动 ---------------- */
  function start() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;

    var session = HY.read(SESSION_KEY, null);
    if (session && session.name) $('#admUserName').textContent = session.name;

    Promise.all([
      D.getProducts(), D.getCategories(), D.getBanners(), D.getCases(), D.getNews()
    ]).then(function (res) {
      state.data.products = res[0] || [];
      var cats = res[1] || {};
      state.data.categories = (cats.list || []).slice();
      state.data.scenes = cats.scenes || [];
      state.data.banners = ((res[2] && res[2].list) || []).slice();
      state.data.cases = res[3] || [];
      state.data.news = res[4] || [];
      D.bindScenes(cats);
      state.ready = true;

      var hash = (location.hash || '').replace('#', '');
      if (TITLES[hash]) state.view = hash;
      render();
    }).catch(function (err) {
      console.error(err);
      $('#view').innerHTML = '<div class="adm-empty">数据加载失败，请确认通过本地服务器访问站点。</div>';
    });
  }

  /* ---------------- 外壳交互 ---------------- */
  function bindShell() {
    $('#admNav').addEventListener('click', function (e) {
      var link = e.target.closest('[data-view]');
      if (!link) return;
      e.preventDefault();
      go(link.getAttribute('data-view'));
    });

    $('#logoutBtn').addEventListener('click', function () {
      if (confirm('确定退出后台吗？')) logout();
    });

    var burger = $('#admBurger');
    burger.addEventListener('click', function () {
      var shell = $('#appView');
      var open = !shell.classList.contains('is-nav-open');
      shell.classList.toggle('is-nav-open', open);
      burger.setAttribute('aria-expanded', String(open));
    });

    $('#view').addEventListener('click', onViewClick);

    /* 询价单状态直接在列表里改 */
    $('#view').addEventListener('change', function (e) {
      var sel = e.target.closest('select[data-status]');
      if (!sel) return;
      var no = sel.getAttribute('data-status');
      var orders = getOrders();
      var order = orders.filter(function (o) { return o.no === no; })[0];
      if (!order) return;
      order.status = sel.value;
      HY.write(HY.keys.orders, orders);
      updateBadges();
      HY.toast('询价单 ' + no + ' 状态已更新为「' + sel.value + '」');
    });

    modal.addEventListener('click', function (e) {
      if (e.target === modal || e.target.closest('[data-close]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
    });
    $('#modalForm').addEventListener('submit', saveEditor);

    window.addEventListener('hashchange', function () {
      var v = (location.hash || '#dashboard').slice(1);
      if (TITLES[v] && v !== state.view) go(v, true);
    });
  }

  function go(view, fromHash) {
    if (!TITLES[view]) view = 'dashboard';
    state.view = view;
    state.q = '';
    state.cat = '';
    state.status = '';
    if (!fromHash) {
      try { history.replaceState(null, '', '#' + view); } catch (e) {}
    }
    var shell = $('#appView');
    shell.classList.remove('is-nav-open');
    $('#admBurger').setAttribute('aria-expanded', 'false');
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function render() {
    if (!state.ready) return;
    var views = {
      dashboard: viewDashboard,
      products: viewProducts,
      cases: viewCases,
      news: viewNews,
      banners: viewBanners,
      categories: viewCategories,
      orders: viewOrders,
      messages: viewMessages,
      data: viewData
    };
    $('#view').innerHTML = (views[state.view] || views.dashboard)();
    $('#crumbTitle').textContent = TITLES[state.view];
    document.title = TITLES[state.view] + ' · 鸿远集团运营后台';

    $$('#admNav [data-view]').forEach(function (a) {
      a.classList.toggle('is-active', a.getAttribute('data-view') === state.view);
    });

    if (state.view === 'products') bindProducts();
    if (state.view === 'cases') bindCases();
    if (state.view === 'news') bindNews();

    updateBadges();
  }

  function updateBadges() {
    var pending = getOrders().filter(function (o) {
      return o.status === '待报价' || o.status === '待处理';
    }).length;
    var unread = getMessages().filter(function (m) { return readIds().indexOf(m.id) < 0; }).length;

    var ob = $('#navOrderBadge');
    var mb = $('#navMsgBadge');
    if (ob) { ob.hidden = !pending; ob.textContent = pending; }
    if (mb) { mb.hidden = !unread; mb.textContent = unread; }
  }

  /* ---------------- 通用头部 ---------------- */
  function head(title, desc, tools) {
    return '<div class="adm-head"><div><h1>' + title + '</h1></div>' +
      (tools ? '<div class="adm-head__tools">' + tools + '</div>' : '') +
      '<p>' + desc + '</p></div>';
  }

  /* =========================================================
     1. 数据概览
     ========================================================= */
  function viewDashboard() {
    var orders = getOrders();
    var msgs = getMessages();
    var pending = orders.filter(function (o) { return o.status === '待报价' || o.status === '待处理'; }).length;
    var unread = msgs.filter(function (m) { return readIds().indexOf(m.id) < 0; }).length;

    var chart = last7(orders);
    var max = Math.max.apply(null, chart.map(function (d) { return d.count; }).concat([1]));
    var bars = chart.map(function (d) {
      var h = Math.round((d.count / max) * 100);
      return '<div class="adm-chart__col">' +
        '<div class="adm-chart__bar" data-v="' + d.count + '" style="height:' + Math.max(h, 3) + '%"><em>' + d.count + '</em></div>' +
        '<span>' + d.label + '</span></div>';
    }).join('');

    var health = contentHealth();

    var recent = orders.slice(0, 4);
    var recentRows = recent.length ? recent.map(function (o) {
      return '<tr><td><b>' + esc(o.no) + '</b></td>' +
        '<td>' + esc((o.contact && (o.contact.company || o.contact.name)) || '—') + '</td>' +
        '<td class="num">' + HY.priceText(o.total) + '</td>' +
        '<td>' + statusBadge(o.status) + '</td>' +
        '<td class="adm-ops"><button type="button" data-act="view-order" data-no="' + esc(o.no) + '">查看</button></td></tr>';
    }).join('') : '<tr><td colspan="5"><div class="adm-empty">还没有询价单。在前台提交一次询价后，这里会出现记录。</div></td></tr>';

    return head('数据概览',
      '站点当前共有 ' + state.data.products.length + ' 款产品、' + state.data.cases.length + ' 个案例、' +
      state.data.news.length + ' 条新闻；内容改动保存后会立即同步到前台。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="products">＋ 新增产品</button>' +
      '<button class="adm-btn" type="button" data-act="add" data-type="news">发布新闻</button>') +

      '<div class="adm-kpis">' +
        kpi('产品', state.data.products.length, '款在售 / 含新品', false) +
        kpi('项目案例', state.data.cases.length, '个已交付项目', false) +
        kpi('新闻动态', state.data.news.length, '条对外发布', false) +
        kpi('待处理询价', pending, '合计 ' + orders.length + ' 张询价单', true) +
      '</div>' +

      '<div class="adm-grid2">' +
        '<div class="adm-card"><div class="adm-card__head"><h2>近 7 日询价趋势</h2><span>INQUIRY TREND</span></div>' +
          '<div class="adm-chart">' + bars + '</div></div>' +
        '<div class="adm-card"><div class="adm-card__head"><h2>待办</h2><span>TO-DO</span></div>' +
          '<div class="adm-todo">' +
            '<a href="#orders" data-act="go" data-view="orders"><span>待报价询价单</span><b>' + pending + '</b></a>' +
            '<a href="#messages" data-act="go" data-view="messages"><span>未读在线留言</span><b>' + unread + '</b></a>' +
            '<a href="#news" data-act="go" data-view="news"><span>新闻条目</span><b>' + state.data.news.length + '</b></a>' +
            '<a href="#banners" data-act="go" data-view="banners"><span>首页轮播图</span><b>' + state.data.banners.length + '</b></a>' +
          '</div></div>' +
      '</div>' +

      '<div class="adm-grid2">' +
        '<div class="adm-card"><div class="adm-card__head"><h2>最近询价单</h2><span>LATEST</span>' +
          '<button class="adm-btn adm-btn--sm" type="button" data-act="go" data-view="orders">全部</button></div>' +
          '<div class="adm-tablewrap"><table class="adm-table" style="min-width:520px"><thead><tr><th>单号</th><th>客户</th><th>参考合计</th><th>状态</th><th>操作</th></tr></thead>' +
          '<tbody>' + recentRows + '</tbody></table></div></div>' +
        '<div class="adm-card"><div class="adm-card__head"><h2>内容完整度</h2><span>QUALITY</span></div>' +
          health.map(function (h) {
            return '<div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-soft);margin-bottom:6px"><span>' + h.label + '</span><b>' + h.value + '%</b></div>' +
              '<div style="height:5px;background:var(--bg-alt)"><i style="display:block;height:100%;width:' + h.value + '%;background:var(--gold)"></i></div></div>';
          }).join('') +
          '<p style="margin-top:18px;font-size:11.5px;line-height:1.9;color:var(--muted)">完整度按“封面、简介、结构化字段是否齐全”估算，用于提醒补全内容。</p>' +
        '</div>' +
      '</div>';
  }

  function kpi(label, value, note, gold) {
    return '<div class="adm-kpi' + (gold ? ' adm-kpi--gold' : '') + '"><span>' + label + '</span><b>' + num(value) + '</b><em>' + note + '</em></div>';
  }

  function last7(orders) {
    var out = [];
    var now = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      out.push({
        label: (d.getMonth() + 1) + '/' + d.getDate(),
        count: orders.filter(function (o) { return dateKey(o.createdAt) === key; }).length
      });
    }
    return out;
  }

  function contentHealth() {
    function pct(list, test) {
      if (!list.length) return 100;
      return Math.round(list.filter(test).length / list.length * 100);
    }
    return [
      { label: '产品信息', value: pct(state.data.products, function (p) { return p.summary && p.cover && (p.specs || []).length > 2; }) },
      { label: '项目案例', value: pct(state.data.cases, function (c) { return c.summary && (c.desc || []).length && (c.highlights || []).length; }) },
      { label: '新闻动态', value: pct(state.data.news, function (n) { return n.summary && (n.content || []).length > 1 && n.cover; }) }
    ];
  }

  function statusBadge(status) {
    var cls = 'adm-badge';
    if (status === '已报价') cls += ' adm-badge--gold';
    if (status === '已完成') cls += ' adm-badge--green';
    if (status === '已关闭') cls += ' adm-badge--red';
    return '<span class="' + cls + '">' + esc(status || '待报价') + '</span>';
  }

  /* =========================================================
     2. 产品管理
     ========================================================= */
  function viewProducts() {
    var cats = state.data.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
    }).join('');

    return head('产品管理', '维护产品名称、价格、配置与图片；保存后前台产品列表、详情页与首页热度榜同步更新。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="products">＋ 新增产品</button>') +
      '<div class="adm-toolbar">' +
        '<input type="search" id="prodQ" placeholder="搜索产品名称 / 型号 / 标签">' +
        '<select id="prodCat"><option value="">全部分类</option>' + cats + '</select>' +
        '<span class="adm-toolbar__count" id="prodCount"></span>' +
      '</div>' +
      '<div class="adm-tablewrap"><table class="adm-table"><thead><tr>' +
        '<th>封面</th><th>产品</th><th>分类</th><th>参考价</th><th>热度</th><th>状态</th><th>操作</th>' +
      '</tr></thead><tbody id="prodTbody"></tbody></table></div>';
  }

  function bindProducts() {
    var q = $('#prodQ'), cat = $('#prodCat');
    q.value = state.q;
    cat.value = state.cat;

    q.addEventListener('input', debounce(function () { state.q = q.value.trim(); paintProducts(); }, 180));
    cat.addEventListener('change', function () { state.cat = cat.value; paintProducts(); });
    paintProducts();
  }

  function paintProducts() {
    var kw = state.q.toLowerCase();
    var list = state.data.products.filter(function (p) {
      var okCat = !state.cat || p.categoryId === state.cat;
      var okKw = !kw || (p.name + p.model + (p.tags || []).join('')).toLowerCase().indexOf(kw) > -1;
      return okCat && okKw;
    });

    var tbody = $('#prodTbody');
    var count = $('#prodCount');
    if (count) count.textContent = '共 ' + list.length + ' 款 / 全部 ' + state.data.products.length + ' 款';

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="adm-empty">没有匹配的产品，换个关键词或分类试试。</div></td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (p) {
      var idx = state.data.products.indexOf(p);
      return '<tr>' +
        '<td><img src="' + HY.imgUrl(p.cover) + '" alt="' + esc(p.name) + '"></td>' +
        '<td><b>' + esc(p.name) + '</b><br><small>' + esc(p.model) + '</small></td>' +
        '<td>' + esc(catName(p.categoryId)) + '</td>' +
        '<td class="num">' + HY.priceText(p.price) + '<br><small>/ ' + esc(p.unit) + '</small></td>' +
        '<td class="num">' + num(D.heat(p)) + '<br><small>' + num(p.views) + ' 浏览</small></td>' +
        '<td>' + (p.isNew ? '<span class="adm-badge adm-badge--gold">新品</span>' : '<span class="adm-badge">在售</span>') + '</td>' +
        '<td class="adm-ops">' +
          '<a href="pages/product-detail.html?id=' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener">预览</a>' +
          '<button type="button" data-act="edit" data-type="products" data-idx="' + idx + '">编辑</button>' +
          '<button type="button" data-act="del" data-type="products" data-idx="' + idx + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');
  }

  /* =========================================================
     3. 案例管理
     ========================================================= */
  function viewCases() {
    return head('案例管理', '案例是官网最有说服力的内容。可维护项目规模、交付年份、关键数据与现场图。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="cases">＋ 新增案例</button>') +
      '<div class="adm-toolbar">' +
        '<input type="search" id="caseQ" placeholder="搜索项目名称 / 地区">' +
        '<span class="adm-toolbar__count" id="caseCount"></span>' +
      '</div>' +
      '<div class="adm-tablewrap"><table class="adm-table"><thead><tr>' +
        '<th>封面</th><th>项目</th><th>类型</th><th>规模</th><th>年份</th><th>操作</th>' +
      '</tr></thead><tbody id="caseTbody"></tbody></table></div>';
  }

  function bindCases() {
    var q = $('#caseQ');
    q.value = state.q;
    q.addEventListener('input', debounce(function () { state.q = q.value.trim(); paintCases(); }, 180));
    paintCases();
  }

  function paintCases() {
    var kw = state.q.toLowerCase();
    var list = state.data.cases.filter(function (c) {
      return !kw || (c.title + c.region + c.capacity).toLowerCase().indexOf(kw) > -1;
    });

    var tbody = $('#caseTbody');
    var count = $('#caseCount');
    if (count) count.textContent = '共 ' + list.length + ' 个 / 全部 ' + state.data.cases.length + ' 个';

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="adm-empty">没有匹配的案例。</div></td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (c) {
      var idx = state.data.cases.indexOf(c);
      return '<tr>' +
        '<td><img src="' + HY.imgUrl(c.cover) + '" alt="' + esc(c.title) + '"></td>' +
        '<td><b>' + esc(c.title) + '</b><br><small>' + esc(c.region) + '</small></td>' +
        '<td>' + esc(catName(c.categoryId)) + '</td>' +
        '<td>' + esc(c.capacity) + '</td>' +
        '<td class="num">' + esc(c.year) + '</td>' +
        '<td class="adm-ops">' +
          '<a href="pages/case-detail.html?id=' + encodeURIComponent(c.id) + '" target="_blank" rel="noopener">预览</a>' +
          '<button type="button" data-act="edit" data-type="cases" data-idx="' + idx + '">编辑</button>' +
          '<button type="button" data-act="del" data-type="cases" data-idx="' + idx + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');
  }

  /* =========================================================
     4. 新闻管理
     ========================================================= */
  function viewNews() {
    return head('新闻管理', '新闻按“置顶 + 日期”排序，正文支持以 “## ” 开头的小标题。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="news">＋ 发布新闻</button>') +
      '<div class="adm-toolbar">' +
        '<input type="search" id="newsQ" placeholder="搜索标题 / 摘要">' +
        '<select id="newsCat"><option value="">全部栏目</option>' +
          NEWS_CATS.map(function (c) { return '<option value="' + c + '">' + c + '</option>'; }).join('') +
        '</select>' +
        '<span class="adm-toolbar__count" id="newsCount"></span>' +
      '</div>' +
      '<div class="adm-tablewrap"><table class="adm-table"><thead><tr>' +
        '<th>封面</th><th>标题</th><th>栏目</th><th>日期</th><th>阅读</th><th>操作</th>' +
      '</tr></thead><tbody id="newsTbody"></tbody></table></div>';
  }

  function bindNews() {
    var q = $('#newsQ'), cat = $('#newsCat');
    q.value = state.q;
    cat.value = state.cat;
    q.addEventListener('input', debounce(function () { state.q = q.value.trim(); paintNews(); }, 180));
    cat.addEventListener('change', function () { state.cat = cat.value; paintNews(); });
    paintNews();
  }

  function paintNews() {
    var kw = state.q.toLowerCase();
    var list = state.data.news.filter(function (n) {
      var okCat = !state.cat || n.category === state.cat;
      var okKw = !kw || (n.title + n.summary).toLowerCase().indexOf(kw) > -1;
      return okCat && okKw;
    }).sort(function (a, b) {
      if (!!b.isTop !== !!a.isTop) return b.isTop ? 1 : -1;
      return new Date(b.date) - new Date(a.date);
    });

    var tbody = $('#newsTbody');
    var count = $('#newsCount');
    if (count) count.textContent = '共 ' + list.length + ' 条 / 全部 ' + state.data.news.length + ' 条';

    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="adm-empty">没有匹配的新闻。</div></td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (n) {
      var idx = state.data.news.indexOf(n);
      return '<tr>' +
        '<td><img src="' + HY.imgUrl(n.cover) + '" alt="' + esc(n.title) + '"></td>' +
        '<td><b>' + esc(n.title) + '</b>' + (n.isTop ? ' <span class="adm-badge adm-badge--gold">置顶</span>' : '') +
          '<br><small>' + esc((n.summary || '').slice(0, 42)) + (String(n.summary || '').length > 42 ? '…' : '') + '</small></td>' +
        '<td>' + esc(n.category) + '</td>' +
        '<td class="num">' + esc(n.date) + '</td>' +
        '<td class="num">' + num(n.views) + '</td>' +
        '<td class="adm-ops">' +
          '<a href="pages/news-detail.html?id=' + encodeURIComponent(n.id) + '" target="_blank" rel="noopener">预览</a>' +
          '<button type="button" data-act="edit" data-type="news" data-idx="' + idx + '">编辑</button>' +
          '<button type="button" data-act="del" data-type="news" data-idx="' + idx + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');
  }

  /* =========================================================
     5. 轮播管理
     ========================================================= */
  function viewBanners() {
    var rows = state.data.banners.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (b) {
      var idx = state.data.banners.indexOf(b);
      return '<tr>' +
        '<td><img src="' + HY.imgUrl(b.image) + '" alt="' + esc(b.title) + '"></td>' +
        '<td><b>' + esc(b.title) + '</b><br><small>' + esc(b.subtitle || '') + '</small></td>' +
        '<td><small>' + esc(b.link || '') + '</small></td>' +
        '<td class="num">' + (b.order || 0) + '</td>' +
        '<td class="adm-ops">' +
          '<button type="button" data-act="edit" data-type="banners" data-idx="' + idx + '">编辑</button>' +
          '<button type="button" data-act="del" data-type="banners" data-idx="' + idx + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');

    return head('轮播管理', '首页首屏轮播，建议 3–5 条；顺序值越小越靠前，切换间隔在 data/banners.json 的 meta.interval 中设置。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="banners">＋ 新增轮播</button>') +
      '<div class="adm-tablewrap"><table class="adm-table" style="min-width:640px"><thead><tr>' +
        '<th>配图</th><th>标题</th><th>跳转链接</th><th>顺序</th><th>操作</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="5"><div class="adm-empty">还没有轮播图。</div></td></tr>') + '</tbody></table></div>';
  }

  /* =========================================================
     6. 分类管理
     ========================================================= */
  function viewCategories() {
    var rows = state.data.categories.map(function (c) {
      var idx = state.data.categories.indexOf(c);
      var count = state.data.products.filter(function (p) { return p.categoryId === c.id; }).length;
      return '<tr>' +
        '<td><b>' + esc(c.name) + '</b><br><small>' + esc(c.id) + '</small></td>' +
        '<td>' + esc(c.en || '') + '</td>' +
        '<td>' + esc(c.desc || '') + '</td>' +
        '<td class="num">' + count + ' 款</td>' +
        '<td class="num">' + (c.sort || 0) + '</td>' +
        '<td class="adm-ops">' +
          '<button type="button" data-act="edit" data-type="categories" data-idx="' + idx + '">编辑</button>' +
          '<button type="button" data-act="del" data-type="categories" data-idx="' + idx + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');

    var scenes = state.data.scenes.map(function (s) {
      return '<span class="adm-badge">' + esc(s.name) + '</span>';
    }).join(' ');

    return head('分类管理', '产品分类决定前台筛选入口；应用场景为多选标签，用于产品列表的场景筛选。',
      '<button class="adm-btn adm-btn--primary" type="button" data-act="add" data-type="categories">＋ 新增分类</button>') +
      '<div class="adm-tablewrap"><table class="adm-table" style="min-width:620px"><thead><tr>' +
        '<th>名称</th><th>英文</th><th>说明</th><th>产品数</th><th>排序</th><th>操作</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="6"><div class="adm-empty">还没有分类。</div></td></tr>') + '</tbody></table></div>' +
      '<div class="adm-card" style="margin-top:14px"><div class="adm-card__head"><h2>应用场景</h2><span>SCENES</span></div>' +
      '<p style="font-size:12.5px;line-height:1.9;color:var(--muted)">场景标签在 <code>data/categories.json</code> 的 scenes 中维护，前台按场景筛选产品。</p>' +
      '<div class="adm-checks" style="margin-top:12px">' + scenes + '</div></div>';
  }

  /* =========================================================
     7. 询价单
     ========================================================= */
  function viewOrders() {
    var orders = getOrders();
    var counts = {};
    ORDER_STATUS.forEach(function (s) { counts[s] = 0; });
    orders.forEach(function (o) {
      var s = o.status || '待报价';
      counts[s] = (counts[s] || 0) + 1;
    });

    var chips = ORDER_STATUS.map(function (s) {
      return '<button class="adm-btn adm-btn--sm' + (state.status === s ? ' adm-btn--primary' : '') + '" type="button" data-act="filter-order" data-status="' + s + '">' +
        s + ' ' + (counts[s] || 0) + '</button>';
    }).join('');

    var list = orders.filter(function (o) { return !state.status || (o.status || '待报价') === state.status; });

    var rows = list.map(function (o) {
      var c = o.contact || {};
      return '<tr>' +
        '<td><b>' + esc(o.no) + '</b><br><small>' + esc(String(o.createdAt || '').slice(0, 10)) + '</small></td>' +
        '<td>' + esc(c.company || '—') + '<br><small>' + esc(c.name || '') + ' ' + esc(c.phone || '') + '</small></td>' +
        '<td>' + esc(c.location || '—') + '</td>' +
        '<td class="num">' + HY.priceText(o.total) + '</td>' +
        '<td>' + (o.items || []).length + ' 项</td>' +
        '<td><select data-status="' + esc(o.no) + '" style="padding:4px 6px;font-size:12px;border:1px solid var(--line);background:var(--bg);color:var(--text)">' +
          ORDER_STATUS.map(function (s) {
            return '<option value="' + s + '"' + ((o.status || '待报价') === s ? ' selected' : '') + '>' + s + '</option>';
          }).join('') +
        '</select></td>' +
        '<td class="adm-ops"><button type="button" data-act="view-order" data-no="' + esc(o.no) + '">详情</button>' +
        '<button type="button" data-act="del-order" data-no="' + esc(o.no) + '" data-del>删除</button></td>' +
      '</tr>';
    }).join('');

    return head('询价单', '前台“提交询价”生成的订单会落在这里。可修改状态、查看明细或删除记录。',
      '<button class="adm-btn" type="button" data-act="export-orders">导出 CSV</button>') +
      '<div class="adm-toolbar">' + chips +
        '<button class="adm-btn adm-btn--sm' + (state.status === '' ? ' adm-btn--primary' : '') + '" type="button" data-act="filter-order" data-status="">全部 ' + orders.length + '</button>' +
        '<span class="adm-toolbar__count">按提交时间倒序</span>' +
      '</div>' +
      '<div class="adm-tablewrap"><table class="adm-table" style="min-width:860px"><thead><tr>' +
        '<th>单号 / 时间</th><th>客户</th><th>项目地</th><th>参考合计</th><th>条目</th><th>状态</th><th>操作</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="7"><div class="adm-empty">还没有询价单。可先在前台把产品加入询价清单并提交，用于演示。</div></td></tr>') + '</tbody></table></div>';
  }

  function openOrder(no) {
    var order = getOrders().filter(function (o) { return o.no === no; })[0];
    if (!order) return;
    var c = order.contact || {};
    var items = (order.items || []).map(function (it) {
      return '<tr><td>' + esc(it.name) + '</td><td>' + esc(it.model || '—') + '</td><td>' + esc(it.configName || '标准型') + '</td>' +
        '<td class="num">' + it.qty + '</td><td class="num">' + HY.priceText(Number(it.price) + Number(it.delta || 0)) + '</td>' +
        '<td class="num">' + HY.priceText(HY.quoteSubtotal(it)) + '</td></tr>';
    }).join('');

    var body =
      '<div class="adm-detail">' +
        '<dl>' +
          '<dt>询价单号</dt><dd>' + esc(order.no) + '</dd>' +
          '<dt>提交时间</dt><dd>' + esc(String(order.createdAt || '').replace('T', ' ').slice(0, 19)) + '</dd>' +
          '<dt>当前状态</dt><dd>' + statusBadge(order.status) + '</dd>' +
          '<dt>参考合计</dt><dd><b>' + HY.priceText(order.total) + '</b>（不含税，最终以书面报价为准）</dd>' +
          '<dt>单位</dt><dd>' + esc(c.company || '—') + '</dd>' +
          '<dt>联系人</dt><dd>' + esc(c.name || '—') + '　' + esc(c.phone || '') + '</dd>' +
          '<dt>邮箱</dt><dd>' + esc(c.email || '—') + '</dd>' +
          '<dt>项目地</dt><dd>' + esc(c.location || '—') + '</dd>' +
          '<dt>期望交付</dt><dd>' + esc(c.deadline || '未填写') + '</dd>' +
          '<dt>报价方式</dt><dd>' + esc(c.quoteType || '—') + '</dd>' +
          '<dt>需求说明</dt><dd>' + esc(c.remark || '无') + '</dd>' +
        '</dl>' +
        '<h3>询价明细</h3>' +
        '<table><thead><tr><th>产品</th><th>型号</th><th>配置</th><th>数量</th><th>单价</th><th>小计</th></tr></thead><tbody>' +
        (items || '<tr><td colspan="6">无明细</td></tr>') + '</tbody></table>' +
      '</div>';

    openRaw('询价单 ' + order.no, body,
      '<button class="adm-btn" type="button" data-close>关闭</button>');
  }

  /* =========================================================
     8. 在线留言
     ========================================================= */
  function viewMessages() {
    var list = getMessages();
    var unread = list.filter(function (m) { return readIds().indexOf(m.id) < 0; }).length;

    var rows = list.map(function (m) {
      var isUnread = readIds().indexOf(m.id) < 0;
      return '<tr>' +
        '<td><b>' + esc(String(m.at || '').replace('T', ' ').slice(0, 16)) + '</b><br><small>' + esc(m.id) + '</small></td>' +
        '<td>' + esc(m.name || '—') + '<br><small>' + esc(m.phone || '') + '</small></td>' +
        '<td>' + esc(m.org || '—') + '</td>' +
        '<td>' + esc(m.type || '—') + '</td>' +
        '<td>' + esc((m.msg || '').slice(0, 34)) + (String(m.msg || '').length > 34 ? '…' : '') + '</td>' +
        '<td>' + (isUnread ? '<span class="adm-badge adm-badge--gold">未读</span>' : '<span class="adm-badge">已读</span>') + '</td>' +
        '<td class="adm-ops">' +
          '<button type="button" data-act="view-msg" data-id="' + esc(m.id) + '">查看</button>' +
          (isUnread ? '<button type="button" data-act="read-msg" data-id="' + esc(m.id) + '">标为已读</button>' : '') +
          '<button type="button" data-act="del-msg" data-id="' + esc(m.id) + '" data-del>删除</button>' +
        '</td></tr>';
    }).join('');

    return head('在线留言', '来自前台“联系我们”表单，保存在本机 localStorage。当前未读 ' + unread + ' 条。',
      '<button class="adm-btn" type="button" data-act="read-all">全部标为已读</button>') +
      '<div class="adm-tablewrap"><table class="adm-table" style="min-width:860px"><thead><tr>' +
        '<th>时间</th><th>称呼</th><th>单位</th><th>需求类型</th><th>内容摘要</th><th>状态</th><th>操作</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="7"><div class="adm-empty">还没有留言。在前台联系页提交一次即可看到。</div></td></tr>') + '</tbody></table></div>';
  }

  function openMessage(id) {
    var m = getMessages().filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    markRead(id);
    var body =
      '<div class="adm-detail"><dl>' +
        '<dt>留言编号</dt><dd>' + esc(m.id) + '</dd>' +
        '<dt>提交时间</dt><dd>' + esc(String(m.at || '').replace('T', ' ').slice(0, 19)) + '</dd>' +
        '<dt>称呼</dt><dd>' + esc(m.name || '—') + '</dd>' +
        '<dt>单位</dt><dd>' + esc(m.org || '—') + '</dd>' +
        '<dt>电话</dt><dd>' + esc(m.phone || '—') + '</dd>' +
        '<dt>邮箱</dt><dd>' + esc(m.email || '—') + '</dd>' +
        '<dt>需求类型</dt><dd>' + esc(m.type || '—') + '</dd>' +
        '<dt>需求说明</dt><dd style="white-space:pre-wrap">' + esc(m.msg || '') + '</dd>' +
      '</dl></div>';
    openRaw('留言详情', body, '<button class="adm-btn" type="button" data-close>关闭</button>');
    render();
  }

  /* =========================================================
     9. 数据与发布
     ========================================================= */
  function viewData() {
    var types = [
      { key: 'products', label: '产品', file: 'data/products.json' },
      { key: 'categories', label: '分类', file: 'data/categories.json' },
      { key: 'banners', label: '轮播', file: 'data/banners.json' },
      { key: 'cases', label: '案例', file: 'data/cases.json' },
      { key: 'news', label: '新闻', file: 'data/news.json' }
    ];

    var rows = types.map(function (t) {
      var ov = HY.read(OV + t.key, null);
      var overridden = t.key === 'categories' ? !!(ov && Array.isArray(ov.list)) : Array.isArray(ov);
      var count = state.data[t.key] ? state.data[t.key].length : 0;
      return '<tr><td><b>' + t.label + '</b><br><small>' + t.file + '</small></td>' +
        '<td class="num">' + count + ' 条</td>' +
        '<td>' + (overridden ? '<span class="adm-badge adm-badge--gold">已覆盖前台</span>' : '<span class="adm-badge">读取原始 JSON</span>') + '</td>' +
        '<td class="adm-ops"><button type="button" data-act="export-one" data-type="' + t.key + '">导出</button></td></tr>';
    }).join('');

    return head('数据与发布', '后台的修改默认即时写入浏览器覆盖层，前台刷新就能看到；导出的 JSON 可覆盖 data 目录，完成真正的“静态发布”。') +

      '<div class="adm-actions">' +
        '<button class="adm-action" type="button" data-act="publish"><b>重新发布到前台</b><p>把当前 5 类内容重新写入 localStorage 覆盖层，确保前台读取最新版本。</p><span>立即发布 →</span></button>' +
        '<button class="adm-action" type="button" data-act="export-all"><b>导出全部 JSON</b><p>一次性导出产品、分类、轮播、案例、新闻 5 个数据文件，覆盖 data 目录即可发布。</p><span>导出 5 个文件 →</span></button>' +
        '<button class="adm-action" type="button" data-act="export-orders"><b>导出询价单 CSV</b><p>按 Excel 可读的 UTF-8 格式导出全部询价记录，便于做汇报或统计。</p><span>导出 CSV →</span></button>' +
        '<button class="adm-action" type="button" data-act="import"><b>导入数据包</b><p>上传此前导出的合并 JSON，或包含 products / cases / news 等键的数据包，覆盖当前内容。</p><span>选择文件 →</span></button>' +
      '</div>' +

      '<div class="adm-card" style="margin-top:14px"><div class="adm-card__head"><h2>覆盖层状态</h2><span>OVERRIDE</span></div>' +
        '<div class="adm-tablewrap"><table class="adm-table" style="min-width:560px"><thead><tr><th>数据集</th><th>当前条数</th><th>前台来源</th><th>操作</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
        '<div class="adm-status">本地存储占用：<code>' + storageSize() + '</code>　|　' +
          '恢复默认会清除所有内容覆盖层（不影响询价单与留言）。' +
          '<br><button class="adm-btn adm-btn--sm adm-btn--danger" type="button" data-act="reset" style="margin-top:10px">恢复默认数据</button>' +
          ' <button class="adm-btn adm-btn--sm adm-btn--danger" type="button" data-act="clear-biz" style="margin-top:10px">清空询价与留言演示数据</button>' +
        '</div>' +
      '</div>' +
      '<input type="file" id="importFile" accept="application/json,.json" hidden>';
  }

  function storageSize() {
    var total = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('hy:') === 0) total += (localStorage.getItem(k) || '').length + k.length;
      }
    } catch (e) {}
    return (total / 1024).toFixed(1) + ' KB';
  }

  /* =========================================================
     10. 视图事件委托
     ========================================================= */
  function onViewClick(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    e.preventDefault();
    var act = btn.getAttribute('data-act');
    var type = btn.getAttribute('data-type');
    var idx = Number(btn.getAttribute('data-idx'));

    if (act === 'add') return openEditor(type, -1);
    if (act === 'edit') return openEditor(type, idx);
    if (act === 'del') return delItem(type, idx);
    if (act === 'go') return go(btn.getAttribute('data-view'));
    if (act === 'filter-order') { state.status = btn.getAttribute('data-status'); return render(); }
    if (act === 'view-order') return openOrder(btn.getAttribute('data-no'));
    if (act === 'del-order') return delOrder(btn.getAttribute('data-no'));
    if (act === 'view-msg') return openMessage(btn.getAttribute('data-id'));
    if (act === 'read-msg') { markRead(btn.getAttribute('data-id')); render(); return HY.toast('已标记为已读'); }
    if (act === 'read-all') {
      HY.write(MSGREAD_KEY, getMessages().map(function (m) { return m.id; }));
      render(); return HY.toast('全部留言已标记为已读');
    }
    if (act === 'del-msg') return delMessage(btn.getAttribute('data-id'));
    if (act === 'publish') return publishAll();
    if (act === 'export-all') return exportAll();
    if (act === 'export-one') return exportOne(type);
    if (act === 'export-orders') return exportOrders();
    if (act === 'import') return pickImport();
    if (act === 'reset') return resetOverrides();
    if (act === 'clear-biz') return clearBiz();
  }

  /* =========================================================
     11. 编辑器
     ========================================================= */
  function catOptions() {
    return state.data.categories.map(function (c) { return { value: c.id, label: c.name }; });
  }
  function sceneOptions() {
    return state.data.scenes.map(function (s) { return { value: s.id, label: s.name }; });
  }

  var SCHEMA = {
    products: {
      label: '产品',
      blank: function () {
        return {
          id: uid('HY-'), name: '', model: '', subtitle: '', categoryId: state.data.categories[0] ? state.data.categories[0].id : 'wind',
          scenes: [], price: 0, unit: '台', cover: 'assets/img/product-wind.jpg', gallery: [], tags: [],
          configs: [{ name: '标准型', delta: 0 }], specs: [], summary: '',
          views: 0, sales: 0, favorites: 0, createdAt: today(), isNew: false
        };
      },
      fields: [
        { name: 'name', label: '产品名称', req: true, placeholder: '如：HY-5.0/160 陆上风电整机' },
        { name: 'model', label: '型号', placeholder: '如：HY-5.0/160' },
        { name: 'subtitle', label: '一句话卖点', full: true, placeholder: '列表卡片上显示的第二行说明' },
        { name: 'categoryId', label: '产品分类', type: 'select', options: catOptions },
        { name: 'price', label: '参考价（元）', type: 'number' },
        { name: 'unit', label: '计价单位', placeholder: '台 / 套 / 年' },
        { name: 'cover', label: '封面图路径', placeholder: 'assets/img/product-wind.jpg' },
        { name: 'gallery', label: '图集路径', type: 'lines', rows: 3, hint: '每行一个路径；封面会自动加入图集' },
        { name: 'tags', label: '标签', type: 'lines', rows: 3, hint: '每行一个，前台最多显示 3 个' },
        { name: 'summary', label: '产品简介', type: 'textarea', full: true, rows: 3 },
        { name: 'scenes', label: '适用场景', type: 'checks', options: sceneOptions, full: true },
        { name: 'specs', label: '技术参数', type: 'kv', full: true, rows: 5, hint: '每行“参数名=参数值”，如：额定功率=5.0 MW' },
        { name: 'configs', label: '配置选项', type: 'kv', num: true, full: true, rows: 3, hint: '每行“配置名=价差”，如：标准型=0' },
        { name: 'views', label: '浏览量', type: 'number' },
        { name: 'sales', label: '交付量', type: 'number' },
        { name: 'favorites', label: '收藏数', type: 'number' },
        { name: 'isNew', label: '新品标记', type: 'checkbox', text: '在列表显示“新品”角标', full: true }
      ]
    },
    cases: {
      label: '案例',
      blank: function () {
        return {
          id: uid('c-'), title: '', categoryId: 'wind', region: '', capacity: '', year: String(new Date().getFullYear()),
          client: '', cover: 'assets/img/case-wind.jpg', gallery: [], summary: '', desc: [], highlights: []
        };
      },
      fields: [
        { name: 'title', label: '项目名称', req: true, full: true },
        { name: 'categoryId', label: '项目类型', type: 'select', options: catOptions },
        { name: 'region', label: '项目地区', placeholder: '内蒙古 · 乌兰察布' },
        { name: 'capacity', label: '装机 / 规模', placeholder: '200 MW' },
        { name: 'year', label: '交付年份', placeholder: '2026' },
        { name: 'client', label: '客户类型', placeholder: '区域发电集团' },
        { name: 'cover', label: '封面图路径' },
        { name: 'gallery', label: '现场图', type: 'lines', rows: 3, hint: '每行一个路径，详情页展示后 2 张' },
        { name: 'summary', label: '项目摘要', type: 'textarea', full: true, rows: 3 },
        { name: 'desc', label: '正文段落', type: 'lines', full: true, rows: 6, hint: '每行一个段落' },
        { name: 'highlights', label: '关键数据', type: 'kv', full: true, rows: 5, hint: '每行“指标=数值”，详情页显示为数据块' }
      ]
    },
    news: {
      label: '新闻',
      blank: function () {
        return {
          id: uid('n-'), title: '', category: NEWS_CATS[0], date: today(), isTop: false,
          cover: 'assets/img/about-workshop.jpg', summary: '', content: [], views: 0
        };
      },
      fields: [
        { name: 'title', label: '标题', req: true, full: true },
        { name: 'category', label: '栏目', type: 'select', options: function () { return NEWS_CATS.map(function (c) { return { value: c, label: c }; }); } },
        { name: 'date', label: '发布日期', type: 'date' },
        { name: 'cover', label: '封面图路径', full: true },
        { name: 'views', label: '阅读量', type: 'number' },
        { name: 'isTop', label: '置顶', type: 'checkbox', text: '在列表顶部显示', full: true },
        { name: 'summary', label: '摘要', type: 'textarea', full: true, rows: 3 },
        { name: 'content', label: '正文', type: 'lines', full: true, rows: 8, hint: '每行一个段落；以 “## ” 开头会显示为小标题' }
      ]
    },
    banners: {
      label: '轮播',
      blank: function () {
        return {
          id: uid('b'), order: state.data.banners.length + 1, title: '', subtitle: '',
          image: 'assets/img/hero-windfarm.jpg', link: 'pages/products.html', cta: '了解详情'
        };
      },
      fields: [
        { name: 'title', label: '主标题', req: true, full: true },
        { name: 'subtitle', label: '副标题', full: true },
        { name: 'image', label: '配图路径', full: true },
        { name: 'link', label: '跳转链接', placeholder: 'pages/products.html' },
        { name: 'cta', label: '按钮文案', placeholder: '了解详情' },
        { name: 'order', label: '顺序', type: 'number' }
      ]
    },
    categories: {
      label: '分类',
      blank: function () {
        return { id: uid('cat'), name: '', en: '', desc: '', sort: state.data.categories.length + 1 };
      },
      fields: [
        { name: 'name', label: '分类名称', req: true },
        { name: 'en', label: '英文名', placeholder: 'WIND POWER' },
        { name: 'desc', label: '分类说明', full: true },
        { name: 'sort', label: '排序', type: 'number' }
      ]
    }
  };

  function fieldHtml(f, item) {
    var v = item ? item[f.name] : '';
    var id = 'f_' + f.name;
    var box = '<div class="adm-field' + (f.full ? ' full' : '') + '">' +
      '<label for="' + id + '">' + f.label + (f.req ? ' <i style="color:var(--gold)">*</i>' : '') + '</label>';

    if (f.type === 'select') {
      box += '<select id="' + id + '" name="' + f.name + '">' +
        f.options().map(function (o) {
          return '<option value="' + esc(o.value) + '"' + (String(o.value) === String(v) ? ' selected' : '') + '>' + esc(o.label) + '</option>';
        }).join('') + '</select>';
    } else if (f.type === 'checks') {
      box += '<div class="adm-checks">' + f.options().map(function (o) {
        var on = Array.isArray(v) && v.indexOf(o.value) > -1;
        return '<label><input type="checkbox" name="' + f.name + '" value="' + esc(o.value) + '"' + (on ? ' checked' : '') + '>' + esc(o.label) + '</label>';
      }).join('') + '</div>';
    } else if (f.type === 'checkbox') {
      box += '<div class="adm-checks"><label><input type="checkbox" id="' + id + '" name="' + f.name + '"' + (v ? ' checked' : '') + '>' + esc(f.text || '启用') + '</label></div>';
    } else if (f.type === 'textarea' || f.type === 'lines') {
      var text = f.type === 'lines' ? (v || []).join('\n') : (v || '');
      box += '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 4) + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(text) + '</textarea>';
    } else if (f.type === 'kv') {
      var kv = (v || []).map(function (x) {
        return f.num ? (x.name + '=' + x.delta) : (x.k + '=' + x.v);
      }).join('\n');
      box += '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 4) + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(kv) + '</textarea>';
    } else {
      box += '<input id="' + id + '" type="' + (f.type || 'text') + '" name="' + f.name + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(f.placeholder || '') + '">';
    }

    if (f.hint) box += '<small>' + f.hint + '</small>';
    return box + '</div>';
  }

  function openEditor(type, index) {
    var schema = SCHEMA[type];
    if (!schema) return;
    var isNew = index < 0;
    var item = isNew ? schema.blank() : state.data[type][index];
    if (!item) return;

    $('#modalTitle').textContent = (isNew ? '新增' : '编辑') + schema.label;
    $('#modalBody').innerHTML = '<div class="adm-form">' + schema.fields.map(function (f) { return fieldHtml(f, item); }).join('') + '</div>';
    $('#modalFoot').innerHTML =
      '<button class="adm-btn" type="button" data-close>取消</button>' +
      '<button class="adm-btn adm-btn--primary" type="submit">保存并同步前台</button>';

    modal.dataset.mode = 'edit';
    modal.dataset.type = type;
    modal.dataset.index = String(index);
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';

    setTimeout(function () {
      var first = $('#modalBody input');
      if (first) first.focus();
    }, 60);
  }

  function openRaw(title, body, foot) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = body;
    $('#modalFoot').innerHTML = foot || '<button class="adm-btn" type="button" data-close>关闭</button>';
    modal.dataset.mode = 'raw';
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.dataset.mode = '';
    document.body.style.overflow = '';
  }

  function readForm(form, schema) {
    var obj = {};
    schema.fields.forEach(function (f) {
      if (f.type === 'checkbox') {
        obj[f.name] = !!(form.elements[f.name] && form.elements[f.name].checked);
        return;
      }
      if (f.type === 'checks') {
        obj[f.name] = Array.prototype.slice.call(form.querySelectorAll('input[name="' + f.name + '"]:checked')).map(function (n) { return n.value; });
        return;
      }
      var el = form.elements[f.name];
      if (!el) return;
      var raw = String(el.value == null ? '' : el.value);

      if (f.type === 'number') obj[f.name] = Number(raw) || 0;
      else if (f.type === 'lines') obj[f.name] = raw.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
      else if (f.type === 'kv') {
        obj[f.name] = raw.split('\n').map(function (line) {
          line = line.trim();
          if (!line) return null;
          var i = line.indexOf('=');
          if (i < 0) return null;
          var k = line.slice(0, i).trim();
          var val = line.slice(i + 1).trim();
          if (!k) return null;
          return f.num ? { name: k, delta: Number(val) || 0 } : { k: k, v: val };
        }).filter(Boolean);
      } else obj[f.name] = raw.trim();
    });
    return obj;
  }

  function saveEditor(e) {
    if (e) e.preventDefault();
    if (modal.dataset.mode !== 'edit') return;

    var type = modal.dataset.type;
    var index = Number(modal.dataset.index);
    var schema = SCHEMA[type];
    var vals = readForm($('#modalForm'), schema);

    var missing = schema.fields.filter(function (f) {
      return f.req && !String(vals[f.name] || '').trim();
    });
    if (missing.length) {
      HY.toast('请先填写：' + missing.map(function (f) { return f.label; }).join('、'));
      return;
    }

    var item = index < 0 ? schema.blank() : state.data[type][index];
    Object.keys(vals).forEach(function (k) { item[k] = vals[k]; });

    if (type === 'products') {
      item.gallery = [item.cover].concat((item.gallery || []).filter(function (g) { return g && g !== item.cover; }));
      if (!item.createdAt) item.createdAt = today();
    }

    if (index < 0) state.data[type].push(item);
    else state.data[type][index] = item;

    persist(type);
    closeModal();
    if (state.view !== type) go(type);
    else render();
    HY.toast(schema.label + (index < 0 ? '已新增' : '已保存') + '，前台已同步');
  }

  function persist(type) {
    if (type === 'categories') {
      HY.write(OV + 'categories', { list: state.data.categories, scenes: state.data.scenes });
    } else {
      HY.write(OV + type, state.data[type]);
    }
  }

  function delItem(type, index) {
    var item = state.data[type][index];
    if (!item) return;
    var label = item.name || item.title || item.id;
    if (!confirm('确定删除「' + label + '」吗？\n删除后前台立即不再显示，可用“恢复默认数据”找回原始 JSON。')) return;
    state.data[type].splice(index, 1);
    persist(type);
    render();
    HY.toast('已删除并同步前台');
  }

  /* =========================================================
     12. 询价单与留言操作
     ========================================================= */
  function delOrder(no) {
    if (!confirm('确定删除询价单 ' + no + ' 吗？删除后不可恢复。')) return;
    var list = getOrders().filter(function (o) { return o.no !== no; });
    HY.write(HY.keys.orders, list);
    render();
    HY.toast('询价单已删除');
  }

  function delMessage(id) {
    if (!confirm('确定删除这条留言吗？')) return;
    var list = getMessages().filter(function (m) { return m.id !== id; });
    HY.write(HY.keys.messages, list);
    render();
    HY.toast('留言已删除');
  }

  /* =========================================================
     13. 发布 / 导出 / 导入
     ========================================================= */
  function publishAll() {
    ['products', 'categories', 'banners', 'cases', 'news'].forEach(persist);
    updateBadges();
    HY.toast('已重新发布，前台刷新即可看到最新内容');
    render();
  }

  function download(name, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function exportOne(type) {
    var meta = { updated: today(), version: '1.0' };
    var payload;
    if (type === 'categories') payload = { meta: meta, list: state.data.categories, scenes: state.data.scenes };
    else if (type === 'banners') payload = { meta: Object.assign(meta, { interval: 6000 }), list: state.data.banners };
    else if (type === 'products') payload = { meta: Object.assign(meta, { count: state.data.products.length }), list: state.data.products };
    else payload = { meta: meta, list: state.data[type] };

    download(type + '.json', JSON.stringify(payload, null, 2));
    HY.toast('已导出 ' + type + '.json');
  }

  function exportAll() {
    var types = ['products', 'categories', 'banners', 'cases', 'news'];
    types.forEach(function (t, i) {
      setTimeout(function () { exportOne(t); }, i * 350);
    });

    var bundle = {
      meta: { updated: today(), version: '1.0', source: '鸿远集团内容后台' },
      products: state.data.products,
      categories: { list: state.data.categories, scenes: state.data.scenes },
      banners: state.data.banners,
      cases: state.data.cases,
      news: state.data.news
    };
    setTimeout(function () {
      download('hongyuan-data-bundle.json', JSON.stringify(bundle, null, 2));
    }, types.length * 350);

    HY.toast('正在导出 5 个数据文件 + 1 个合并包，浏览器若询问请允许下载');
  }

  function exportOrders() {
    var orders = getOrders();
    if (!orders.length) { HY.toast('还没有询价单可以导出'); return; }

    var rows = [['询价单号', '提交时间', '状态', '单位', '联系人', '电话', '邮箱', '项目地', '期望交付', '报价方式', '参考合计', '明细']];
    orders.forEach(function (o) {
      var c = o.contact || {};
      var items = (o.items || []).map(function (it) { return it.name + '×' + it.qty; }).join(' | ');
      rows.push([
        o.no, String(o.createdAt || '').slice(0, 19).replace('T', ' '), o.status || '待报价',
        c.company || '', c.name || '', c.phone || '', c.email || '', c.location || '',
        c.deadline || '', c.quoteType || '', o.total || 0, items
      ]);
    });

    var csv = rows.map(function (r) {
      return r.map(function (cell) {
        return '"' + String(cell == null ? '' : cell).replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');

    download('询价单-' + today() + '.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
    HY.toast('已导出 ' + orders.length + ' 条询价单');
  }

  function pickImport() {
    var input = $('#importFile');
    if (!input) return;
    input.value = '';
    input.onchange = function () {
      var file = input.files && input.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var json = JSON.parse(reader.result);
          applyImport(json);
        } catch (err) {
          HY.toast('文件解析失败，请确认是有效的 JSON');
        }
      };
      reader.readAsText(file, 'utf-8');
    };
    input.click();
  }

  function applyImport(json) {
    var count = 0;
    if (Array.isArray(json.products)) { state.data.products = json.products; persist('products'); count++; }
    if (Array.isArray(json.cases)) { state.data.cases = json.cases; persist('cases'); count++; }
    if (Array.isArray(json.news)) { state.data.news = json.news; persist('news'); count++; }
    if (Array.isArray(json.banners)) { state.data.banners = json.banners; persist('banners'); count++; }
    if (json.categories && Array.isArray(json.categories.list)) {
      state.data.categories = json.categories.list;
      if (Array.isArray(json.categories.scenes)) state.data.scenes = json.categories.scenes;
      persist('categories'); count++;
    }

    /* 兼容单个数据文件：{ meta, list } —— 按字段特征判断属于哪一类 */
    if (!count && Array.isArray(json.list) && json.list.length) {
      var f = json.list[0] || {};
      if (f.capacity !== undefined) { state.data.cases = json.list; persist('cases'); count++; }
      else if (f.category !== undefined && f.date !== undefined) { state.data.news = json.list; persist('news'); count++; }
      else if (f.price !== undefined && f.categoryId !== undefined) { state.data.products = json.list; persist('products'); count++; }
      else if (f.image !== undefined) { state.data.banners = json.list; persist('banners'); count++; }
      else if (f.en !== undefined) { state.data.categories = json.list; persist('categories'); count++; }
    }

    if (!count) { HY.toast('数据包里没有可识别的数据集'); return; }
    render();
    HY.toast('已导入 ' + count + ' 类数据，前台刷新即可看到');
  }

  function resetOverrides() {
    if (!confirm('确定恢复默认数据吗？\n将清除产品、分类、轮播、案例、新闻的本机改动，询价单与留言不受影响。')) return;
    ['products', 'categories', 'banners', 'cases', 'news'].forEach(function (t) {
      try { localStorage.removeItem(OV + t); } catch (e) {}
    });
    location.reload();
  }

  function clearBiz() {
    if (!confirm('确定清空询价单、留言与询价清单吗？\n该操作只影响本机演示数据，不可恢复。')) return;
    try {
      localStorage.removeItem(HY.keys.orders);
      localStorage.removeItem(HY.keys.messages);
      localStorage.removeItem(HY.keys.quote);
      localStorage.removeItem(MSGREAD_KEY);
    } catch (e) {}
    location.reload();
  }

  /* ---------------- 初始化 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    bindLogin();
    bindShell();
    if (HY.read(SESSION_KEY, null)) start();
  });
})();
