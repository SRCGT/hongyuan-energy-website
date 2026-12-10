/* ============================================================
   鸿远集团 · 企业官网
   assets/js/main.js — 界面增强（导航固化、数字增长、滚动入场、宣传片灯箱）
   说明：Toast / 抽屉 / 深色模式 / 清单计数由 common.js 统一处理，
        本文件只做“展示层增强”，避免与公共层重复绑定。
   ============================================================ */

(function () {
  'use strict';

  var header = document.getElementById('siteHeader');

  /* ---------- 1. Header 滚动固化 ---------- */
  var SCROLL_OFFSET = 24;
  function syncHeader() {
    if (!header) return;
    header.classList.toggle('is-solid', window.scrollY > SCROLL_OFFSET);
  }
  syncHeader();
  window.addEventListener('scroll', syncHeader, { passive: true });

  /* ---------- 2. 数字增长 ---------- */
  var counters = document.querySelectorAll('[data-count]');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function runCounter(node) {
    var target = Number(node.getAttribute('data-count'));
    if (!target) return;
    if (reduceMotion) { node.textContent = String(target); return; }
    var start = performance.now();
    var duration = 1400;
    function frame(now) {
      var p = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 3. 滚动入场 + 数字触发 ---------- */
  var reveals = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    reveals.forEach(function (el) { revealObserver.observe(el); });

    var countObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          runCounter(entry.target);
          countObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });

    counters.forEach(function (el) { countObserver.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
    counters.forEach(function (el) { el.textContent = el.getAttribute('data-count'); });
  }

  /* ---------- 4. 宣传片灯箱 / 搜索 ---------- */
  var videoPlay = document.getElementById('videoPlay');
  var filmModal = document.getElementById('filmModal');
  var filmVideo = document.getElementById('brandFilm');
  var filmStatus = document.getElementById('filmStatus');
  var filmDuration = document.getElementById('filmDuration');
  var videoCardTime = document.getElementById('videoCardTime');
  var lastFilmFocus = null;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatFilmTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '00:00';
    var total = Math.floor(seconds);
    return pad2(Math.floor(total / 60)) + ':' + pad2(total % 60);
  }

  function openFilm() {
    if (!filmModal || !filmVideo) return;
    lastFilmFocus = document.activeElement;
    if (!lastFilmFocus || lastFilmFocus === document.body) lastFilmFocus = videoPlay;
    filmModal.hidden = false;
    filmModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    videoPlay.setAttribute('aria-expanded', 'true');

    var closeBtn = filmModal.querySelector('.film-modal__close');
    if (closeBtn) closeBtn.focus({ preventScroll: true });

    requestAnimationFrame(function () {
      var played = filmVideo.play();
      if (played && typeof played.catch === 'function') {
        played.catch(function () {
          /* 浏览器阻止自动播放时保留原生控制条，用户可手动播放 */
        });
      }
    });
  }

  function closeFilm() {
    if (!filmModal || !filmVideo) return;
    filmVideo.pause();
    filmVideo.currentTime = 0;
    filmModal.hidden = true;
    filmModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    if (videoPlay) videoPlay.setAttribute('aria-expanded', 'false');
    if (lastFilmFocus && typeof lastFilmFocus.focus === 'function') {
      lastFilmFocus.focus({ preventScroll: true });
    }
  }

  if (videoPlay && filmModal && filmVideo) {
    videoPlay.setAttribute('aria-expanded', 'false');
    videoPlay.addEventListener('click', openFilm);

    filmModal.addEventListener('click', function (event) {
      if (event.target.closest('[data-film-close]')) closeFilm();
    });

    filmVideo.addEventListener('loadedmetadata', function () {
      if (isFinite(filmVideo.duration) && filmVideo.duration > 0) {
        var durationText = formatFilmTime(filmVideo.duration);
        if (filmDuration) filmDuration.textContent = durationText;
        if (videoCardTime) videoCardTime.textContent = durationText;
      }
      if (filmStatus) filmStatus.hidden = true;
    });

    filmVideo.addEventListener('error', function () {
      if (filmStatus) filmStatus.hidden = false;
    });

    document.addEventListener('keydown', function (event) {
      if (filmModal.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeFilm();
        return;
      }
      if (event.key !== 'Tab') return;

      var focusable = filmModal.querySelectorAll('video[controls], button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  var searchBtn = document.getElementById('searchBtn');
  if (searchBtn) {
    searchBtn.addEventListener('click', function () {
      var toast = (window.HY && window.HY.toast) ? window.HY.toast : function () {};
      toast('站内搜索请在产品列表页使用关键词检索');
    });
  }

  /* ---------- 5. 合并到公共接口（不覆盖 common.js 的方法） ---------- */
  window.HY = window.HY || {};
  window.HY.runCounter = runCounter;
})();
