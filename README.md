# andreev.uz

Главная страница andreev.uz.

- Хостинг: Cloudflare Workers (static assets), Worker `andreev`
- Деплой: автоматически при пуше в `main`
- Домен: andreev.uz (www → редирект на корень)

## VSplanet Книги — /books/

- `books-src/` — исходник: результат `prepare-release.py` из архива проекта. Новые релизы класть сюда.
- `books/` — **собранный** сайт, который отдаётся по andreev.uz/books/. Руками не править.
- Сборка после любого изменения `books-src/` или `tools/`:

      python3 tools/build-vsplanet.py                                  # → books/
      python3 tools/check.py books https://andreev.uz/books/           # автопроверки
      python3 tools/build-vsplanet.py --vsplanet ../out/site           # пакет для books.vsplanet.net

  Подробности — `tools/README.md`. Нужны Python-пакеты pillow, fonttools, brotli (`pip install pillow fonttools brotli`).
- Старые адреса `/eddie/`, `/hart/`… — 301 на `/books/…` в `worker.js` (`LEGACY_BOOK`, пути в `run_worker_first`). `_redirects` не подошёл: на проде правило-исключение для `sw.js` не срабатывало. В старых папках остались только `sw.js`: они снимают старые service worker-ы у читателей и отдаются как есть (200).

## Перенос подкаста MAVE → Internet Archive — /mave/

- `mave/index.html` — интерфейс: читает RSS, ведёт очередь выпусков, хранит прогресс в localStorage браузера.
- `worker.js` — Worker-обработчик только для `/mave/api/*` (`run_worker_first`), всё остальное — статика как раньше.
  Перекачивает выпуск потоком `api.mave.digital` → `s3.us.archive.org`; источники ограничены `*.mave.digital`, ключи IA не сохраняются.
- Перенос идёт, пока открыта вкладка andreev.uz/mave/.

## Конструктор страниц Uzum Bank — /ubweb/

- `ubweb/` — статическое приложение без сборки: `index.html`, `app.js`, `blocks.js`, `chrome.js`, `icons.js`, `app.css` и `site/` (CSS, JS, шрифты и картинки, которые попадают в выгружаемый сайт).
- Проекты хранятся в браузере (IndexedDB), сервер не нужен. Закрыт от поисковиков (`X-Robots-Tag: noindex`).
- Закрыт паролем (HTTP Basic) в `worker.js`: в коде хранится только SHA-256 от «логин:пароль». Сменить пароль — секрет `UBWEB_AUTH_SHA256` у Worker (`printf 'логин:пароль' | sha256sum`).
- Ревью блоков дизайнерами: `/ubweb/review.html`. Замечания хранятся в Durable Object `UbwebReview` (SQLite, привязка `UBWEB_REVIEW` в `wrangler.jsonc`), API — `/ubweb/api/*` в `worker.js`, за тем же паролем.
- `ubweb2/` — форк конструктора в дизайне арт-директора 2026 (andreev.uz/ubweb2/, тот же пароль). Подробности — `ubweb2/PROJECT_HANDOFF.md`.
- `ubweb-shared/` — файлы, одинаковые у обоих конструкторов (`review.*`, `app.css`, `chrome.js`, `icons.js`, `site/chrome.css`, шрифты, иконки, общие картинки `site/lib/`). Адреса прежние: если файла нет в `ubweb/` или `ubweb2/`, `worker.js` отдаёт его из `ubweb-shared/` (`UBWEB_ALIAS` — один файл под двумя именами, например `site/chrome/DOTSpektraTekst-Medium.woff2` = `site/fonts/…`). Напрямую `/ubweb-shared/` отвечает 404. Файл, который должен отличаться в одном из конструкторов, просто кладите в его папку — он важнее общего.

## Неразлучник — /nerazluchnik/

- `nerazluchnik/index.html` — один файл без зависимостей: расставляет неразрывные пробелы в текстах лендингов (RU, UZ, EN). Работает и локально, открытым из файла.
- Иконки: `apple-touch-icon.png`, `favicon.ico`; favicon SVG встроен в страницу.
- Закрыт от поисковиков: `X-Robots-Tag: noindex` в `_headers` и `<meta name="robots">` на странице. В /projects/ не добавлен.

## Дни рождения маркетинга Uzum Bank — /birthdays/

- `birthdays/` — страница календаря (`index.html`), админка (`admin/`), шрифты и картинка. Данных о людях в репозитории нет.
- `birthdays-worker.js` — вход через Google только для `@uzum.com`, API и админка. Подключён в `worker.js`, пути в `run_worker_first`.
- Данные — в D1 `birthdays` (привязка `BIRTHDAYS_DB`, таблица `people`).
- Секреты у Worker (тип Secret, чтобы деплой их не затирал): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BIRTHDAYS_ADMINS` (почты админов через запятую); `BIRTHDAYS_SESSION_SECRET` — необязательно (почты админов через запятую).
- Google OAuth client: тип Web application, redirect URI `https://andreev.uz/birthdays/auth/callback`.

## cards.andreev.uz

Отдельный статический Worker `uz-cards`. В `tools/cards/site/` лежит собранный сайт (снимок с продакшена, исходников фронтенда в репозитории нет), данные — `tools/cards/cards.json`, их отдаёт `worker.js`. JS и CSS тоже вшиты в `worker.js`: загрузка новых файлов статики из облачной сессии падает с 401. По той же причине изменённый HTML из облака не выложить.

1. Добавить отчёт ЦБ: `python3 tools/cards/update.py <id страницы cbu.uz> <дата публикации>`. Если отчёта нет в русском разделе ЦБ, берите английский: `en/<id>`.
2. Выложить: `cd tools/cards && npx wrangler deploy`.

Исходников нет, поэтому правки внесены прямо в собранные `site/assets/main-*.js` и `main-*.css`. Резким скачком считается изменение за месяц от 20 % и от 50 000 карт (`isJump`).
