// Статику (site/) отдаёт Cloudflare, сюда доходят только пути без файла.
// Данные вшиты в Worker: облачные сессии Claude Code не могут загружать новые
// файлы статики (прокси подменяет временный ключ загрузки), а код — могут.
import data from './cards.json';

const body = JSON.stringify(data);
const etag = `W/"${data.generatedAt}"`;

export default {
  fetch(request) {
    if (new URL(request.url).pathname !== '/data/cards.json') return new Response(null, { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: etag };
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : body, { headers });
  },
};
