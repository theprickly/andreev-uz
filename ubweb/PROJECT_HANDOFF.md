# Конструктор страниц Uzum Bank (/ubweb/) — handoff

Ветка: `ubweb`. Папка: `ubweb/` + обработчики `/ubweb/*` в `worker.js`.

## Состояние на 29.11.2026
- Прод = `main`, коммит `3b6c6ca` (24.11): воркер `andreev` обновлён в то же время. После 24.11 изменений нет.
- andreev.uz/ubweb/ закрыт HTTP Basic (секрет `UBWEB_AUTH_SHA256`), `X-Robots-Tag: noindex`.
- Ревью блоков: /ubweb/review.html, замечания в Durable Object `UbwebReview` (API `/ubweb/api/*`).
- Статика без сборки: `app.js`, `blocks.js` (~50 блоков), `chrome.js`, `icons.js` (минифицированы), `app.css`,
  `site/` — CSS/JS/шрифты TT Uzum для выгружаемого сайта. Проекты пользователей — в IndexedDB браузера.

## Связанные материалы
- Docs «Как собирать сайты в дизайн-системе Uzum Bank» https://claude.ai/artifact/1ZshpEjzNJw2rh26VNJcbu
- Design «Uzum Bank — редизайн по гайду: главная, Apple Pay, карта» https://claude.ai/artifact/V7rqVhCkHkde8fVXQ96Bdp
- Демо-артефакт «Конструктор страниц Uzum Bank» https://claude.ai/artifact/SbWrY9Ucewhh2AcZB2YYRB

## Следующий шаг
На 29.11 ревью пустое (`GET /ubweb/api/review` → `{"comments":[],"status":[]}`): дизайнеры не оставили замечаний.
Варианты: позвать дизайнеров в /ubweb/review.html или самим проверить блоки по гайду (Docs выше), прогнав их через Playwright на 1440/768/375.
Пароль: если `uzum/uzum123` не подходит, проверить секрет `UBWEB_AUTH_SHA256` у Worker `andreev` (хеш в коде — другой пароль).

## Проверка
Локально: `npx wrangler dev`, открыть /ubweb/ (логин/пароль), собрать страницу из нескольких блоков,
выгрузить сайт и открыть его; в консоли нет ошибок. Деплой — пуш в `main`.
