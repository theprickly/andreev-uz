import { DurableObject } from 'cloudflare:workers';
import { birthdays } from './birthdays-worker.js';

// andreev.uz — Worker.
// Всё, кроме /mave/api/*, отдаётся как статика (env.ASSETS).
// /mave/api/* — серверная часть переноса подкаста MAVE → Internet Archive:
//   GET  /mave/api/feed?url=…   — RSS-лента MAVE (браузер сам её прочитать не может: нет CORS)
//   GET  /mave/api/meta?id=…    — метаданные страницы archive.org (для сверки размеров)
//   POST /mave/api/transfer     — один выпуск: поток из MAVE прямо в Internet Archive (S3 API)
// Ключи Internet Archive приходят в теле запроса и нигде не сохраняются.

const FEED_HOSTS = new Set(['cloud.mave.digital']);
const AUDIO_HOST = /(^|\.)mave\.digital$/;
const BUCKET = /^[a-z0-9][a-z0-9-]{4,90}$/;
const FILE = /^[a-z0-9][a-z0-9-]{0,120}\.(mp3|m4a)$/;
const KEY = /^[A-Za-z0-9_+/.=-]{8,256}$/;
const MAX_FEED = 24 * 1024 * 1024;
const MAX_AUDIO = 600 * 1024 * 1024;
const UA = 'andreev.uz podcast archive transfer (owner-initiated)';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    /* /ubweb/ — конструктор, /ubweb2/ — его форк по дизайну арт-директора (2026). Пароль общий, замечания ревью раздельные. */
    const ub = url.pathname.match(/^\/(ubweb2?)(\/|$)/);
    if (ub) {
      const denied = await ubwebAuth(request, env);
      if (denied) return denied;
      if (url.pathname === '/ubweb2/api/import') return ubwebImport(url);
      if (url.pathname === '/ubweb2/api/projects' || url.pathname.startsWith('/ubweb2/api/projects/')) {
        const stub = env.UBWEB_PROJECTS.get(env.UBWEB_PROJECTS.idFromName('projects-v2'));
        return stub.fetch(request);
      }
      if (url.pathname.startsWith('/' + ub[1] + '/api/')) {
        try {
          const stub = env.UBWEB_REVIEW.get(env.UBWEB_REVIEW.idFromName(ub[1] === 'ubweb2' ? 'blocks-v2' : 'blocks'));
          return await stub.fetch(request);
        } catch (error) {
          return json({ error: error.message || 'Внутренняя ошибка.' }, 500);
        }
      }
      return ubwebAsset(request, env, url, ub[1]);
    }
    // Общие файлы двух конструкторов отдаются только через /ubweb/… и /ubweb2/… (под паролем).
    if (url.pathname === UBWEB_SHARED.slice(0, -1) || url.pathname.startsWith(UBWEB_SHARED)) {
      return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    }
    // /birthdays/ — дни рождения маркетинга Uzum Bank, вход через Google только для @uzum.com (birthdays-worker.js)
    if (url.pathname === '/birthdays' || url.pathname.startsWith('/birthdays/')) return birthdays(request, env, url);
    const legacy = url.pathname.match(LEGACY_BOOK);
    if (legacy) {
      // sw.js остаётся на месте: он снимает старый service worker у читателей (редирект на скрипт SW браузер не примет).
      if (legacy[2] === '/sw.js') return env.ASSETS.fetch(request);
      const rest = (legacy[2] || '').replace(/(^|\/)index\.html$/, '$1').replace(/^\/?/, '/');
      return Response.redirect(url.origin + '/books/' + legacy[1] + rest + url.search, 301);
    }
    if (url.pathname.startsWith('/mave/api/')) {
      try {
        return await api(request, url);
      } catch (error) {
        return json({ error: error.message || 'Внутренняя ошибка.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};

// /ubweb/ — конструктор страниц Uzum Bank, закрыт паролем (HTTP Basic).
// В коде хранится только SHA-256 от «логин:пароль». Чтобы сменить пароль, задайте секрет
// UBWEB_AUTH_SHA256 в настройках Worker (sha256 от строки «логин:пароль» в hex) — он важнее значения ниже.
const UBWEB_AUTH_SHA256 = '0215ed26618c4df68bc426e2db3b65204c41e9b23dde377449e94d3c66855e97';

async function ubwebAuth(request, env) {
  const expected = (env.UBWEB_AUTH_SHA256 || UBWEB_AUTH_SHA256).toLowerCase();
  const header = request.headers.get('Authorization') || '';
  if (header.startsWith('Basic ')) {
    let pair = '';
    try { pair = new TextDecoder().decode(Uint8Array.from(atob(header.slice(6)), (c) => c.charCodeAt(0))); } catch (e) { pair = ''; }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pair));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hex.length === expected.length && timingSafe(hex, expected)) return null;
  }
  return new Response('Нужен логин и пароль.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Uzum Bank builder", charset="UTF-8"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

// Старые адреса книг (/hart/…) — постоянный переезд в /books/<книга>/…, как делали прежние HTML-заглушки.
const LEGACY_BOOK = /^\/(booker|booker-royalty|copeland|eddie|flair|goldust|hart|heenan|holly|jericho|lesnar|piper|wcw)(\/.*)?$/;

// Файлы, одинаковые у /ubweb/ и /ubweb2/, лежат один раз в /ubweb-shared/ (снаружи недоступна).
// Адреса для браузера прежние: если файла нет в папке приложения, берём его из общей папки.
// UBWEB_ALIAS — дубли внутри приложения: один шрифт или логотип под двумя именами.
const UBWEB_SHARED = '/ubweb-shared/';
const UBWEB_ALIAS = {
  'site/chrome/DOTSpektraTekst-Medium.woff2': 'site/fonts/DOTSpektraTekst-Medium.woff2',
  'site/chrome/DOTSpektraTekstMod-Bold.woff2': 'site/fonts/DOTSpektraTekstMod-Bold.woff2',
  'site/chrome/uzumbank-logo-light.svg': 'site/lib/logo-purple.svg',
  'site/lib/uzumbank-logo-dark.svg': 'site/lib/logo-white.svg',
};

async function ubwebAsset(request, env, url, app) {
  const own = await env.ASSETS.fetch(request);
  if (own.status !== 404) return own;
  const rest = url.pathname.slice(app.length + 2);
  const res = await env.ASSETS.fetch(new Request(new URL(UBWEB_SHARED + (UBWEB_ALIAS[rest] || rest), url), request));
  if (res.status === 404) return own;
  const location = res.headers.get('Location');
  if (location && location.startsWith(UBWEB_SHARED)) {
    const moved = new Response(res.body, res);
    moved.headers.set('Location', '/' + app + '/' + location.slice(UBWEB_SHARED.length));
    return moved;
  }
  return res;
}

function timingSafe(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function httpsUrl(raw, hostTest) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  return hostTest(u.hostname) ? u : null;
}

async function api(request, url) {
  const route = url.pathname.slice('/mave/api/'.length);

  if (route === 'feed' && request.method === 'GET') {
    const src = httpsUrl(url.searchParams.get('url') || '', (h) => FEED_HOSTS.has(h));
    if (!src) return json({ error: 'Нужна ссылка вида https://cloud.mave.digital/…' }, 400);
    const res = await fetch(src, { headers: { 'User-Agent': UA } });
    if (!res.ok) return json({ error: `MAVE вернул HTTP ${res.status}. Проверь ссылку на RSS.` }, 502);
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_FEED) return json({ error: 'RSS больше 24 МБ.' }, 413);
    return new Response(body, {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (route === 'meta' && request.method === 'GET') {
    const id = url.searchParams.get('id') || '';
    if (!BUCKET.test(id)) return json({ error: 'Неверный идентификатор.' }, 400);
    const res = await fetch(`https://archive.org/metadata/${id}`, {
      headers: { 'User-Agent': UA }, cf: { cacheTtl: 0 },
    });
    if (!res.ok) return json({ error: `archive.org вернул HTTP ${res.status}.` }, 502);
    const data = await res.json();
    const files = (data.files || [])
      .filter((f) => f.source === 'original')
      .map((f) => ({ name: f.name, size: Number(f.size || 0) }));
    return json({ exists: Boolean(data.metadata), files });
  }

  if (route === 'transfer' && request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return json({ error: 'Запрос с чужого сайта.' }, 403);
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > 32768) return json({ error: 'Слишком большой запрос.' }, 413);
    let d;
    try { d = await request.json(); } catch { return json({ error: 'Некорректный JSON.' }, 400); }
    return transfer(d);
  }

  return json({ error: 'Действие не найдено.' }, 404);
}

const enc = (v) => 'uri(' + encodeURIComponent(String(v)) + ')';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function transfer(d) {
  const audio = httpsUrl(d.url || '', (h) => AUDIO_HOST.test(h));
  if (!audio) return json({ error: 'Аудио должно лежать на mave.digital.' }, 400);
  if (!BUCKET.test(d.bucket || '') || !FILE.test(d.file || ''))
    return json({ error: 'Неверное имя страницы или файла архива.' }, 400);
  if (!KEY.test(d.access || '') || !KEY.test(d.secret || ''))
    return json({ error: 'Проверь Access Key и Secret Key Internet Archive.' }, 400);
  const type = d.type === 'audio/mp4' ? 'audio/mp4' : 'audio/mpeg';

  const meta = {
    'x-archive-auto-make-bucket': '1',
    'x-archive-meta-mediatype': 'audio',
    'x-archive-meta-collection': 'opensource_audio',
    'x-archive-meta-title': enc(String(d.title || d.bucket).slice(0, 200)),
    'x-archive-meta-description': enc(String(d.description || d.title || '').slice(0, 2000)),
    'x-archive-meta-subject': enc('podcast'),
  };
  if (d.creator) meta['x-archive-meta-creator'] = enc(String(d.creator).slice(0, 180));

  let target = `https://s3.us.archive.org/${d.bucket}/${d.file}`;
  let lastError = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    const src = await fetch(audio.href, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'identity' } });
    if (!src.ok) {
      lastError = `MAVE вернул HTTP ${src.status} для аудио.`;
      if (src.status >= 500 || src.status === 429) { await sleep(3000 * (attempt + 1)); continue; }
      return json({ error: lastError }, 502);
    }
    const ct = (src.headers.get('Content-Type') || '').split(';')[0].trim();
    if (['text/html', 'text/plain', 'application/json', 'application/xml'].includes(ct)) {
      src.body?.cancel();
      return json({ error: 'MAVE вернул страницу вместо аудио.' }, 502);
    }
    const size = Number(src.headers.get('Content-Length') || 0);
    if (!size) { src.body?.cancel(); return json({ error: 'MAVE не сообщил размер файла.' }, 502); }
    if (size > MAX_AUDIO) { src.body?.cancel(); return json({ error: 'Файл больше 600 МБ.' }, 413); }

    // Поток без буферизации: тело идёт из MAVE прямо в Internet Archive.
    const { readable, writable } = new FixedLengthStream(size);
    const pipe = src.body.pipeTo(writable).catch(() => {});
    let res;
    try {
      res = await fetch(target, {
        method: 'PUT',
        body: readable,
        redirect: 'manual',
        headers: {
          ...meta,
          Authorization: `LOW ${d.access}:${d.secret}`,
          'Content-Type': type,
          'x-archive-size-hint': String(size),
        },
      });
    } catch (e) {
      lastError = 'Соединение с Internet Archive оборвалось.';
      await sleep(5000 * (attempt + 1));
      continue;
    }
    await pipe;
    const text = res.status >= 300 ? (await res.text()).slice(0, 600) : '';

    if (res.status >= 200 && res.status < 300) return json({ ok: true, bytes: size });
    if ([301, 302, 307, 308].includes(res.status)) {
      const loc = httpsUrl(new URL(res.headers.get('Location') || '', target).href,
        (h) => h === 'archive.org' || h.endsWith('.archive.org'));
      if (!loc) return json({ error: 'Internet Archive перенаправил на неожиданный адрес.' }, 502);
      target = loc.href;
      continue;
    }
    const code = (text.match(/<Code>([^<]+)<\/Code>/) || [])[1] || '';
    const message = (text.match(/<Message>([^<]+)<\/Message>/) || [])[1] || '';
    lastError = `Internet Archive вернул HTTP ${res.status}${code ? ' ' + code : ''}${message ? ': ' + message : ''}`;
    if (res.status === 403 || res.status === 401)
      return json({ error: lastError + '. Проверь ключи или права на страницу архива.', fatal: true }, 502);
    if ([408, 429, 500, 502, 503, 504].includes(res.status)) {
      return json({ error: lastError, retry: true }, 503);
    }
    return json({ error: lastError }, 502);
  }
  return json({ error: lastError || 'Не удалось перенести выпуск.', retry: true }, 503);
}


// Импорт страницы uzumbank.uz в конструктор 2026: GET /ubweb2/api/import?url=https://uzumbank.uz/ru/card/
// Только https://uzumbank.uz и www.uzumbank.uz (хост проверяется и после каждого редиректа), только HTML, не больше 3 МБ.
// Разбор на блоки — в браузере (ubweb2/import.js).
const IMPORT_HOSTS = new Set(['uzumbank.uz', 'www.uzumbank.uz']);
async function ubwebImport(url) {
  let target;
  try { target = new URL(url.searchParams.get('url') || ''); } catch (e) { return json({ error: 'Вставьте полную ссылку, например https://uzumbank.uz/ru/card/' }, 400); }
  const start = target.href;
  for (let hop = 0; hop < 4; hop++) {
    if (target.protocol === 'http:' && IMPORT_HOSTS.has(target.hostname)) target.protocol = 'https:';   // http-ссылки на сайт банка — по https
    if (target.protocol !== 'https:' || !IMPORT_HOSTS.has(target.hostname) || target.username || target.password || target.port) {
      return json({ error: hop
        ? 'uzumbank.uz перенаправил запрос на ' + target.host + target.pathname + ', а импортировать можно только страницы uzumbank.uz. Ссылка: ' + start
        : 'Импортировать можно только страницы uzumbank.uz, а в ссылке ' + (target.host || target.href) + '.' }, 400);
    }
    const res = await fetch(target.href, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; andreev.uz page builder import)', 'Accept': 'text/html' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { target = new URL(res.headers.get('location'), target); continue; }
    if (!res.ok) return json({ error: 'Страница ответила кодом ' + res.status + '.' }, 502);
    if (!/text\/html/i.test(res.headers.get('content-type') || '')) return json({ error: 'По ссылке не HTML-страница.' }, 400);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 3e6) return json({ error: 'Страница слишком большая.' }, 413);
    const html = await res.text();
    if (html.length > 3e6) return json({ error: 'Страница слишком большая.' }, 413);
    return json({ url: target.href, html });
  }
  return json({ error: 'Слишком много перенаправлений.' }, 508);
}

// Ревью блоков конструктора дизайнерами: /ubweb/api/*.
// Одно хранилище (Durable Object на SQLite) на все комментарии. Доступ — тот же пароль, что у /ubweb/.
//   GET  /ubweb/api/review            — все комментарии и статусы
//   POST /ubweb/api/comment           — { block, author, issue, rule, width, variant }
//   POST /ubweb/api/resolve           — { id, resolved }
//   POST /ubweb/api/status            — { block, status: 'new' | 'fix' | 'ok', author }
const REVIEW_STATUS = new Set(['new', 'fix', 'ok']);
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

export class UbwebReview extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, block TEXT NOT NULL, author TEXT, issue TEXT, rule TEXT, width TEXT, variant TEXT, resolved INTEGER DEFAULT 0, created TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS status (block TEXT PRIMARY KEY, status TEXT, author TEXT, updated TEXT)`);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/ubweb2?\/api\//, '');
    if (request.method === 'GET' && route === 'review') return json(this.dump());
    if (request.method !== 'POST') return json({ error: 'Метод не поддерживается.' }, 405);
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'Нужен JSON.' }, 400); }
    const now = new Date().toISOString();
    if (route === 'comment') {
      const block = clip(body.block, 60), issue = clip(body.issue, 4000), rule = clip(body.rule, 4000);
      if (!block || (!issue && !rule)) return json({ error: 'Опишите, что не так, или правило.' }, 400);
      this.sql.exec('INSERT INTO comments (block, author, issue, rule, width, variant, resolved, created) VALUES (?, ?, ?, ?, ?, ?, 0, ?)', block, clip(body.author, 80), issue, rule, clip(body.width, 10), clip(body.variant, 300), now);
      if (!this.sql.exec('SELECT 1 FROM status WHERE block = ?', block).toArray().length) this.sql.exec('INSERT INTO status (block, status, author, updated) VALUES (?, ?, ?, ?)', block, 'fix', clip(body.author, 80), now);
      return json(this.dump());
    }
    if (route === 'resolve') {
      this.sql.exec('UPDATE comments SET resolved = ? WHERE id = ?', body.resolved ? 1 : 0, Number(body.id) || 0);
      return json(this.dump());
    }
    if (route === 'status') {
      const block = clip(body.block, 60), status = clip(body.status, 10);
      if (!block || !REVIEW_STATUS.has(status)) return json({ error: 'Неверный статус.' }, 400);
      this.sql.exec('INSERT INTO status (block, status, author, updated) VALUES (?, ?, ?, ?) ON CONFLICT(block) DO UPDATE SET status = excluded.status, author = excluded.author, updated = excluded.updated', block, status, clip(body.author, 80), now);
      return json(this.dump());
    }
    return json({ error: 'Не найдено.' }, 404);
  }

  dump() {
    return {
      comments: this.sql.exec('SELECT id, block, author, issue, rule, width, variant, resolved, created FROM comments ORDER BY id').toArray(),
      status: this.sql.exec('SELECT block, status, author, updated FROM status').toArray(),
    };
  }
}

// Проекты конструктора 2026 на сервере: /ubweb2/api/projects*. Общее пространство: все, кто знает пароль, видят все проекты.
// Проект без картинок — одна строка (лимит SQLite Durable Object ~2 МБ на строку), картинки — отдельными строками.
// Версия проекта защищает от перезаписи: PUT с устаревшей версией получает 409, и браузер сохраняет свои правки копией.
//   GET    /ubweb2/api/projects          — список { id, name, version, updated }
//   GET    /ubweb2/api/projects/:id      — { project, version }, картинки собраны обратно
//   PUT    /ubweb2/api/projects/:id      — { project, base, assets: { id: dataURL } } → { version } | 409 | 400 { missing }
//   DELETE /ubweb2/api/projects/:id
const PROJECT_ID = /^[A-Za-z0-9_-]{2,64}$/;
const MAX_ROW = 1900 * 1024;
export class UbwebProjects extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT, version INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS assets (pid TEXT NOT NULL, aid TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (pid, aid))');
  }

  async fetch(request) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ubweb2\/api\/projects(?:\/([^/]+))?\/?$/);
    if (!m) return json({ error: 'Не найдено.' }, 404);
    const id = m[1] ? decodeURIComponent(m[1]) : '';
    if (id && !PROJECT_ID.test(id)) return json({ error: 'Неверный id проекта.' }, 400);
    if (!id) {
      if (request.method !== 'GET') return json({ error: 'Метод не поддерживается.' }, 405);
      return json({ projects: this.sql.exec('SELECT id, name, version, updated FROM projects ORDER BY updated DESC').toArray() });
    }
    const row = this.sql.exec('SELECT version, updated, name, body FROM projects WHERE id = ?', id).toArray()[0];
    if (request.method === 'GET') {
      if (!row) return json({ error: 'Проект не найден.' }, 404);
      const project = JSON.parse(row.body);
      for (const a of this.sql.exec('SELECT aid, data FROM assets WHERE pid = ?', id)) if (project.assets && project.assets[a.aid]) project.assets[a.aid].data = a.data;
      return json({ project, version: row.version });
    }
    if (request.method === 'DELETE') {
      this.ctx.storage.transactionSync(() => { this.sql.exec('DELETE FROM projects WHERE id = ?', id); this.sql.exec('DELETE FROM assets WHERE pid = ?', id); });
      return json({ ok: true });
    }
    if (request.method !== 'PUT') return json({ error: 'Метод не поддерживается.' }, 405);
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'Нужен JSON.' }, 400); }
    const p = body && body.project;
    if (!p || p.id !== id || !Array.isArray(p.pages)) return json({ error: 'В запросе нет проекта.' }, 400);
    const base = Number(body.base) || 0;
    if (row && row.version !== base) return json({ error: 'Проект уже изменили на другом компьютере.', conflict: true, version: row.version, updated: row.updated, name: row.name }, 409);
    const incoming = body.assets && typeof body.assets === 'object' ? body.assets : {};
    const meta = p.assets && typeof p.assets === 'object' ? p.assets : {};
    for (const k of Object.keys(meta)) if (meta[k]) delete meta[k].data;
    const stored = new Set(this.sql.exec('SELECT aid FROM assets WHERE pid = ?', id).toArray().map((r) => r.aid));
    const missing = Object.keys(meta).filter((k) => !stored.has(k) && typeof incoming[k] !== 'string');
    if (missing.length) return json({ error: 'Не хватает картинок.', missing }, 400);
    const text = JSON.stringify(p);
    if (text.length > MAX_ROW) return json({ error: 'Проект слишком большой для сервера (' + Math.round(text.length / 1024) + ' КБ без картинок).' }, 413);
    for (const k of Object.keys(incoming)) if (meta[k] && String(incoming[k]).length > MAX_ROW) return json({ error: 'Картинка «' + (meta[k].name || k) + '» больше 1,9 МБ.' }, 413);
    const version = (row ? row.version : 0) + 1, updated = Date.now();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO projects (id, name, version, updated, body) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, version = excluded.version, updated = excluded.updated, body = excluded.body', id, String(p.name || '').slice(0, 200), version, updated, text);
      for (const k of Object.keys(incoming)) if (meta[k]) this.sql.exec('INSERT INTO assets (pid, aid, data) VALUES (?, ?, ?) ON CONFLICT(pid, aid) DO UPDATE SET data = excluded.data', id, k, String(incoming[k]));
      for (const k of stored) if (!meta[k]) this.sql.exec('DELETE FROM assets WHERE pid = ? AND aid = ?', id, k);
    });
    return json({ version, updated });
  }
}
