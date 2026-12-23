#!/usr/bin/env python3
"""Добавляет отчёт ЦБ в cards.json.

Нужен xlrd (pip install xlrd). Запуск:
  python3 tools/cards/update.py <id страницы cbu.uz> <дата публикации ГГГГ-ММ-ДД>
Если отчёта нет в русском разделе, id из английского: en/3966843
Отчёты: https://cbu.uz/ru/statistics/paysistem/?year=2026&month=12&set_filter=Y
Отчётная дата берётся из шапки листа: имена файлов у ЦБ бывают ошибочными.
"""
import datetime, hashlib, json, pathlib, re, subprocess, sys
import xlrd

DATA = pathlib.Path(__file__).parent / 'cards.json'
LANGS = {
    'ru': ('ПК-АТМ-ТЕРМ-ОБОРОТ РУС', 'Количество банковских карт в обращении', r'состоянию на\s+(\d+) (\S+) (\d{4})',
           'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split()),
    'en': ('BC-ATM-TERM-TURNOVER Eng', 'Number of bank cards issued into circulation', r'as of\s+(\d+) (\S+) (\d{4})',
           'January February March April May June July August September October November December'.split()),
}
EXTRA = {'абб давр-банк': 'davr'}  # варианты названий, которых нет в прошлых отчётах
SKIP = {'гуп узинкассация', 'платежные организации', 'sue uzincashment', 'payment organizations'}


def get(url):
    return subprocess.run(['curl', '-fsSL', '-m', '60', url], check=True, capture_output=True).stdout


def main(page_id, published):
    datetime.date.fromisoformat(published)
    data = json.loads(DATA.read_text())
    lang, _, num = page_id.rpartition('/')
    lang = lang or 'ru'
    SHEET, column, date_re, months = LANGS[lang]
    page = f'https://cbu.uz/{lang}/statistics/paysistem/{num}/'
    links = set(re.findall(r'/upload/[^"]*\.xlsx?', get(page).decode('utf-8', 'ignore')))
    if len(links) != 1:
        sys.exit(f'Ожидался один файл, найдено: {links}')
    url = 'https://cbu.uz' + links.pop()
    blob = get(url)
    sheet = xlrd.open_workbook(file_contents=blob).sheet_by_name(SHEET)

    head = ' '.join(str(v) for v in sheet.row_values(0))
    day, month, year = re.search(date_re, head).groups()
    date = f'{year}-{months.index(month) + 1:02d}-{int(day):02d}'

    ids = {b['name_en'].lower(): b['id'] for b in data['banks']} | {r['sourceName'].lower(): r['bankId'] for s in data['slices'] for r in s['rows']} | EXTRA
    rows, excluded, total = [], [], None
    for i in range(4, sheet.nrows):
        name = re.sub(r'\s+', ' ', str(sheet.cell_value(i, 1))).strip()
        cards = sheet.cell_value(i, 2)
        if sheet.cell_value(i, 0) in ('Всего', 'Total'):
            total = int(cards)
        elif name.lower() in SKIP:
            excluded.append(name)
        elif name.lower() not in ids:
            sys.exit(f'Неизвестный банк: {name!r}. Добавьте в EXTRA или banks.')
        else:
            if cards != '' and cards != int(cards):
                sys.exit(f'Дробное число карт: {name} {cards}')
            rows.append({'bankId': ids[name.lower()], 'sourceName': name,
                         'cards': None if cards == '' else int(cards)})
    rows.sort(key=lambda r: -(r['cards'] or 0))
    got = sum(r['cards'] or 0 for r in rows)
    if got != total or len({r['bankId'] for r in rows}) != len(rows):
        sys.exit(f'Не сходится: сумма {got}, итог ЦБ {total}')

    data['slices'] = sorted([s for s in data['slices'] if s['reportDate'] != date] + [{
        'reportDate': date, 'publicationDate': published, 'publicationUrl': page, 'fileUrl': url,
        'sha256': hashlib.sha256(blob).hexdigest(), 'sheet': SHEET,
        'column': column, 'officialTotal': total, 'rowsSum': got,
        'excludedRows': excluded, 'rows': rows}], key=lambda s: s['reportDate'])
    data['range']['to'] = data['slices'][-1]['reportDate']
    data['gaps'] = [g for g in data['gaps'] if g != date]
    data['generatedAt'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
    print(date, total)


main(*sys.argv[1:])
