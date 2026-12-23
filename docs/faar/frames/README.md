# Кадри з відео FaaR

<!-- SPDX-License-Identifier: LicenseRef-VOLNOSTI -->

Джерело: YouTube, `NFxDcsCMMnM` — «Natural tuning system, 432 Hz & harmonic overtones vs 440 Hz», канал ФAAR. Права на кадри належать ФAAR, тому самих зображень у репозиторії немає: тут записано, де їх подивитися і як переконатися, що це ті самі кадри.

Вони є **доказами до** [`docs/FAAR_VIDEO_ANALYSIS.md`](../../FAAR_VIDEO_ANALYSIS.md). Назви в першій колонці вжито в аналізі.

| Кадр | Що на ньому | Адреса | SHA-256 |
| --- | --- | --- | --- |
| `poster.jpg` | обкладинка 1280×720 з таблицею інтервалів і смугою частот | [maxresdefault.jpg](https://i.ytimg.com/vi/NFxDcsCMMnM/maxresdefault.jpg) | `0c0a375e68fafab85252bc8780924dde2b62731ef37acdad1465267eb44ea4ff` |
| `t25.jpg` | близько 25 % тривалості (≈2:28) | [maxres1.jpg](https://i.ytimg.com/vi/NFxDcsCMMnM/maxres1.jpg) | `9eb791a53183b370a1a64a4ce3991350e69dc770b9c6f0a03d4254593f349752` |
| `t50.jpg` | близько 50 % (≈4:57) | [maxres2.jpg](https://i.ytimg.com/vi/NFxDcsCMMnM/maxres2.jpg) | `a96a86974e3ae28f765dcf423fb66b2aab70652419bf1c172b2ca8ab24deb447` |
| `t75.jpg` | близько 75 % (≈7:25) | [maxres3.jpg](https://i.ytimg.com/vi/NFxDcsCMMnM/maxres3.jpg) | `c80a73dc5914cdef6bc59f06ed4addcbcbe5e305a601e486124ae2ffb0e78314` |
| російська версія | обкладинка `2T1Y0a09CtM` | [maxresdefault.jpg](https://i.ytimg.com/vi/2T1Y0a09CtM/maxresdefault.jpg) | `f6a97815fd8ee56ba1229e356eea4e755d13c174ce7c119ad3c42054e3cb6bd6` |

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
