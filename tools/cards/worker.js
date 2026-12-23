// Из статики (site/) Cloudflare отдаёт только HTML, сюда доходят остальные пути.
// Данные, JS и CSS вшиты в Worker: облачные сессии Claude Code не могут загружать
// новые файлы статики (прокси подменяет временный ключ загрузки), а код — могут.
// Поэтому же site/assets исключён в site/.assetsignore.
import data from './cards.json';
import js from './site/assets/main-DPEu0pcE.js';
import css from './site/assets/main-BAQFGPyC.css';

const FILES = {
  '/data/cards.json': ['application/json', JSON.stringify(data)],
  '/assets/main-DPEu0pcE.js': ['text/javascript; charset=utf-8', js],
  '/assets/main-BAQFGPyC.css': ['text/css; charset=utf-8', css],
};
const etags = {};

async function etagOf(path, body) {
  if (!etags[path]) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body)));
    etags[path] = `W/"${[...hash.slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('')}"`;
  }
  return etags[path];
}

export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (!Object.hasOwn(FILES, path)) return new Response(null, { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const [type, body] = FILES[path];
    const etag = await etagOf(path, body);
    const headers = { 'Content-Type': type, 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: etag };
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : body, { headers });
  },
};
