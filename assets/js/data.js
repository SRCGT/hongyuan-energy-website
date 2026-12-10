/* ============================================================
   鸿远集团 · 企业官网
   assets/js/data.js — 数据层（fetch 本地 JSON + 热度算法 + 渲染片段）
   说明：纯静态站点没有真实后端，data/*.json 就是“接口返回体”
   ============================================================ */

(function () {
  'use strict';

  var HY = window.HY;
  var cache = {};

  /* 热度权重：热度 = 浏览量×1 + 销量×3 + 收藏×2（权重可调，写入实验报告） */
  var HEAT = { views: 1, sales: 3, favorites: 2 };

  function heat(item) {
    return Number(item.views || 0) * HEAT.views
         + Number(item.sales || 0) * HEAT.sales
         + Number(item.favorites || 0) * HEAT.favorites;
  }

  function loadJSON(name) {
    if (cache[name]) return cache[name];
    cache[name] = fetch(HY.BASE + 'data/' + name + '.json', { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        // 统一成 { list: [...] } 结构，兼容数组型数据文件
        return Array.isArray(json) ? { list: json } : json;
      })
      .catch(function (err) {
        console.error('[data] 加载失败：' + name, err);
        return { list: [], error: true };
      });
    return cache[name];
  }

  /* 已知的产品配图修正：兼容旧版 localStorage 覆盖层，避免刷新后仍显示旧图 */
  var PRODUCT_MEDIA_FIX = {
    'HY-E372': {
      cover: 'assets/img/product-storage-372.jpg',
      gallery: ['assets/img/product-storage-372.jpg', 'assets/img/product-storage.jpg', 'assets/img/product-storage-line.jpg']
    },
    'HY-P100': {
      cover: 'assets/img/product-pcs-100.jpg',
      gallery: ['assets/img/product-pcs-100.jpg']
    }
  };

  function applyProductMediaFix(list) {
    var changed = false;
    var fixed = (list || []).map(function (item) {
      var preset = PRODUCT_MEDIA_FIX[item.id];
      if (!preset) return item;
      var oldCover = item.cover || '';
      var isOldStorageLine = oldCover === 'assets/img/product-storage-line.jpg';
      if (!isOldStorageLine) return item;
      changed = true;
      var next = {};
      Object.keys(item).forEach(function (key) { next[key] = item[key]; });
      next.cover = preset.cover;
      next.gallery = preset.gallery.slice();
      return next;
    });
    return { list: fixed, changed: changed };
  }

  function getProducts() {
    var override = HY.read('hy:override:products', null);
    if (Array.isArray(override)) {
      var fixedOverride = applyProductMediaFix(override);
      if (fixedOverride.changed && HY.write) HY.write('hy:override:products', fixedOverride.list);
      return Promise.resolve(fixedOverride.list);
    }
    return loadJSON('products').then(function (json) {
      return applyProductMediaFix(json.list || []).list;
    });
  }
  function getCategories() {
    var override = HY.read('hy:override:categories', null);
    if (override && Array.isArray(override.list)) return Promise.resolve(override);
    return loadJSON('categories').then(function (json) { return json; });
  }
  function getBanners() {
    var override = HY.read('hy:override:banners', null);
    if (Array.isArray(override)) return Promise.resolve({ list: override });
    return loadJSON('banners').then(function (json) { return json; });
  }
  function getCases() {
    var override = HY.read('hy:override:cases', null);
    if (Array.isArray(override)) return Promise.resolve(override);
    return loadJSON('cases').then(function (json) { return json.list || []; });
  }
  function getNews() {
    var override = HY.read('hy:override:news', null);
    if (Array.isArray(override)) return Promise.resolve(override);
    return loadJSON('news').then(function (json) { return json.list || []; });
  }

  /* ---------- 筛选与排序 ---------- */
  function filterProducts(list, opt) {
    var o = opt || {};
    var result = list.slice();

    if (o.categoryId) {
      result = result.filter(function (p) { return p.categoryId === o.categoryId; });
    }
    if (o.scenes && o.scenes.length) {
      result = result.filter(function (p) {
        return (p.scenes || []).some(function (s) { return o.scenes.indexOf(s) > -1; });
      });
    }
    if (o.keyword) {
      var kw = String(o.keyword).toLowerCase();
      result = result.filter(function (p) {
        return (p.name + p.model + p.subtitle + (p.tags || []).join('')).toLowerCase().indexOf(kw) > -1;
      });
    }
    return sortProducts(result, o.sort);
  }

  function sortProducts(list, sort) {
    var result = list.slice();
    switch (sort) {
      case 'heat':
        result.sort(function (a, b) { return heat(b) - heat(a); });
        break;
      case 'new':
        result.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
        break;
      case 'price-asc':
        result.sort(function (a, b) { return a.price - b.price; });
        break;
      case 'price-desc':
        result.sort(function (a, b) { return b.price - a.price; });
        break;
      case 'sales':
        result.sort(function (a, b) { return (b.sales || 0) - (a.sales || 0); });
        break;
      default:
        result.sort(function (a, b) { return heat(b) - heat(a); });
    }
    return result;
  }

  /* 详情页链接：内页与首页各自解析相对路径 */
  function productHref(id) {
    var prefix = HY.BASE === '../' ? '' : 'pages/';
    return prefix + 'product-detail.html?id=' + encodeURIComponent(id);
  }

  /* ---------- 产品卡片（列表页 / 首页共用） ---------- */
  function productCard(p, opt) {
    var o = opt || {};
    var kw = o.keyword || '';
    var href = productHref(p.id);
    var tags = (p.tags || []).slice(0, 3).map(function (t) { return '<li>' + HY.escapeHtml(t) + '</li>'; }).join('');
    return '' +
      '<article class="p-item" data-id="' + p.id + '">' +
        '<a class="p-item__media" href="' + href + '" aria-label="' + HY.escapeHtml(p.name) + '">' +
          '<img src="' + HY.imgUrl(p.cover) + '" alt="' + HY.escapeHtml(p.name) + '" loading="lazy">' +
          (p.isNew ? '<span class="p-item__badge">新品</span>' : '') +
        '</a>' +
        '<div class="p-item__body">' +
          '<p class="p-item__model">' + HY.escapeHtml(p.model) + '</p>' +
          '<h3 class="p-item__name"><a href="' + href + '">' + HY.highlight(p.name, kw) + '</a></h3>' +
          '<p class="p-item__sub">' + HY.highlight(p.subtitle, kw) + '</p>' +
          (tags ? '<ul class="tags">' + tags + '</ul>' : '') +
          '<div class="p-item__foot">' +
            '<span class="p-item__price">' + HY.priceText(p.price) + ' <em>/ ' + HY.escapeHtml(p.unit) + '</em></span>' +
            '<button class="btn btn--sm" type="button" data-add="' + p.id + '">加入询价</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  /* 列表页“加入询价”按钮统一委托 */
  function delegateAddToQuote(container, products) {
    container.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-add]');
      if (!btn) return;
      e.preventDefault();
      var id = btn.getAttribute('data-add');
      var product = products.filter(function (p) { return p.id === id; })[0];
      if (!product) return;
      var res = HY.addQuote(product, '标准型', 0, 1);
      if (res.ok) {
        btn.classList.add('is-added');
        btn.textContent = '已加入';
        HY.toast('已加入询价清单（' + res.count + '）');
        setTimeout(function () {
          btn.classList.remove('is-added');
          btn.textContent = '加入询价';
        }, 1200);
      }
    });
  }

  /* 场景名映射 */
  var sceneMap = {};
  function bindScenes(categories) {
    (categories.scenes || []).forEach(function (s) { sceneMap[s.id] = s.name; });
  }
  function sceneName(id) { return sceneMap[id] || id; }

  /* 面包屑 / 结构化数据的小工具 */
  function setMeta(title) { document.title = title + ' · 鸿远能源装备集团'; }

  window.HYData = {
    loadJSON: loadJSON,
    getProducts: getProducts,
    getCategories: getCategories,
    getBanners: getBanners,
    getCases: getCases,
    getNews: getNews,
    filterProducts: filterProducts,
    sortProducts: sortProducts,
    heat: heat,
    HEAT: HEAT,
    productCard: productCard,
    productHref: productHref,
    delegateAddToQuote: delegateAddToQuote,
    bindScenes: bindScenes,
    sceneName: sceneName,
    setMeta: setMeta
  };
})();
