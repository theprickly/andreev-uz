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

## Сделано 29.11 (ветка ubweb, на прод не выкачено)
- Новая шапка сама уходит в бургер, если пункты не влезают (узбекский не помещался уже на 1440, русский — на 1200–1280): `site.js` ставит `.u-hd--compact`.
- Из подвала убран счётчик www.uz с id банка: он слал фальшивые визиты «uzumbank.uz/ru/» при каждом открытии редактора и черновика.
- Новая шапка: переводы кнопки («Ilovani yuklab olish» / «Download the app»), короткой подписи и «Меню».
- `site/chrome.css` (стили старой шапки и подвала с uzumbank.uz) ограничен `.uz-app`: его `* { font-family: Rubik-Regular }` протекал на всю страницу, и текст кнопок, вопросов FAQ и чипов был набран Rubik вместо TT Uzum. Скрипт переписывания селекторов одноразовый, при обновлении chrome.css из оригинала область нужно добавить снова.
- Автопрогон (Playwright): шаблоны, 42 блока, 90 вариантов × RU/UZ/EN × 1440/768/375 — без ошибок консоли, битых картинок и горизонтального скролла.

## Иконки (30.11)
- `ubweb/site/icons/`: favicon.ico (16 — упрощённый знак U без надписи, 32 и 48 — как исходник), icon.svg (исходник),
  apple-touch-icon.png 180 (без скругления), icon-192/512.png (any), icon-maskable-512.png (знак ×0.92 под безопасную зону).
- Конструктор: ссылки в index.html и review.html, `ubweb/manifest.webmanifest` (crossorigin=use-credentials — из-за пароля).
- Выгрузка: ссылки в <head> каждой страницы, файлы в assets/icons/ и favicon.ico в корне архива.

## Проверка
Локально: `.dev.vars` с `UBWEB_AUTH_SHA256=<sha256 от «логин:пароль»>` (файл в .gitignore), `npx wrangler dev`, открыть /ubweb/ (логин/пароль), собрать страницу из нескольких блоков,
выгрузить сайт и открыть его; в консоли нет ошибок. Деплой — пуш в `main`.
