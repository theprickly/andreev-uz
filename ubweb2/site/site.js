/* Uzum Bank — интерактив страниц: меню, переворот карты, вкладки. FAQ работает на <details> без скриптов. */
(function () {
  document.documentElement.classList.add('u-js');
  function selectTab(tab, focus) {
    var list = tab.closest('[role=tablist]');
    if (!list) return;
    var tabs = list.querySelectorAll('[role=tab]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i] === tab;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].tabIndex = on ? 0 : -1;
      var p = document.getElementById(tabs[i].getAttribute('aria-controls'));
      if (p) { if (on) { p.hidden = false; p.tabIndex = 0; } else { p.setAttribute('hidden', 'until-found'); p.removeAttribute('tabindex'); } }
    }
    if (focus) tab.focus();
    /* на телефоне вкладки листаются строкой: выбранную показываем целиком */
    if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: list.scrollLeft + tab.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }
  // Поиск по странице (Ctrl+F) раскрывает вкладку с найденным текстом
  document.addEventListener('beforematch', function (e) {
    var p = e.target.closest && e.target.closest('[role=tabpanel]');
    var t = p && document.querySelector('[role=tab][aria-controls="' + p.id + '"]');
    if (t) selectTab(t, false);
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target;
    var burger = t.closest && t.closest('.u-burger');
    if (burger) {
      var menu = document.getElementById(burger.getAttribute('aria-controls'));
      var open = burger.getAttribute('aria-expanded') !== 'true';
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      var L = { ru: ['Закрыть меню', 'Открыть меню'], uz: ['Menyuni yopish', 'Menyuni ochish'], en: ['Close menu', 'Open menu'] }[document.documentElement.lang] || ['Закрыть меню', 'Открыть меню'];
      burger.setAttribute('aria-label', open ? L[0] : L[1]);
      if (menu) menu.classList.toggle('is-open', open);
      return;
    }
    var flip = t.closest && t.closest('.u-flip');
    if (flip) {
      var on = !flip.classList.contains('is-flipped');
      flip.classList.toggle('is-flipped', on);
      flip.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    var tab = t.closest && t.closest('[role=tab]');
    if (tab) { selectTab(tab, false); return; }
    var a = t.closest && t.closest('a[href^="#"]');
    if (a && a.getAttribute('href').length > 1) {
      var target = document.getElementById(a.getAttribute('href').slice(1));
      if (target && target.getAttribute('role') === 'tabpanel') {
        var owner = document.querySelector('[aria-controls="' + target.id + '"]');
        if (owner) selectTab(owner, false);
      }
    }
  });
  document.addEventListener('keydown', function (e) {
    var tab = e.target.closest && e.target.closest('[role=tab]');
    if (!tab) return;
    var tabs = Array.prototype.slice.call(tab.closest('[role=tablist]').querySelectorAll('[role=tab]'));
    var i = tabs.indexOf(tab), n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    if (n >= 0) { e.preventDefault(); selectTab(tabs[n], true); }
  });
  function openFromHash() {
    var id = location.hash.slice(1);
    if (!id) return;
    var p = document.getElementById(id);
    if (p && p.getAttribute('role') === 'tabpanel') {
      var owner = document.querySelector('[aria-controls="' + id + '"]');
      if (owner) selectTab(owner, false);
    }
  }
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.getAttribute && f.getAttribute('data-unconfigured') === 'true') {
      e.preventDefault();
      var msg = f.querySelector('.u-form-msg');
      if (!msg) { msg = document.createElement('p'); msg.className = 'u-form-msg'; msg.setAttribute('role', 'status'); f.appendChild(msg); }
      msg.textContent = 'Форма пока не подключена к обработчику.';
    }
  });
  /* переключатель языка в оригинальной шапке: ссылки берутся из <link rel="alternate" hreflang> */
  var alts = Array.prototype.slice.call(document.querySelectorAll('link[rel=alternate][hreflang]')).filter(function (l) { return l.hreflang !== 'x-default'; });
  var NAMES = { ru: 'Русский', uz: "O'zbekcha", en: 'English' };
  if (alts.length > 1) {
    var cur = document.documentElement.lang;
    Array.prototype.forEach.call(document.querySelectorAll('header .value'), function (v) {
      var btn = v.closest('button'); if (!btn) return;
      btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var old = document.querySelector('.u-langmenu'); if (old) { old.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
        var m = document.createElement('div'); m.className = 'u-langmenu'; m.setAttribute('role', 'menu');
        alts.forEach(function (l) { var a = document.createElement('a'); a.href = l.getAttribute('href'); a.setAttribute('role', 'menuitem'); a.lang = l.hreflang; a.textContent = NAMES[l.hreflang] || l.hreflang; if (l.hreflang === cur) a.setAttribute('aria-current', 'true'); m.appendChild(a); });
        var r = btn.getBoundingClientRect();
        m.style.top = (r.bottom + window.scrollY + 6) + 'px'; m.style.left = Math.max(8, Math.min(r.left + window.scrollX, document.documentElement.clientWidth - 196)) + 'px';
        document.body.appendChild(m); btn.setAttribute('aria-expanded', 'true'); m.querySelector('a').focus();
      });
    });
    document.addEventListener('click', function (e) { var m = document.querySelector('.u-langmenu'); if (m && !m.contains(e.target)) m.remove(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var m = document.querySelector('.u-langmenu'); if (m) m.remove(); } });
  }
  window.addEventListener('hashchange', openFromHash);
  openFromHash();

  /* Акция: обратный отсчёт и автоматическое завершение */
  function tickPromos() {
    var now = Date.now();
    Array.prototype.forEach.call(document.querySelectorAll('[data-deadline]'), function (el) {
      var left = Date.parse(el.getAttribute('data-deadline')) - now;
      if (left <= 0) { el.classList.add('is-ended'); return; }
      var m = Math.floor(left / 60000), set = function (s, v) { var n = el.querySelector(s); if (n) n.textContent = v; };
      set('[data-cd-d]', Math.floor(m / 1440)); set('[data-cd-h]', Math.floor(m % 1440 / 60)); set('[data-cd-m]', m % 60);
    });
  }
  if (document.querySelector('[data-deadline]')) { tickPromos(); setInterval(tickPromos, 30000); }

  /* Калькулятор: формулы те же, что в конструкторе */
  function fmt(n, cur) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + cur; }
  function calc(box) {
    var c; try { c = JSON.parse(box.getAttribute('data-calc')); } catch (e) { return; }
    var ai = box.querySelector('[data-in=a]'), ti = box.querySelector('[data-in=t]');
    var a = +ai.value, t = ti ? +ti.value : 1, r = c.r / 100, res;
    if (c.k === 'loan') { var i = r / 12, pay = i ? a * i / (1 - Math.pow(1 + i, -t)) : a / t; res = [pay, pay * t - a]; }
    else if (c.k === 'cashback') { var cb = a * r; if (c.c > 0) cb = Math.min(cb, c.c); res = [cb, cb * 12]; }
    else { var inc = c.p ? a * (Math.pow(1 + r / 12, t) - 1) : a * r * t / 12; res = [inc, a + inc]; }
    var o = box.querySelector('[data-out=a]'); if (o) o.textContent = fmt(a, c.cur);
    o = box.querySelector('[data-out=t]'); if (o) o.textContent = t + ' ' + c.mo;
    for (var k = 0; k < 2; k++) { o = box.querySelector('[data-res="' + k + '"]'); if (o) o.textContent = fmt(res[k], c.cur); }
  }
  document.addEventListener('input', function (e) { var box = e.target.closest && e.target.closest('[data-calc]'); if (box && e.target.hasAttribute('data-in')) calc(box); });

  /* Счётчик карт: число «набегает» при появлении блока на экране. Без JS и при reduce-motion сразу видно итоговое число */
  (function () {
    var boxes = document.querySelectorAll('.u-count');
    if (!boxes.length) return;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function run(box) {
      box.classList.add('is-in');
      var el = box.querySelector('[data-count]'); if (!el || still || el._done) return; el._done = true;
      var to = +el.getAttribute('data-count'), t0 = performance.now(), dur = 1800;
      (function step(t) {
        var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = String(Math.round(to * e)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(boxes, run); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } }); }, { threshold: 0.35 });
    Array.prototype.forEach.call(boxes, function (b) { io.observe(b); });
  })();

  /* Кэшбэк у партнёров: фильтр по категориям */
  document.addEventListener('click', function (e) {
    var chip = e.target.closest && e.target.closest('.u-pchip'); if (!chip) return;
    var bar = chip.closest('[data-pfilter]'), list = document.getElementById(bar.getAttribute('data-pfilter')), cat = chip.getAttribute('data-pcat');
    Array.prototype.forEach.call(bar.querySelectorAll('.u-pchip'), function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
    if (list) Array.prototype.forEach.call(list.children, function (li) { li.hidden = !!cat && li.getAttribute('data-pcat') !== cat; });
  });

  /* Новая шапка: сжимается при прокрутке; ссылки языков в мобильном меню */
  (function () {
    var hd = document.querySelectorAll('.u-hd--sticky');
    if (hd.length) { var on = function () { var s = window.scrollY > 8; Array.prototype.forEach.call(hd, function (h) { h.classList.toggle('is-scrolled', s); }); }; window.addEventListener('scroll', on, { passive: true }); on(); }
    var alts2 = Array.prototype.slice.call(document.querySelectorAll('link[rel=alternate][hreflang]')).filter(function (l) { return l.hreflang !== 'x-default'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-langlinks]'), function (box) {
      if (alts2.length < 2) return;
      alts2.forEach(function (l) { var a = document.createElement('a'); a.href = l.getAttribute('href'); a.lang = l.hreflang; a.textContent = { ru: 'Русский', uz: "O'zbekcha", en: 'English' }[l.hreflang] || l.hreflang; if (l.hreflang === document.documentElement.lang) a.setAttribute('aria-current', 'true'); box.appendChild(a); });
    });
    /* выпадающие разделы меню */
    function closeDD(except) { Array.prototype.forEach.call(document.querySelectorAll('.u-hd__top[aria-expanded=true]'), function (b) { if (b !== except) { b.setAttribute('aria-expanded', 'false'); var dd = document.getElementById(b.getAttribute('aria-controls')); if (dd) dd.hidden = true; } }); }
    function setDD(b, open) { closeDD(open ? b : null); b.setAttribute('aria-expanded', open ? 'true' : 'false'); var dd = document.getElementById(b.getAttribute('aria-controls')); if (dd) dd.hidden = !open; }
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button.u-hd__top');
      if (b) { setDD(b, b.getAttribute('aria-expanded') !== 'true'); return; }
      if (!(e.target.closest && e.target.closest('.u-hd__dd'))) closeDD(null);
    });
    var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (fine) Array.prototype.forEach.call(document.querySelectorAll('.u-hd__item'), function (li) {
      var b = li.querySelector('button.u-hd__top'), t; if (!b) return;
      li.addEventListener('mouseenter', function () { clearTimeout(t); setDD(b, true); });
      li.addEventListener('mouseleave', function () { t = setTimeout(function () { setDD(b, false); }, 180); });
    });
    /* версия для слабовидящих: крупнее весь сайт, запоминается */
    var big = false; try { big = localStorage.getItem('u-large') === '1'; } catch (e) {}
    function applyBig() { document.documentElement.classList.toggle('u-large', big); Array.prototype.forEach.call(document.querySelectorAll('.u-hd__a11y'), function (x) { x.setAttribute('aria-pressed', big ? 'true' : 'false'); }); }
    /* шапка: если пункты не помещаются в строку (длинный язык, крупный шрифт, много пунктов) — бургер, как на планшете */
    var fitQ = false;
    function fitHeaders() {
      fitQ = false;
      var narrow = window.matchMedia && window.matchMedia('(max-width:1199px)').matches;
      Array.prototype.forEach.call(document.querySelectorAll('.u-hd'), function (h) {
        var bar = h.querySelector('.u-hd__bar'); if (!bar) return;
        h.classList.remove('u-hd--compact');
        if (narrow) return;
        var over = bar.scrollWidth > bar.clientWidth + 1, right = bar.getBoundingClientRect().right;
        Array.prototype.forEach.call(bar.children, function (c) { if (c.getBoundingClientRect().right > right + 1 || c.scrollWidth > c.clientWidth + 1) over = true; });
        if (over) h.classList.add('u-hd--compact');
      });
    }
    function queueFit() { if (fitQ) return; fitQ = true; (window.requestAnimationFrame || setTimeout)(fitHeaders); }
    fitHeaders();
    window.addEventListener('resize', queueFit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
    if (window.MutationObserver) {
      var mo = new MutationObserver(queueFit);
      if (document.body) mo.observe(document.body, { childList: true, subtree: true, characterData: true });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    applyBig();
    document.addEventListener('click', function (e) { var x = e.target.closest && e.target.closest('.u-hd__a11y'); if (!x) return; big = !big; try { localStorage.setItem('u-large', big ? '1' : '0'); } catch (err) {} applyBig(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = document.querySelector('.u-hd__top[aria-expanded=true]'); if (open) { setDD(open, false); open.focus(); return; }
      var p = document.querySelector('.u-hd__panel.is-open'); if (!p) return;
      var b = document.querySelector('[aria-controls="' + p.id + '"]'); if (b) { b.click(); b.focus(); }
    });
  })();
})();

/* ===== Дизайн 2026 (арт-директор): тема, шапка, карусель, подписка. Логика перенесена со страницы арт-директора ===== */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'uzum-theme';
  var sys = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  function stored() { var s = null; try { s = localStorage.getItem(KEY); } catch (e) {} return s === 'dark' || s === 'light' ? s : 'auto'; }
  var choice = stored();
  function apply() {
    if (root.hasAttribute('data-theme-lock')) return;
    root.setAttribute('data-theme', choice === 'auto' ? (sys.matches ? 'dark' : 'light') : choice);
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-set]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-theme-set') === choice ? 'true' : 'false'); });
  }
  apply();
  if (sys.addEventListener) sys.addEventListener('change', apply);
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-set]'); if (!btn) return;
    choice = btn.getAttribute('data-theme-set');
    try { if (choice === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch (err) {}
    apply();
  });

  /* языки в шапке 2026 */
  var alts = Array.prototype.slice.call(document.querySelectorAll('link[rel=alternate][hreflang]')).filter(function (l) { return l.hreflang !== 'x-default'; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-langlinks-v2]'), function (ul) {
    var li = ul.closest('.gn-lang');
    if (alts.length < 2) { if (li) li.hidden = true; return; }
    alts.forEach(function (l) { var it = document.createElement('li'), a = document.createElement('a'); a.href = l.getAttribute('href'); a.lang = l.hreflang; a.textContent = { ru: 'Русский', uz: 'Oʻzbekcha', en: 'English' }[l.hreflang] || l.hreflang; if (l.hreflang === root.lang) a.setAttribute('aria-current', 'true'); it.appendChild(a); ul.appendChild(it); });
  });

  /* «простой» — для блика на кнопках карусели */
  (function () {
    var IDLE = 3000, timer = null;
    function wake() { document.body.classList.remove('is-idle'); clearTimeout(timer); timer = setTimeout(function () { if (!document.hidden) document.body.classList.add('is-idle'); }, IDLE); }
    ['mousemove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (e) { window.addEventListener(e, wake, { passive: true }); });
    document.addEventListener('visibilitychange', wake); wake();
  })();

  /* подписка в подвале: без адреса сервера открывает письмо на info@uzumbank.uz */
  Array.prototype.forEach.call(document.querySelectorAll('[data-sub]'), function (form) {
    var input = form.querySelector('input'), msg = form.querySelector('.sub-msg');
    function say(t, k) { msg.textContent = t; msg.hidden = !t; msg.classList.toggle('is-error', k === 'error'); }
    input.addEventListener('input', function () { say('', ''); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say(form.getAttribute('data-invalid'), 'error'); input.focus(); return; }
      window.location.href = 'mailto:info@uzumbank.uz?subject=' + encodeURIComponent(form.getAttribute('data-mail-subject') || '') + '&body=' + encodeURIComponent(email);
    });
  });

  /* шапка 2026 */
  Array.prototype.forEach.call(document.querySelectorAll('[data-gn]'), function (gn) {
    var buttons = [].slice.call(gn.querySelectorAll('[data-fly]'));
    var burger = gn.querySelector('[data-gn-burger]'), back = gn.querySelector('[data-gn-back]');
    var curtain = gn.nextElementSibling && gn.nextElementSibling.hasAttribute('data-gn-curtain') ? gn.nextElementSibling : null;
    var narrow = window.matchMedia('(max-width: 833px)'), canHover = window.matchMedia('(hover: hover)');
    var openTimer = null, closeTimer = null;
    function current() { return gn.querySelector('[data-fly][aria-expanded="true"]'); }
    function show(btn) {
      var was = current(); if (was === btn) return;
      var small = function (b) { return !!b && !narrow.matches && !!b.closest('.gn-lang'); };
      var panel = !!btn && !small(btn);
      gn.classList.toggle('is-swap', !!was && !small(was) && panel && !narrow.matches);
      buttons.forEach(function (b) { b.setAttribute('aria-expanded', b === btn ? 'true' : 'false'); });
      gn.classList.toggle('is-open', panel);
      gn.classList.toggle('is-sub', !!btn && narrow.matches);
      document.body.classList.toggle('gn-on', panel && !narrow.matches);
      if (gn.classList.contains('is-swap')) { void gn.offsetWidth; requestAnimationFrame(function () { gn.classList.remove('is-swap'); }); }
    }
    function setMenu(open) { document.body.classList.toggle('gn-menu', open); if (burger) burger.setAttribute('aria-expanded', open ? 'true' : 'false'); if (!open) show(null); }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { clearTimeout(openTimer); show(current() === b ? null : b); });
      b.addEventListener('mouseenter', function () { if (narrow.matches || !canHover.matches) return; clearTimeout(closeTimer); clearTimeout(openTimer); openTimer = setTimeout(function () { show(b); }, current() ? 0 : 120); });
    });
    [].slice.call(gn.querySelectorAll('.gn-item:not(.has-fly) .gn-link, .gn-logo')).forEach(function (a) {
      a.addEventListener('mouseenter', function () { if (narrow.matches || !canHover.matches) return; clearTimeout(openTimer); closeTimer = setTimeout(function () { show(null); }, 120); });
    });
    gn.addEventListener('mouseleave', function () { if (narrow.matches || !canHover.matches) return; clearTimeout(openTimer); closeTimer = setTimeout(function () { show(null); }, 160); });
    gn.addEventListener('mouseenter', function () { clearTimeout(closeTimer); });
    if (curtain) curtain.addEventListener('click', function () { show(null); });
    if (back) back.addEventListener('click', function () { show(null); });
    if (burger) burger.addEventListener('click', function () { setMenu(!document.body.classList.contains('gn-menu')); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var btn = current();
      if (btn) { show(null); btn.focus(); } else if (document.body.classList.contains('gn-menu')) { setMenu(false); if (burger) burger.focus(); }
    });
    gn.addEventListener('focusout', function (e) { if (narrow.matches || !current()) return; if (!e.relatedTarget || !gn.contains(e.relatedTarget)) show(null); });
    var onChange = function () { setMenu(false); };
    if (narrow.addEventListener) narrow.addEventListener('change', onChange);
  });

  /* карусель баннеров: копии по краям для бесконечной ленты, автолистание с полоской-таймером */
  Array.prototype.forEach.call(document.querySelectorAll('.carousel:not(.is-edit)'), function (car) {
    var track = car.querySelector('.carousel-track');
    var real = [].slice.call(track.querySelectorAll('[data-slide]:not([data-clone])'));
    var n = real.length;
    car.classList.add('is-ready');
    if (n < 2) { if (real[0]) real[0].classList.add('is-current'); return; }
    var nav = car.querySelector('.carousel-nav');
    var dots = nav ? [].slice.call(nav.querySelectorAll('[data-go]')) : [];
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var all = [].slice.call(track.children), lead = all.indexOf(real[0]), cur = lead, timer = null;
    function center(el) { return el.offsetLeft + el.offsetWidth / 2; }
    function go(i, smooth) { i = Math.max(0, Math.min(all.length - 1, i)); track.scrollTo({ left: center(all[i]) - track.clientWidth / 2, behavior: smooth && !calm ? 'smooth' : 'instant' }); }
    function nearest() { var c = track.scrollLeft + track.clientWidth / 2, best = 0, bd = Infinity; all.forEach(function (el, i) { var d = Math.abs(center(el) - c); if (d < bd) { bd = d; best = i; } }); return best; }
    function mark(i) {
      cur = i; var r = ((i - lead) % n + n) % n;
      all.forEach(function (el, k) { var on = ((k - lead) % n + n) % n === r; el.classList.toggle('is-current', on); });
      real.forEach(function (el, k) { el.setAttribute('aria-hidden', k === r ? 'false' : 'true'); Array.prototype.forEach.call(el.querySelectorAll('a'), function (a) { a.tabIndex = k === r ? 0 : -1; }); });
      dots.forEach(function (d, k) { d.classList.toggle('is-active', k === r); if (k === r) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    function origin(i) { return lead + ((i - lead) % n + n) % n; }
    function resting(i) { return Math.abs(center(all[i]) - (track.scrollLeft + track.clientWidth / 2)) <= 2; }
    function step(d) { var i = nearest(); if (resting(i) && origin(i) !== i) { i = origin(i); go(i, false); } go(i + d, true); }
    function settle() { clearTimeout(timer); var i = nearest(); if (!resting(i)) return; if (origin(i) !== i) go(origin(i), false); mark(nearest()); }
    track.addEventListener('scroll', function () { mark(nearest()); clearTimeout(timer); timer = setTimeout(settle, 140); }, { passive: true });
    track.addEventListener('scrollend', settle);
    track.addEventListener('click', function (e) { var el = e.target.closest('[data-slide]'); if (!el) return; var d = all.indexOf(el) - nearest(); if (d !== 0) { e.preventDefault(); step(d); } });
    track.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } });
    if (nav) {
      nav.hidden = false;
      nav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-dir')) step(Number(b.getAttribute('data-dir'))); else go(Number(b.getAttribute('data-go')) + lead, true); });
    }
    window.addEventListener('resize', function () { go(cur, false); });
    go(lead, false); mark(lead);
    var PERIOD = 6000, hover = false;
    car.style.setProperty('--story', PERIOD + 'ms');
    function busy() { return hover || document.hidden || !!car.querySelector(':focus-visible'); }
    function sync() { car.classList.toggle('is-paused', busy()); }
    if (!calm && nav && !car.classList.contains('no-auto')) {
      car.classList.add('is-auto');
      nav.addEventListener('animationend', function (e) { if (e.animationName === 'story-fill' && !busy()) step(1); });
      car.addEventListener('mouseenter', function () { hover = true; sync(); });
      car.addEventListener('mouseleave', function () { hover = false; sync(); });
      document.addEventListener('visibilitychange', sync);
      document.addEventListener('focusin', sync); document.addEventListener('focusout', sync);
      sync();
    }
  });
})();
