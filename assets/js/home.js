/* =============================================================
   home.js — 首页数据化：横幅轮播 + 热度榜
   依赖：common.js（window.HY）、data.js（window.HYData）
   ============================================================= */
(function () {
  'use strict';

  var HY = window.HY;
  var D = window.HYData;
  if (!HY || !D) return;

  /* ---------------- 1. 首屏横幅轮播 ---------------- */
  var media = document.getElementById('heroMedia');
  var dotsBox = document.getElementById('heroDots');
  var eyebrow = document.getElementById('heroEyebrow');
  var title = document.getElementById('heroTitle');
  var desc = document.getElementById('heroDesc');
  var actions = document.getElementById('heroActions');
  var prevBtn = document.getElementById('heroPrev');
  var nextBtn = document.getElementById('heroNext');

  var slides = [];
  var current = 0;
  var timer = null;
  var INTERVAL = 6000;

  function buildSlides(list) {
    if (!list.length) return;

    var first = media.querySelector('.hero__img');
    slides.push(first);
    list.forEach(function (b, i) {
      if (i > 0) {
        var img = document.createElement('img');
        img.className = 'hero__img';
        img.loading = 'lazy';
        media.appendChild(img);
        slides.push(img);
      }
      var node = slides[i];
      node.src = HY.imgUrl(b.image);
      node.alt = b.title;
      if (i === 0) node.classList.add('is-active');
    });

    list.forEach(function (b, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-label', '切换到第 ' + (i + 1) + ' 张横幅：' + b.title);
      dot.addEventListener('click', function () { go(i, true); });
      dotsBox.appendChild(dot);
    });

    go(0);
    autoplay();
  }

  function go(index, byUser) {
    var list = window.__heroList || [];
    if (!list.length) return;
    current = (index + list.length) % list.length;
    var b = list[current];

    slides.forEach(function (s, i) { s.classList.toggle('is-active', i === current); });
    Array.prototype.forEach.call(dotsBox.children, function (d, i) {
      d.classList.toggle('is-active', i === current);
      d.setAttribute('aria-selected', i === current ? 'true' : 'false');
    });

    if (title) title.textContent = b.title;
    if (desc) desc.textContent = b.subtitle || '';

    if (actions) {
      var main = actions.querySelector('.btn--light') || actions.querySelector('.btn');
      if (main) {
        main.textContent = b.cta || '了解详情';
        main.href = HY.link(b.link || 'pages/products.html');
      }
    }

    if (byUser) restart();
  }

  function autoplay() {
    stop();
    timer = setInterval(function () { go(current + 1); }, INTERVAL);
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function restart() { autoplay(); }

  if (prevBtn) prevBtn.addEventListener('click', function () { go(current - 1, true); });
  if (nextBtn) nextBtn.addEventListener('click', function () { go(current + 1, true); });
  if (media) {
    media.addEventListener('mouseenter', stop);
    media.addEventListener('mouseleave', autoplay);
  }

  D.loadJSON('banners').then(function (json) {
    var list = (json.list || []).slice().sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });
    window.__heroList = list;
    if (json.meta && json.meta.interval) INTERVAL = Number(json.meta.interval) || INTERVAL;
    buildSlides(list);
  }).catch(function () {
    /* 数据加载失败时保留静态首屏 */
  });

  /* ---------------- 2. 热度榜 ---------------- */
  var hotList = document.getElementById('hotList');
  var hotMeta = document.getElementById('hotMeta');

  if (hotList) {
    D.getProducts().then(function (products) {
      var sorted = products.map(function (p) {
        p.__heat = D.heat(p);
        return p;
      }).sort(function (a, b) { return b.__heat - a.__heat; }).slice(0, 3);

      if (!sorted.length) return;

      hotList.innerHTML = sorted.map(function (p, i) {
        var html = D.productCard(p);
        return html.replace('<article class="p-item"', '<article class="p-item" data-rank="' + (i + 1) + '"')
          .replace(/(<a class="p-item__media"[^>]*>)/, '$1<span class="hot-rank' + (i === 0 ? ' hot-rank--top' : '') + '">TOP ' + (i + 1) + '</span>');
      }).join('');

      D.delegateAddToQuote(hotList, products);

      if (hotMeta) {
        hotMeta.textContent = '热度 = 浏览 × ' + D.HEAT.views + ' + 成交 × ' + D.HEAT.sales + ' + 收藏 × ' + D.HEAT.favorites +
          '　|　榜首：' + sorted[0].name + '（' + sorted[0].__heat + ' 分）';
      }
    });
  }

  /* ---------------- 3. 首页案例（后台可维护） ---------------- */
  var homeCases = document.getElementById('homeCases');
  if (homeCases) {
    Promise.all([D.getCases(), D.getCategories()]).then(function (res) {
      var cases = res[0] || [];
      var cats = res[1] || {};
      var catMap = {};
      (cats.list || []).forEach(function (c) { catMap[c.id] = c.name; });

      var list = cases.slice(0, 3);
      if (!list.length) return;

      homeCases.innerHTML = list.map(function (c, i) {
        return '<article class="case reveal is-in" style="--d:' + (i * 0.08).toFixed(2) + 's">' +
          '<a class="case__link" href="pages/case-detail.html?id=' + encodeURIComponent(c.id) + '">' +
            '<img src="' + HY.imgUrl(c.cover) + '" alt="' + HY.escapeHtml(c.title) + '" loading="lazy">' +
            '<div class="case__shade" aria-hidden="true"></div>' +
            '<div class="case__info">' +
              '<span class="case__tag">' + HY.escapeHtml(catMap[c.categoryId] || '项目案例') + '</span>' +
              '<h3>' + HY.escapeHtml(c.title) + '</h3>' +
              '<p>' + HY.escapeHtml(c.region) + '　|　' + HY.escapeHtml(c.capacity) + '</p>' +
            '</div>' +
          '</a></article>';
      }).join('');
    });
  }

  /* ---------------- 4. 首页新闻（后台可维护） ---------------- */
  var homeNews = document.getElementById('homeNews');
  if (homeNews) {
    D.getNews().then(function (list) {
      var arr = (list || []).slice().sort(function (a, b) {
        if (!!b.isTop !== !!a.isTop) return b.isTop ? 1 : -1;
        return new Date(b.date) - new Date(a.date);
      }).slice(0, 3);

      if (!arr.length) return;

      homeNews.innerHTML = arr.map(function (n, i) {
        return '<li class="news-item reveal is-in" style="--d:' + (i * 0.06).toFixed(2) + 's">' +
          '<a href="pages/news-detail.html?id=' + encodeURIComponent(n.id) + '">' +
            '<time datetime="' + HY.escapeHtml(n.date) + '">' + HY.dateText(n.date) + '</time>' +
            '<span class="news-item__cat">' + HY.escapeHtml(n.category) + '</span>' +
            '<h3>' + HY.escapeHtml(n.title) + '</h3>' +
            '<span class="news-item__arrow" aria-hidden="true">→</span>' +
          '</a></li>';
      }).join('');
    });
  }
})();
