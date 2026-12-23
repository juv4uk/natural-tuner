# Кадри з відео FaaR

<!-- SPDX-License-Identifier: LicenseRef-VOLNOSTI -->

Джерело: YouTube, `NFxDcsCMMnM` — «Natural tuning system, 432 Hz & harmonic overtones vs 440 Hz», канал ФAAR. Права на кадри належать ФAAR; ВОЛЬНОСТІ стосуються лише тексту цього опису.

Ці файли — **докази до** [`docs/FAAR_VIDEO_ANALYSIS.md`](../../FAAR_VIDEO_ANALYSIS.md), а не ілюстрації. Кожен узятий із сервера зображень YouTube (`i.ytimg.com`), який віддає кадри без підпису, на відміну від відеопотоку.

| Файл | Що це | Звідки |
| --- | --- | --- |
| `poster.jpg` | кадр-постер 1280×720 | `i.ytimg.com/vi/NFxDcsCMMnM/maxresdefault.jpg` |
| `table-crop.png` | 5× збільшення верхньої частини таблиці інтервалів із постера | вирізано з `poster.jpg` |
| `table-tail.png` | 6× збільшення нижньої частини тієї ж таблиці | вирізано з `poster.jpg` |
| `freq-strip.png` | 2× збільшення смуги частот під багатокутниками | вирізано з `poster.jpg` |
| `t25.jpg` | кадр близько 25 % тривалості (≈2:28) | `i.ytimg.com/vi/NFxDcsCMMnM/maxres1.jpg` |
| `t50.jpg` | кадр близько 50 % (≈4:57) | `.../maxres2.jpg` |
| `t75.jpg` | кадр близько 75 % (≈7:25) | `.../maxres3.jpg` |

## Чому саме ці кадри

Повне відео звідси завантажити не можна: потік іде з `googlevideo.com`, який закритий політикою виходу, а «storyboard»-аркуші (`i.ytimg.com/sb/...`) вимагають підпису й віддають 403.

Тому використано те, що доступне без підпису: постер і три авторозмічені кадри, які YouTube сам робить на 25 %, 50 % і 75 % тривалості. Це **не** «скриншоти важливих місць за вибором»: вибір зробив YouTube, а не ми, і це чесно сказано в документі.

## Чого ці кадри не доводять

- Що таблиця на екрані **в момент лекції** така сама, як на постері. Постер — один кадр.
- У який момент відео з'являється таблиця.
- Що чутно в ці моменти: звуку тут немає.

## Як відтворити

```sh
curl -sL -o poster.jpg  https://i.ytimg.com/vi/NFxDcsCMMnM/maxresdefault.jpg
curl -sL -o t25.jpg     https://i.ytimg.com/vi/NFxDcsCMMnM/maxres1.jpg
curl -sL -o t50.jpg     https://i.ytimg.com/vi/NFxDcsCMMnM/maxres2.jpg
curl -sL -o t75.jpg     https://i.ytimg.com/vi/NFxDcsCMMnM/maxres3.jpg
```
