/* Импорт страницы uzumbank.uz: HTML страницы → блоки конструктора в дизайне 2026.
   Страницу скачивает Worker (/ubweb2/api/import, только uzumbank.uz), разбор — здесь, в браузере.
   Переносится только текст (textContent), ссылки и адреса картинок: разметка и скрипты исходной страницы в проект не попадают.
   Результат — черновик: структуру страниц uzumbank.uz пишут вручную, поэтому блоки подбираются по признакам. */
(function (W) {
  'use strict';
  var U = W.UZB;

  var DROP = 'script,style,noscript,svg,template,iframe,header,footer,nav,dialog,form,button,select,input,textarea,[role=dialog],[aria-modal=true]';
  var HIDE_DESKTOP = /(^|\s)(xs|sm|md|lg|xl|2xl):hidden(\s|$)/;   // копия только для телефона — берём десктопную
  var SHOW_LATER = /(^|\s)(xs|sm|md|lg|xl|2xl):(block|flex|grid|table|inline|inline-block|inline-flex|contents)(\s|$)/;
  var NOISE = /(^|[\s_-])(modal|popup|burger|menu-header|menu|cookie|close-icon|ellipse|toast|overlay|breadcrumbs?|fixed)([\s_-]|$)/i;   // fixed — полноэкранные окна поверх страницы
  var BIG = /(^|\s)(md:|lg:)?text-(\[(2[4-9]|[3-9]\d)px\]|[2-9]xl)(\s|$)/;   // крупный шрифт без тега заголовка
  var TPL = /^\{\s*t\(|^\{\{/;   // необработанные шаблонные строки
  var NUM = /^[+\-–]?[\d\s.,]*\s*(сум|cум|so[ʻ'‘’`]?m|uzs|%|мес\.?)?$/i;   // обрывки калькуляторов: «694 581 сум», «+194 581 сум»

  function clean(s) { return String(s || '').replace(/ /g, ' ').replace(/[ \t\r\n]+/g, ' ').trim(); }
  function abs(u, base) { try { return new URL(u, base).href; } catch (e) { return ''; } }
  function cls(el) { return typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || ''; }
  function isHidden(el) {
    var c = cls(el);
    if (HIDE_DESKTOP.test(c)) return true;
    if (/(^|\s)hidden(\s|$)/.test(c) && !SHOW_LATER.test(c)) return true;
    if (el.hasAttribute && (el.hasAttribute('hidden') && el.tagName !== 'DETAILS')) return true;
    var st = (el.getAttribute && el.getAttribute('style')) || '';
    return /display\s*:\s*none/i.test(st);
  }
  function titleLike(el) {
    var c = cls(el);
    return /(^|[\s_-])(title|heading|headline)([\s_-]|$)/i.test(c) && !/subtitle|sub-title/i.test(c);
  }
  function bigText(el) { var t = clean(el.textContent); return t.length > 0 && t.length <= 140; }
  function btnLike(a) {
    var c = cls(a), t = clean(a.textContent);
    if (!t || t.length > 48) return false;
    return /(^|[\s_-])(btn|button|main-action|cta|pill)([\s_-]|$)/i.test(c) || /go\.link|apps\.apple|play\.google|b\.2u\.uz/.test(a.getAttribute('href') || '');
  }
  function imgOf(el, base) {
    var im = el.tagName === 'IMG' ? el : el.querySelector && el.querySelector('img');
    if (!im) return null;
    var src = im.getAttribute('src') || '';
    var ss = im.getAttribute('srcset');
    if (ss) { var best = ss.split(',').map(function (x) { var p = x.trim().split(/\s+/); return { u: p[0], w: parseFloat(p[1]) || 1 }; }).sort(function (a, b) { return b.w - a.w; })[0]; if (best) src = best.u; }
    if (!src || /^data:/.test(src)) return null;
    var url = abs(src, base);
    if (!/^https:\/\//.test(url) || /(\bicon|logo|arrow|chevron|qr)[^/]*\.(svg|png|webp)$/i.test(url)) return null;
    var w = parseInt(im.getAttribute('width'), 10);
    if (w && w < 48) return null;
    return { src: url, alt: clean(im.getAttribute('alt')) };
  }

  /* ---------- линейный разбор страницы в «атомы» ---------- */
  function atoms(root, base) {
    var out = [], tabs = [], tabI = 0, seen = {};
    function push(a) {
      var key = a.k + '|' + (a.text || a.q || a.title || (a.img && a.img.src) || '');
      if (a.k !== 'img' && key.length > 3 && seen[key]) return;   // копии одного и того же текста для разных экранов
      seen[key] = 1; out.push(a);
    }
    function walk(el) {
      if (el.nodeType !== 1) return;
      if (isHidden(el) || NOISE.test(cls(el)) || el.matches(DROP)) return;
      var tag = el.tagName;
      if (/^H[1-4]$/.test(tag)) { var t = clean(el.textContent); if (t) push({ k: 'h', lvl: Math.min(+tag[1], 3), text: t }); return; }
      if (tag === 'DETAILS') {
        var sum = el.querySelector('summary'), q = clean(sum && sum.textContent);
        if (sum) sum.remove();
        var a = Array.prototype.map.call(el.querySelectorAll('p,li'), function (p) { return clean(p.textContent); }).filter(Boolean);
        if (!a.length) a = [clean(el.textContent)];
        if (q) push({ k: 'faq', q: q, a: a });
        return;
      }
      if (tag === 'TABLE') {
        var rows = Array.prototype.map.call(el.querySelectorAll('tr'), function (tr) { return Array.prototype.map.call(tr.children, function (c) { return clean(c.textContent); }); }).filter(function (r) { return r.join('').length; });
        if (rows.length) { var head = el.querySelector('thead tr') ? rows.shift() : null; push({ k: 'table', head: head, rows: rows }); }
        return;
      }
      if ((tag === 'UL' || tag === 'OL') && /tab-list|tablist|tabs/.test(cls(el) + ' ' + (el.getAttribute('role') || ''))) {
        tabs = Array.prototype.map.call(el.children, function (li) { var x = li.querySelector('span,a,button') || li; return clean(x.textContent); }).filter(Boolean);
        tabs = tabs.filter(function (t, i) { return tabs.indexOf(t) === i; }); tabI = 0;
        return;
      }
      if (tabs.length && (/(^|\s)tab(\s|$)/.test(cls(el)) || el.getAttribute('role') === 'tabpanel')) {
        if (tabs[tabI]) push({ k: 'h', lvl: 2, text: tabs[tabI++], tab: true });
      }
      if (tag === 'UL' || tag === 'OL') {
        var items = Array.prototype.map.call(el.querySelectorAll(':scope > li'), function (li) { return clean(li.textContent); }).filter(Boolean);
        if (items.length) push({ k: 'list', ordered: tag === 'OL', items: items });
        return;
      }
      /* карточка: элемент с классом card*, внутри заголовок и текст */
      if (/(^|\s)card(\s|$|[-_])/.test(cls(el)) && !/(^|\s)cards?-(wrapper|list|grid)/.test(cls(el))) {
        var tt = el.querySelector('h2,h3,h4,.title,[class*="title"]'), body = el.querySelector('.body,.text,.description,p:not(.title)');
        if (tt && bigText(tt)) {
          var href = el.tagName === 'A' ? el.getAttribute('href') : (el.querySelector('a[href]') || { getAttribute: function () { return ''; } }).getAttribute('href');
          push({ k: 'card', title: clean(tt.textContent), text: body && body !== tt ? clean(body.textContent) : '', img: imgOf(el, base), href: href ? abs(href, base) : '' });
          return;
        }
      }
      if (tag === 'A' && btnLike(el)) { push({ k: 'btn', label: clean(el.textContent), href: abs(el.getAttribute('href'), base) }); return; }
      if (tag === 'IMG') { var im = imgOf(el, base); if (im) push({ k: 'img', img: im }); return; }
      if (tag === 'P' || (el.children.length === 0 && clean(el.textContent))) {
        var txt = clean(el.textContent);
        if (!txt || TPL.test(txt) || NUM.test(txt)) return;
        if (BIG.test(cls(el)) && bigText(el) && txt.length <= 80) push({ k: 'h', lvl: 2, text: txt });
        else if (titleLike(el) && bigText(el)) push({ k: 'h', lvl: 3, text: txt });
        else push({ k: 'p', text: txt, small: /text-(xs|sm|\[1[0-4]px\])|legal|note|caption|label/.test(cls(el)) });
        return;
      }
      Array.prototype.forEach.call(el.children, walk);
    }
    walk(root);
    return out;
  }

  /* ---------- атомы → секции → блоки ---------- */
  function sections(list) {
    var secs = [], cur = null;
    list.forEach(function (a) {
      if (a.k === 'h' && a.lvl <= 2) { cur = { title: a.text, h1: a.lvl === 1, tab: !!a.tab, atoms: [] }; secs.push(cur); return; }
      if (!cur) { cur = { title: '', atoms: [] }; secs.push(cur); }
      cur.atoms.push(a);
    });
    secs = secs.filter(function (s) { return s.title || s.atoms.length; });
    if (secs.length > 1 && !secs[0].title) { secs[1].atoms = secs[0].atoms.concat(secs[1].atoms); secs.shift(); }
    /* три и больше коротких секций подряд (заголовок и один абзац) — это шаги одного раздела */
    var tiny = function (s) { return s.title && !s.h1 && s.atoms.length && s.atoms.length <= 2 && s.atoms.every(function (a) { return a.k === 'p'; }); };
    var out = [];
    for (var i = 0; i < secs.length; i++) {
      var j = i; while (j < secs.length && tiny(secs[j])) j++;
      if (j - i >= 3) {
        var head = out.length && !out[out.length - 1].atoms.length ? out.pop() : null;
        out.push({ title: head ? head.title : '', steps: secs.slice(i, j).map(function (x) { return { title: x.title, text: x.atoms.filter(function (a) { return !a.small; }).map(function (a) { return a.text; })[0] || '' }; }), notes: [].concat.apply([], secs.slice(i, j).map(function (x) { return x.atoms.filter(function (a) { return a.small; }).map(function (a) { return a.text; }); })), atoms: [] });
        i = j - 1;
      } else out.push(secs[i]);
    }
    return out;
  }
  function P(t) { return '<p>' + U.esc(t) + '</p>'; }
  function blk(type, v, d) { var b = U.makeBlock(type); Object.keys(v || {}).forEach(function (k) { b.v[k] = v[k]; }); b.d = d; delete b.t; return b; }
  function toBlocks(sec, first) {
    var A = sec.atoms, by = function (k) { return A.filter(function (a) { return a.k === k; }); };
    var faq = by('faq'), table = by('table')[0], cards = by('card'), h3 = by('h'), ps = by('p'), btns = by('btn').slice(0, 2), imgs = by('img'), lists = by('list');
    var texts = ps.filter(function (p) { return !p.small; }).map(function (p) { return p.text; }), notes = ps.filter(function (p) { return p.small; }).map(function (p) { return p.text; });
    var buttons = btns.map(function (b, i) { return { label: b.label, href: b.href, style: i ? 'soft' : 'primary', arrow: !i }; });
    var out = [];
    if (sec.steps) { out.push(blk('steps', { layout: 'cards', bg: 'white' }, { title: sec.title, items: sec.steps, note: sec.notes[0] || '' })); return out; }
    if (faq.length) { out.push(blk('faq', { layout: 'top', open: 'first', bg: 'white' }, { title: sec.title || 'Вопросы и ответы', items: faq.map(function (f) { return { q: f.q, a: f.a.map(P).join('') }; }) })); return out; }
    if (table) {
      var w = Math.max.apply(null, table.rows.map(function (r) { return r.length; }).concat([(table.head || []).length]));
      var pad = function (r) { r = r.slice(); while (r.length < w) r.push(''); return r; };
      out.push(blk('table', { style: 'tariff', head: table.head ? 'on' : 'off', bg: 'white' }, { title: sec.title || '', table: { head: pad(table.head || []), rows: table.rows.map(pad) }, note: notes[0] || texts[texts.length - 1] || '', link: btns[0] ? { label: btns[0].label, href: btns[0].href } : { label: '', href: '' } }));
      return out;
    }
    if (cards.length >= 2) {
      var withImg = cards.filter(function (c) { return c.img; }).length >= Math.ceil(cards.length / 2);
      if (texts.length && (sec.title || first)) out.push(blk('heading', { align: 'left', level: first ? '1' : '2' }, { eyebrow: '', title: sec.title || texts[0], lead: sec.title ? texts[0] || '' : '' }));
      out.push(blk('cards', { cols: String(Math.min(cards.length === 4 ? 2 : cards.length, 3)), style: withImg ? 'photo' : 'simple', media: 'contain' }, { title: texts.length ? '' : sec.title, items: cards.map(function (c) { return { image: c.img || { src: '', alt: '' }, title: c.title, text: c.text, note: '', link: { label: '', href: '' } }; }) }));
      return out;
    }
    var subs = h3.filter(function (h) { return h.lvl === 3; });
    if (subs.length >= 2 && /faq|вопрос|savol|question/i.test(sec.title)) {
      var qa = [], cur = null;
      A.forEach(function (a) { if (a.k === 'h') { cur = { q: a.text, a: '' }; qa.push(cur); } else if (cur && (a.k === 'p' || a.k === 'list')) cur.a += a.k === 'p' ? P(a.text) : a.items.map(P).join(''); });
      out.push(blk('faq', { layout: 'top', open: 'first', bg: 'white' }, { title: sec.title, items: qa.filter(function (x) { return x.a; }) }));
      return out;
    }
    if (subs.length >= 2) {
      var items = [], it = null;
      A.forEach(function (a) { if (a.k === 'h') { it = { title: a.text, text: '' }; items.push(it); } else if (it && a.k === 'p' && !a.small && !it.text) it.text = a.text; });
      var steps = /как|шаг|этап|qanday|bosqich|how|step/i.test(sec.title) || items.length === 3 && /^\d|\b(1|2|3)\b/.test(items[0].title);
      out.push(steps ? blk('steps', { layout: 'cards', bg: 'white' }, { title: sec.title, items: items, note: notes[0] || '' })
        : blk('cards', { cols: String(Math.min(items.length, 3)), style: 'simple', media: 'contain' }, { title: sec.title, items: items.map(function (x) { return { image: { src: '', alt: '' }, title: x.title, text: x.text, note: '', link: { label: '', href: '' } }; }) }));
      return out;
    }
    var img = imgs[0] && imgs[0].img;
    if (first && sec.title) {
      out.push(blk('hero', { media: img ? 'image' : 'none', bg: 'purple', side: 'right', fit: 'bottom' }, { eyebrow: '', title: sec.title, lead: texts[0] || '', buttons: buttons.map(function (b, i) { return { label: b.label, href: b.href, style: i ? 'soft' : 'light', arrow: !i }; }), note: notes[0] || '', image: img || { src: '', alt: '' }, card: { src: '', alt: '' }, qr: { src: '', alt: '' }, qrText: '' }));
      if (texts.length > 2) out.push(blk('list', { kind: 'ul', bg: 'white' }, { title: '', body: '<ul>' + texts.slice(1).map(function (x) { return '<li>' + U.esc(x) + '</li>'; }).join('') + '</ul>', start: 1 }));
      else if (texts.length === 2) out.push(blk('text', { bg: 'white', width: 'narrow' }, { title: '', body: P(texts[1]) }));
      return out;
    }
    if (sec.h1) { out.push(blk('cta', { bg: 'purple', qr: 'off', align: 'center' }, { title: sec.title, text: texts[0] || '', buttons: buttons, note: notes[0] || texts[1] || '', qrImage: { src: '', alt: '' }, qrText: '' })); return out; }
    if (img && (texts.length || sec.title)) { out.push(blk('textimage', { side: 'right', bg: 'white', fit: 'center', ratio: '7-5' }, { title: sec.title, body: texts.map(P).join(''), buttons: buttons, note: notes[0] || '', image: img, anchor: '' })); return out; }
    if (lists.length && !texts.length) { out.push(blk('list', { kind: lists[0].ordered ? 'ol' : 'ul', bg: 'white' }, { title: sec.title, body: '<' + (lists[0].ordered ? 'ol' : 'ul') + '>' + lists[0].items.map(function (x) { return '<li>' + U.esc(x) + '</li>'; }).join('') + '</' + (lists[0].ordered ? 'ol' : 'ul') + '>', start: 1 })); return out; }
    if (texts.length || lists.length) {
      var body = texts.map(P).join('') + lists.map(function (l) { var t = l.ordered ? 'ol' : 'ul'; return '<' + t + '>' + l.items.map(function (x) { return '<li>' + U.esc(x) + '</li>'; }).join('') + '</' + t + '>'; }).join('');
      out.push(blk('text', { bg: 'white', width: 'narrow' }, { title: sec.title, body: body }));
      if (buttons.length) out.push(blk('buttons', { align: 'left' }, { buttons: buttons }));
    } else if (img) out.push(blk('image', { width: 'narrow', bg: 'none' }, { image: img, caption: '' }));
    if (notes.length && !texts.length && !img) out.push(blk('note', { tone: 'legal', cols: '1' }, { body: notes.map(P).join(''), body2: '', body3: '' }));
    return out;
  }

  function convert(html, url) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var lang = (/\/(ru|uz|en)(\/|$)/.exec(new URL(url).pathname) || [])[1] || 'ru';
    var title = clean((doc.querySelector('title') || {}).textContent).replace(/\s*[|—-]\s*Uzum Bank\s*$/i, '');
    var desc = clean(((doc.querySelector('meta[name=description]') || {}).getAttribute || function () { return ''; }).call(doc.querySelector('meta[name=description]'), 'content'));
    var root = doc.querySelector('main') || doc.body;
    var secs = sections(atoms(root, url));
    var blocks = [U.makeBlock('gnav')];
    secs.forEach(function (s, i) { blocks = blocks.concat(toBlocks(s, i === 0)); });
    var legal = Array.prototype.map.call(doc.querySelectorAll('footer p'), function (p) { return clean(p.textContent); }).filter(function (t) { return t.length > 60 && /микроза|mikroqarz|microloan|лицензи|litsenziya|license/i.test(t); });
    if (legal.length) blocks.push(blk('note', { tone: 'legal', cols: '1' }, { body: legal.slice(0, 3).map(P).join(''), body2: '', body3: '' }));
    blocks.push(U.makeBlock('gfoot'));
    var slug = (new URL(url).pathname.replace(/^\/(ru|uz|en)\//, '/').replace(/^\/+|\/+$/g, '').split('/').pop() || 'page').toLowerCase().replace(/[^a-z0-9-]/g, '-');
    return { name: title || slug, slug: slug, lang: lang, seoTitle: clean((doc.querySelector('title') || {}).textContent), seoDesc: desc, blocks: blocks, stats: { sections: secs.length, blocks: blocks.length - 2 } };
  }
  function isSPA(html) { return html.length < 20000 && /id="__nuxt"|data-n-head|_nuxt\//.test(html) && !/<main[\s>]/.test(html); }

  W.UZIMPORT = { convert: convert, isSPA: isSPA };
})(window);
