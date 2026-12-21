// /birthdays/ — дни рождения маркетинга Uzum Bank.
// Вход только через Google и только с адресом @uzum.com. Данные — в D1 (привязка BIRTHDAYS_DB),
// в репозитории их нет: репозиторий публичный.
//
// Нужно задать у Worker `andreev` (Settings → Variables and Secrets):
//   GOOGLE_CLIENT_ID      — OAuth Client ID (Web application) из Google Cloud Console
//   GOOGLE_CLIENT_SECRET  — его секрет (тип Secret)
//   BIRTHDAYS_SESSION_SECRET — необязательно: ключ подписи cookie; без него ключ выводится из GOOGLE_CLIENT_SECRET
// Redirect URI в Google: https://andreev.uz/birthdays/auth/callback
//
//   GET  /birthdays/auth/login     — уход на Google
//   GET  /birthdays/auth/callback  — возврат с Google, ставит cookie
//   GET  /birthdays/auth/logout
//   GET  /birthdays/api/people     — список (только после входа)
//   POST /birthdays/api/date       — {name, d, m, team?, confirm:true}
//   /birthdays/admin/ и /birthdays/api/admin/* — только для адресов из BIRTHDAYS_ADMINS
//   (переменная у Worker, адреса через запятую, например nikita@uzum.com)

const DOMAIN = 'uzum.com';
const BASE = '/birthdays';
const COOKIE = 'bd_s';
const STATE = 'bd_st';
const TTL = 30 * 24 * 3600; // 30 дней
const TEAMS = new Set(['dir', 'doc', 'promo', 'brand', 'res', 'mb', 'cvm', 'an']);
const DIM = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SEC = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export async function birthdays(request, env0, url) {
  // Значения из панели Cloudflare могут прийти с пробелом или переносом строки на конце
  const env = { ...env0 };
  for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'BIRTHDAYS_SESSION_SECRET', 'BIRTHDAYS_ADMINS']) if (typeof env[k] === 'string') env[k] = env[k].trim();
  try {
    const p = url.pathname;
    if (p === BASE) return Response.redirect(url.origin + BASE + '/', 301);
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.BIRTHDAYS_DB) {
      return page('Страница ещё не настроена', 'Владельцу: задайте GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET у Worker.', 503);
    }
    if (p === BASE + '/auth/login') return login(url, env);
    if (p === BASE + '/auth/callback') return callback(request, url, env);
    if (p === BASE + '/auth/logout') return redirect(url.origin + BASE + '/', [cookie(COOKIE, '', 0)]);

    // Шрифты нужны и странице входа
    if (p.startsWith(BASE + '/fonts/')) return env.ASSETS.fetch(request);
    const user = await session(request, env);
    if (!user) {
      if (p.startsWith(BASE + '/api/')) return json({ error: 'Нужно войти' }, 401);
      // Шрифты и картинки не секретны, но отдаём их тоже только после входа
      return signInPage();
    }
    user.admin = isAdmin(env, user.email);
    if (p.startsWith(BASE + '/admin') || p.startsWith(BASE + '/api/admin')) {
      if (!user.admin) return p.startsWith(BASE + '/api/') ? json({ error: 'Нет доступа' }, 403) : page('Нет доступа', 'Админка открыта только владельцу.', 403);
      if (p.startsWith(BASE + '/api/admin')) return admin(request, env, url);
      if (p === BASE + '/admin') return Response.redirect(url.origin + BASE + '/admin/', 301);
    }
    if (p === BASE + '/api/people' && request.method === 'GET') return people(env, user);
    if (p === BASE + '/api/date' && request.method === 'POST') return saveDate(request, env, user);
    if (p.startsWith(BASE + '/api/')) return json({ error: 'Не найдено' }, 404);

    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SEC)) if (k !== 'Cache-Control' || /\.html$|\/$/.test(p)) out.headers.set(k, v);
    return out;
  } catch (e) {
    return json({ error: 'Внутренняя ошибка' }, 500);
  }
}

// ---------- Google OAuth ----------

function login(url, env) {
  const state = rnd();
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: url.origin + BASE + '/auth/callback',
    response_type: 'code',
    scope: 'openid email profile',
    hd: DOMAIN, // подсказка Google показать рабочие аккаунты; саму проверку делаем ниже
    prompt: 'select_account',
    state,
  });
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q, [cookie(STATE, state, 600, BASE + '/auth')]);
}

async function callback(request, url, env) {
  const state = getCookie(request, STATE);
  if (!state || url.searchParams.get('state') !== state) return page('Вход не удался', 'Попробуйте ещё раз.', 400, true);
  const code = url.searchParams.get('code');
  if (!code) return page('Вход отменён', 'Попробуйте ещё раз.', 400, true);

  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: url.origin + BASE + '/auth/callback',
      grant_type: 'authorization_code',
    }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    console.log('google token error', r.status, err.error, err.error_description);
    return page('Вход не удался', 'Google не подтвердил вход (' + (err.error || r.status) + (err.error_description ? ': ' + String(err.error_description).slice(0, 80) : '') + '). Попробуйте ещё раз через пару минут.', 400, true);
  }
  const tok = await r.json();
  // id_token получен напрямую от Google по TLS с нашим client_secret — подпись можно не проверять
  // (так разрешает документация Google), но поля проверяем все.
  const c = decodeJwt(tok.id_token);
  const email = String(c?.email || '').toLowerCase();
  const ok = c && c.aud === env.GOOGLE_CLIENT_ID &&
    (c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com') &&
    c.exp * 1000 > Date.now() && c.email_verified === true &&
    c.hd === DOMAIN && email.endsWith('@' + DOMAIN);
  if (!ok) return page('Только для сотрудников Uzum', 'Войдите рабочим аккаунтом Google с адресом @' + DOMAIN + '.', 403, true);

  const exp = Math.floor(Date.now() / 1000) + TTL;
  const body = b64u(JSON.stringify({ e: email, n: String(c.name || '').slice(0, 80), x: exp }));
  const sig = await hmac(skey(env), body);
  return redirect(url.origin + BASE + '/', [cookie(COOKIE, body + '.' + sig, TTL), cookie(STATE, '', 0, BASE + '/auth')]);
}

async function session(request, env) {
  const v = getCookie(request, COOKIE);
  if (!v) return null;
  const [body, sig] = v.split('.');
  if (!body || !sig) return null;
  const good = await hmac(skey(env), body);
  if (!timingSafe(good, sig)) return null;
  try {
    const s = JSON.parse(ub64(body));
    if (!s.e?.endsWith('@' + DOMAIN) || s.x * 1000 < Date.now()) return null;
    return { email: s.e, name: s.n };
  } catch { return null; }
}

// ---------- API ----------

async function people(env, user) {
  const { results } = await env.BIRTHDAYS_DB.prepare('SELECT name, team, d, m FROM people ORDER BY name').all();
  return json({ me: user, people: results });
}

async function saveDate(request, env, user) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Неверный запрос' }, 400); }
  const name = String(b?.name || '').trim().replace(/\s+/g, ' ');
  const d = Number(b?.d), m = Number(b?.m);
  if (b?.confirm !== true) return json({ error: 'Нужно подтверждение' }, 400);
  if (name.length < 2 || name.length > 60) return json({ error: 'Проверьте имя' }, 400);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > DIM[m - 1]) return json({ error: 'Проверьте дату' }, 400);

  const db = env.BIRTHDAYS_DB;
  const row = await db.prepare('SELECT id, d FROM people WHERE name = ?').bind(name).first();
  const now = Date.now();
  if (row) {
    if (row.d !== null) return json({ error: 'У этого человека дата уже есть. Если она неверная, напишите Никите.' }, 409);
    await db.prepare('UPDATE people SET d = ?, m = ?, submitted_by = ?, updated_at = ? WHERE id = ? AND d IS NULL')
      .bind(d, m, user.email, now, row.id).run();
  } else {
    const team = String(b?.team || '');
    if (!TEAMS.has(team)) return json({ error: 'Выберите команду' }, 400);
    // Один человек — одна новая запись
    const mine = await db.prepare("SELECT COUNT(*) AS c FROM people WHERE source = 'self' AND submitted_by = ?").bind(user.email).first();
    if (mine.c >= 1) return json({ error: 'Вы уже добавили себя. Если ошиблись, напишите Никите.' }, 409);
    await db.prepare("INSERT INTO people (name, team, d, m, source, submitted_by, updated_at) VALUES (?, ?, ?, ?, 'self', ?, ?)")
      .bind(name, team, d, m, user.email, now).run();
  }
  return people(env, user);
}

// ---------- админка ----------

function isAdmin(env, email) {
  return String(env.BIRTHDAYS_ADMINS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(email);
}

function clean(b, needDate) {
  const name = String(b?.name || '').trim().replace(/\s+/g, ' ');
  const team = String(b?.team || '');
  const hasDate = b?.d !== null && b?.d !== '' && b?.d !== undefined;
  const d = hasDate ? Number(b.d) : null, m = hasDate ? Number(b.m) : null;
  if (name.length < 2 || name.length > 60) return { error: 'Проверьте имя' };
  if (!TEAMS.has(team)) return { error: 'Проверьте команду' };
  if (hasDate && (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > DIM[m - 1])) return { error: 'Проверьте дату' };
  if (needDate && !hasDate) return { error: 'Нужна дата' };
  return { name, team, d, m };
}

async function admin(request, env, url) {
  const db = env.BIRTHDAYS_DB;
  const id = Number(url.pathname.split('/').pop());
  const list = async () => json({ people: (await db.prepare('SELECT id, name, team, d, m, source, submitted_by, updated_at FROM people ORDER BY name').all()).results });
  try {
    if (request.method === 'GET') return list();
    if (request.method === 'DELETE' && id) { await db.prepare('DELETE FROM people WHERE id = ?').bind(id).run(); return list(); }
    let b; try { b = await request.json(); } catch { return json({ error: 'Неверный запрос' }, 400); }
    const v = clean(b, false);
    if (v.error) return json(v, 400);
    if (request.method === 'POST') {
      await db.prepare("INSERT INTO people (name, team, d, m, source, updated_at) VALUES (?, ?, ?, ?, 'admin', ?)").bind(v.name, v.team, v.d, v.m, Date.now()).run();
      return list();
    }
    if (request.method === 'PUT' && id) {
      await db.prepare('UPDATE people SET name = ?, team = ?, d = ?, m = ?, updated_at = ? WHERE id = ?').bind(v.name, v.team, v.d, v.m, Date.now(), id).run();
      return list();
    }
    return json({ error: 'Не найдено' }, 404);
  } catch (e) {
    if (/UNIQUE/.test(String(e?.message))) return json({ error: 'Такое имя уже есть' }, 409);
    throw e;
  }
}

// ---------- страницы ----------

function signInPage() {
  return page('Дни рождения маркетологов', 'Вход только для сотрудников Uzum по рабочему аккаунту Google.', 200, false, true);
}

function page(title, text, status, retry, button) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title>
<style>@font-face{font-family:"DOT Spektra Tekst Mod";src:url(/birthdays/fonts/SpektraMod-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(70% 90% at 70% 40%,#6a14c4,#4e0b95 60%,#3a0476);color:#fff;font:500 17px/1.45 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:24px;text-align:center}
h1{font:700 clamp(36px,7vw,56px)/.95 "DOT Spektra Tekst Mod","Arial Narrow",Impact,sans-serif;text-transform:uppercase;margin:0 0 14px}
p{margin:0 auto 28px;max-width:34ch;color:rgba(255,255,255,.8)}a{display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 24px;border-radius:12px;background:#fff;color:#010101;text-decoration:none;font-weight:600}
a:focus-visible{outline:2px solid #fff;outline-offset:3px}</style></head><body><main>
<h1>${esc(title)}</h1><p>${esc(text)}</p>${button || retry ? `<a href="${BASE}/auth/login"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2.1 5-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.1z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.6-3.9-12.3-9.1H4.4v5.7C8 41.1 15.4 46 24 46z"/><path fill="#FBBC05" d="M11.7 28.1c-.4-1.3-.7-2.7-.7-4.1s.3-2.8.7-4.1v-5.7H4.4C2.9 17.2 2 20.5 2 24s.9 6.8 2.4 9.8l7.3-5.7z"/><path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.4 2 8 6.9 4.4 14.2l7.3 5.7c1.7-5.2 6.6-9.1 12.3-9.1z"/></svg>Войти через Google</a>` : ''}
</main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...SEC } });
}

// ---------- мелочи ----------

function skey(env) { return env.BIRTHDAYS_SESSION_SECRET || 'birthdays-session:' + env.GOOGLE_CLIENT_SECRET; }

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...SEC } });
}
function redirect(to, cookies) {
  const h = new Headers({ Location: to, ...SEC });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers: h });
}
function cookie(name, value, maxAge, path = BASE) {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
function getCookie(request, name) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? m[1] : '';
}
function rnd() {
  const a = new Uint8Array(24); crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function b64u(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function ub64(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function decodeJwt(t) {
  try { return JSON.parse(ub64(String(t).split('.')[1])); } catch { return null; }
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  let bin = ''; for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function timingSafe(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
