<!-- SPDX-License-Identifier: LicenseRef-VOLNOSTI -->

# Чужі матеріали в Natural Tuner

Natural Tuner — авторська робота AHAPXICT під [ВОЛЬНОСТЯМИ](LICENSE). Тут поіменно названо те, що створили інші люди. У цих матеріалів свої автори й свої умови, ВОЛЬНОСТІ на них не поширюються.

Походження всіх 488 файлів репозиторію перевірено 23.12.2026 на коміті `d9dcdb94`.

## Відео, на які спираються дослідження

Кадрів із чужих відео в репозиторії немає, документи ведуть до самих відео:

- [Natural tuning system, 432 Hz & harmonic overtones vs 440 Hz](https://www.youtube.com/watch?v=NFxDcsCMMnM) і [його російська версія](https://www.youtube.com/watch?v=2T1Y0a09CtM) — ФAAR;
- [I made the BIGGEST PVC overtone flutes](https://www.youtube.com/watch?v=W3N6icHfyzs) — Nicolas Bras;
- [Alto Bamboo Sax](https://www.youtube.com/watch?v=7xunROlYji4) — Erik The Flutemaker.

## Android-обгортка

| Файли | Що це | Автор і умови |
| :--- | :--- | :--- |
| 26 незмінених файлів у `android/`, зокрема 11 заставок `splash.png` із логотипом Capacitor, і 4 файли зі змінами проєкту: `app/build.gradle`, `AndroidManifest.xml`, `strings.xml`, `styles.xml` | шаблон застосунку [Capacitor 9.0.0](https://github.com/ionic-team/capacitor/tree/9.0.0/android-template) | Drifty Co., [MIT](LICENSES/MIT-Capacitor.txt) |
| `android/app/capacitor.build.gradle`, `android/capacitor.settings.gradle` | файли, які створює Capacitor CLI | Drifty Co., [MIT](LICENSES/MIT-Capacitor.txt) |
| `android/gradlew`, `android/gradlew.bat`, `android/gradle/wrapper/` | Gradle Wrapper | автори Gradle, [Apache-2.0](LICENSES/Apache-2.0.txt) |

## Методи, джерела, шрифти й пакети

- Методи визначення висоти звуку опубліковано в наукових працях: YIN — de Cheveigné і Kawahara, 2002; MPM — McLeod і Wyvill, 2005. Код у `src/audio/yin.ts` і `src/audio/mpm.ts` належить цьому проєкту.
- `docs/data/nat-tuning-table.csv` надав власник проєкту. Її дванадцять відношень ті самі, що в таблиці на екрані відео ФAAR.
- `docs/data/shruti-22.csv` складено в проєкті за джерелами, названими в самому файлі.
- У `docs/AKUSTYKA-OTVORIV-25MM.pdf` вбудовано літери шрифтів DejaVu, Noto Serif і OpenSymbol; шрифти зберігають власні ліцензії.
- npm-пакети в репозиторії не лежать; їхні версії та ліцензії записано в `package-lock.json`.
