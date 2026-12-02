# Довідник: система 22 шруті та стрій бансурі / саксофон-бансурі

**Призначення.** Структурований довідник для побудови профілю індійської класичної інтонації у браузерному тюнері з чистим строєм (just intonation). Кожне твердження супроводжується джерелом: автор, праця, рік, URL або сторінка. Розбіжності між джерелами позначені явно.

**Три рівні, які треба розрізняти (і які в документі розрізняються послідовно):**

1. **Засвідчене в трактатах** — те, що текст справді каже (часто це лише кількість і порядок, без числових величин).
2. **Реконструкція новітніх авторів** — числові значення, приписані трактатам у XX–XXI століттях.
3. **Те, що виконують практики** — виміряні висоти в записах.

Змішування цих рівнів — головне джерело помилок у «традиційних» таблицях шруті.

**Умовні позначення.** Ратіо подаються як дроби від Sa = 1/1. Центи обчислені як 1200·log₂(ratio) і округлені до 0,1. IAST для санскритських термінів. `Sa Re Ga Ma Pa Dha Ni` — назви ступенів; `sa re ga ma pa dha ni` (малі) — komal/нижня форма; `Ma^` — tīvra Ma.

---

## 1. Двадцять дві шруті: що кожне джерело дає насправді

### 1.1 Bharata, *Nāṭyaśāstra* (прибл. II ст. до н.е. – III ст. н.е.)

**Що дано:**
- Число 22 і розподіл шруті між сімома сварами в кожній грамі: ṣaḍja-grāma — **4-3-2-4-4-3-2**; madhyama-grāma — **4-3-2-4-3-4-2**. Сума в обох — 22. (Komaragiri, «On the Tenability of the Ancient Śruti Scheme…», Music Academy 2010, розд. 1; http://www.madhumohan.com/Articles/Music%20Academy%202010%20Paper.pdf)
- Експеримент із двома vīṇā (achalā/chalā) як метод порівняння на слух. (Komaragiri 2010, там само; Bel, «A Mathematical Discussion of the Ancient Theory of Scales According to Nāṭyaśāstra», 1984/2020, https://bolprocessor.org/wp-content/uploads/Bharata-paper.pdf)
- Три кількісні обмеження: Pa ма-грами на одну шруті нижче за Pa ṣaḍja-грами (NS XXVIII.24); P₂ лежить за 13 шруті від S; M — за 9 шруті від S; інтервали в 13 і 9 шруті названо *saṃvādin* (консонантними) (NS XXVIII.22). (Bel 2020, розд. «Intervals»)

**Що НЕ дано:** жодного ратіо і жодної довжини струни для окремих шруті. Bel формулює це прямо: «Nowhere in the text are the sizes of these shruti-s defined with the aid of integer ratios or lengths of vibrating strings, etc.» (Bel 2020, розд. «Intervals»)

**Наслідок.** 22 шруті у Bharata — це *топологія* (порядок і кількість кроків), а не таблиця частот. Bel: «There are infinitely equally valid interpretations of the ancient theory». (Bel 2020, «Introduction»)

### 1.2 Śārṅgadeva, *Saṅgītaratnākara* (прибл. 1210–1247)

**Що дано:** повний перелік 22 назв, розподілених 4-3-2-4-4-3-2:

| Свара | Шруті (назви) |
|---|---|
| Sa | tīvrā, kumudvatī, mandā, chandovatī |
| Re | dayāvatī, rañjanī, raktikā |
| Ga | raudrī, krodhā |
| Ma | vajrikā, prasāriṇī, prīti, mārjanī |
| Pa | kṣiti, raktā, sandīpanī, ālāpinī |
| Dha | madantī, rohiṇī, ramyā |
| Ni | ugrā, kṣobhiṇī |

Джерело переліку: Sangeet Yatra, «Other tunings» (https://bikashacharya.com/sangeet-yatra/theory/other-tunings.html), з посиланням на SR; назви також у Vidwans, «The Doctrine of Shruti in Indian Music» (https://www.computationalmusic.com/research-publications/The-Doctrine-of-Shruti-in-Indian-Music.pdf).

**Що дано понад назви:** Śārṅgadeva визначає шруті як «aurally recognizable difference in pitch» і дає кожній назву; це, за Vidwans, «technical information», а не вимірювання. (Vidwans, там само, з посиланням на Śārṅgadeva, с. 56–57)

**Що НЕ дано:** ратіо для окремих шруті. Пізніші автори приписують їм ратіо — це реконструкція, а не текст. Sangeet Yatra формулює це точно: «Later writers attach ratios to some of these. He is naming the moves. The ratios are their reading.»

**Важливо для кодування:** сам перелік назв не є стабільним між джерелами. Daniélou прив'язує *chandovatī* до Sa (0 центів), а *tīvrā* — до ≈1018 центів; у Śārṅgadeva *tīvrā* — перша шруті Sa, а *chandovatī* — четверта. Див. 1.5 і 1.8.

### 1.3 Ahobala, *Saṅgītapārijāta* (прибл. 1665)

**Що дано:** перший відомий текст, який прямо стверджує, що на половині довжини відкритої струни виникає dviguṇa ṣaḍja. Далі — позиції семи śuddha-svara як довжини струни. (R. N. Iyengar, «Concept of Śruti, Svara and Rāga of Classical Music in Sanskrit Texts», *Indian Journal of History of Science* 53(2), 2018, цитуючи SP вв. 314–318; https://insa.nic.in/writereaddata/UpLoadedFiles/IJHS/Vol53_2_2018__Art01.pdf)

Позиції ладів для середнього регістру, у частках повної довжини струни:

| Свара | Довжина струни | Обернене → ратіо | Центи |
|---|---|---|---|
| Sa | 1 | 1/1 | 0,0 |
| Re | 8/9 | 9/8 | 203,9 |
| Ga | 5/6 | 6/5 | 315,6 |
| Ma | 3/4 | 4/3 | 498,0 |
| Pa | 2/3 | 3/2 | 702,0 |
| Dha | 7/12 | 12/7 | 933,1 |
| Ni | 5/9 | 9/5 | 1017,6 |
| tāra Sa | 1/2 | 2/1 | 1200,0 |

(Iyengar 2018, там само: «the above values indicate the śuddha svara scale of Ahobala to be (1, 9/8, 6/5, 4/3, 3/2, 12/7, 9/5, 2)»)

**Що НЕ дано:** Ahobala не дає ратіо — він дає *довжини*. Перетворення в ратіо — арифметика коментаторів (Iyengar робить її явно).

**Джерела розходяться — Dha у Ahobala.** Арифметика Iyengar дає для Dhaivata **12/7 = 933,1 цента** — септімальна (7-лімітна) величина, якої немає в жодній таблиці 22 шруті. Популярні перекази дають для Ahobala Dha = 8/5 (813,7) або 5/3 (884,4). Наприклад, Sangeet Yatra (там само) перелічує «Śuddha Dhaivata 8/5, 813.7 ¢». Уривок SP, наведений Iyengar, не дозволяє розв'язати це без оригінального рукопису (Gondhalekar, 1897). **Для профілю не використовувати Dha Ahobala без перевірки за виданням.**

**Окремо:** Ahobala також дає «22-śruti positions of unequal pitch intervals along with their traditional names», але Iyengar їх не табулює; «details of which can be read in the original».

### 1.4 Реконструкція «решітки 81/80» — домінантна сучасна

Це та таблиця, яку майже завжди мають на увазі під «22 шруті» сьогодні. Вона має три розміри кроку:

| Крок | Ратіо | Центи | Назва |
|---|---|---|---|
| pramāṇa śruti | 81/80 | 21,5 | «вимірювальний» |
| nyūna śruti | 25/24 | 70,7 | «недостатній» |
| pūrṇa śruti | 256/243 | 90,2 | «повний» |

Джерела для трійки: «Tones and Intervals of Hindu Classical Music» (University of Nebraska Studies, https://digitalcommons.unl.edu/cgi/viewcontent.cgi?article=1041&context=univstudiespapers); Plainsound, «Classical Indian Tuning System» (https://www.plainsound.org/pdfs/srutis.pdf); Bel, «Just Intonation in Ancient Indian Theory» (https://bolprocessor.org/wp-content/uploads/intonation-juste-inde-en.pdf).

**Повна таблиця (версія Oke / Thakur):**

| № | Свара-позиція | Ратіо | Центи |
|---|---|---|---|
| 1 | Sa | 1/1 | 0,0 |
| 2 | re (нижня komal Re) | 256/243 | 90,2 |
| 3 | re (верхня komal Re) | 16/15 | 111,7 |
| 4 | Re (нижня śuddha Re) | 10/9 | 182,4 |
| 5 | Re (верхня śuddha Re) | 9/8 | 203,9 |
| 6 | ga (нижня komal Ga) | 32/27 | 294,1 |
| 7 | ga (верхня komal Ga) | 6/5 | 315,6 |
| 8 | Ga (нижня śuddha Ga) | 5/4 | 386,3 |
| 9 | Ga (верхня śuddha Ga) | 81/64 | 407,8 |
| 10 | Ma (нижня śuddha Ma) | 4/3 | 498,0 |
| 11 | Ma (верхня śuddha Ma) | 27/20 | 519,6 |
| 12 | ma^ (нижня tīvra Ma) | 45/32 | 590,2 |
| 13 | ma^ (верхня tīvra Ma) | 729/512 | 611,7 |
| 14 | Pa | 3/2 | 702,0 |
| 15 | dha (нижня komal Dha) | 128/81 | 792,2 |
| 16 | dha (верхня komal Dha) | 8/5 | 813,7 |
| 17 | Dha (нижня śuddha Dha) | 5/3 | 884,4 |
| 18 | Dha (верхня śuddha Dha) | 27/16 | 905,9 |
| 19 | ni (нижня komal Ni) | 16/9 | 996,1 |
| 20 | ni (верхня komal Ni) | 9/5 | 1017,6 |
| 21 | Ni (нижня śuddha Ni) | 15/8 | 1088,3 |
| 22 | Ni (верхня śuddha Ni) | 243/128 | 1109,8 |

Атрибуція та джерела:
- **Vidyadhar Oke**, 22-Shruti-Harmonium (патент; дослідницька програма з ~1990-х, публікації на https://22shruti.com). Точний перелік ратіо Oke відтворений у списку розсилки Yahoo Tuning Groups як файл `.scl` «Bahratamuni22Shrutis» (https://yahootuninggroupsultimatebackup.github.io/tuning/topicId_74961.html): 1/1, 256/243, 16/15, 10/9, 9/8, 32/27, 6/5, 5/4, 81/64, 4/3, 27/20, 45/32, 729/512, 3/2, 128/81, 8/5, 5/3, 27/16, 16/9, 9/5, 15/8, 243/128. Oke описує кроки у відсотках: 5,35 %, 6,66 %, 11,11 %, 12,5 % (https://22shruti.com/research_topic_49.asp) — тобто 256/243, 16/15, 10/9, 9/8.
- **Dinesh S. Thakur**, «The Notion of Twenty-Two Shrutis», *Resonance* 20(6), 2015, с. 515–531 (https://www.ias.ac.in/article/fulltext/reso/020/06/0515-0531). Таблиця ідентична, але позиція 13 = **64/45 (609,8)**, а не 729/512.
- **All India Music Conference, Madras, квітень 1929** — ухвалила саме цю систему «на основі квінто-квартових циклів; пари, розділені 81/80», з **45/32 і 64/45** для prati madhyama. (Komaragiri, «Pitch Analysis in Karṇāṭaka Music» — синопсис докторської дисертації, http://www.madhumohan.com/Articles/Synopsis%20of%20Doctoral%20Thesis.pdf)
- **Komaragiri 2010**, Додаток A, таблиця «Commonly Accepted 22 Śruti Values» — та сама, з 64/45.

**Джерела розходяться — позиція 13.** 729/512 (611,7) проти 64/45 (609,8). Різниця 1,96 цента (schisma). Обидві величини циркулюють; 1929 рік і Oke дають різні. Для профілю: обрати одну і зафіксувати вибір у метаданих.

**Внутрішня логіка набору** (чому саме 22): десять рухомих ступенів (Re, Ga, Ma, Dha, Ni у двох формах) отримують по дві позиції з кроком 81/80, плюс незмінні Sa і Pa (achal) — 2 + 2·10 = 22. (Thakur 2015, розд. 2.1; Bel 2020)

### 1.5 Alain Daniélou (1943; *Sémantique musicale*, 3-є вид. 1991)

Daniélou будує значно ширший 5-лімітний набір (у повній формі — 66 шруті), з якого вибирає 22. Його числа не збігаються з решіткою 81/80:

| Позиція (за Daniélou) | Ратіо | Центи |
|---|---|---|
| Sa (chandovatī) | 1/1 | 0,0 |
| — | 81/80 | 21,5 |
| — | 25/24 | 70,7 |
| (dayāvatī) | 256/243 | 90,2 |
| — | 16/15 | 111,7 |
| (rañjanī) | 27/25 | 133,2 |
| (raktikā) | 9/8 | 203,9 |
| (raudrī) | 256/225 | 223,5 |
| — | 75/64 | 274,6 |
| (krodhā) | 32/27 | 294,1 |
| (vajrikā) | 6/5 | 315,6 |
| (prasāriṇī) | 5/4 | 386,3 |
| (prīti) | 81/64 | 407,8 |
| — | 32/25 | 427,4 |
| — | 320/243 | 476,5 |
| (mārjanī) | 4/3 | 498,0 |
| — | 27/20 | 519,6 |
| (kṣiti) | 25/18 | 568,7 |
| — | 45/32 | 590,2 |
| (raktā) | 64/45 | 609,8 |
| — | 36/25 | 631,3 |
| — | 40/27 | 680,4 |
| (sandīpanī) | 243/160 | 723,5 |
| (ālāpinī) | 3/2 | 702,0 |
| (madantī) | 128/81 | 792,2 |
| (rohiṇī) | 8/5 | 813,7 |
| — | 400/243 | 862,9 |
| (ramyā) | 5/3 | 884,4 |
| (ugrā) | 27/16 | 905,9 |
| — | 128/75 | 925,4 |
| — | 225/128 | 976,5 |
| (kṣobhiṇī) | 16/9 | 996,1 |
| (tīvrā) | 9/5 | 1017,6 |
| — | 729/400 | 1039,1 |
| — | 50/27 | 1066,8 |
| (kumudvatī) | 15/8 | 1088,3 |
| (mandā) | 243/128 | 1109,8 |
| — | 48/25 | 1129,3 |
| — | 160/81 | 1178,5 |

Джерело таблиці й центів: Ueli Raz, «22 Shrutis in der indischen Musik / Shruti», розділ 3 (https://www.ueliraz.ch/Sitar/DrittesKapitel.htm), де таблиці прочитані з Daniélou 1991a, с. 31–49, з перерахунком центів автором. Той самий автор прямо зауважує непослідовність Daniélou: «die nichtalterierten Shrutis … sind nicht immer die reinen» — тобто позначені як «звичайні» позиції не завжди є чистими (5-лімітними).

**Про одиницю шруті у Daniélou:** він пропонує вважати нею кому 81/80 (різниця між Pa як верхньою квартою від Ri і Pa як нижньою квартою від Sa). (Kak, «The Idea of 22 Śrutis», https://www.ece.lsu.edu/kak/shruti.pdf) Sundaresan заперечує: одиниця має бути 256/243 (там само).

**Джерела розходяться — назви.** У Daniélou *chandovatī* = Sa (0 ¢), *tīvrā* ≈ 1018 ¢, *kumudvatī* = 1088 ¢, *mandā* = 1110 ¢. У Śārṅgadeva *tīvrā* — перша (Sa), *chandovatī* — четверта. Тобто **прив'язка назв до позицій не є інваріантом традиції**. Raz зазначає, що назви шруті в сучасній музиці вже не збігаються з «оригінальними» Śārṅgadeva.

### 1.6 Рівномірне ділення: 22-EDO

Одна з двох головних класів інтерпретації: 22 шруті рівні за розміром, тобто 22-EDO, крок 1200/22 = **54,5455 цента**. Атрибуція: Te Nijenhuis, *Indian Music: History and Structure*, 1974. (Bel 2020, розд. «Intervals», подає обидві класи: рівномірну за Te Nijenhuis і чисто-інтонаційну за Arnold 1980)

Bel додає, що експерименти зі Shruti Harmonium вказали на реальність «десь між» цими двома.

### 1.7 Сучасна критика самої ідеї таблиці

- **Komaragiri 2010** наводить: «About 250 different values were worked out for the 22 śruti-s by the various authors (Sathyanarayana 1970: 70)».
- **Krishnaswamy**, AES 115-та конвенція, 2003, «On the Twelve Basic Intervals in South Indian Classical Music» (https://ccrma.stanford.edu/~arvindh/cmt/aes11503.pdf) — подає 12 базових інтервалів і зауважує, що для Ri2, Ni2, Ma2 існує по два прийнятні значення навіть у «загальновизнаному» наборі. На супровідній сторінці автор різкіше: ратіо, «typically found in '22-sruthi' tables (which are nonsense)» (https://ccrma.stanford.edu/~arvindh/cmt/JIandPT.html).
- **Rao & van der Meer**, «Shruti in Contemporary Hindustani Music», FRSM 2004, с. 110–121: вимірювання показують, що інтонація не є точковою; «the idea that the number of shrutis is infinite seems to be the only correct description».

### 1.8 Підсумок розбіжностей (обов'язково для метаданих профілю)

| Питання | Позиція A | Позиція B | Джерела |
|---|---|---|---|
| Чи Bharata дає ратіо? | Ні, лише кількість і порядок | Так (шляхом реконструкції) | Bel 2020 / Thakur 2015, Oke |
| Одиниця шруті | 81/80 (21,5 ¢) | 256/243 (90,2 ¢) | Daniélou / Sundaresan (обидва в Kak) |
| Рівність кроків | Рівні (22-EDO, 54,55 ¢) | Нерівні (три розміри) | Te Nijenhuis 1974 / Arnold 1980, Oke |
| Позиція 13 (верхня tīvra Ma) | 729/512 (611,7) | 64/45 (609,8) | Oke / 1929 Conference, Thakur, Komaragiri |
| Прив'язка назв | За Śārṅgadeva | За Daniélou (інша) | Sangeet Yatra / Raz |
| Dha у Ahobala | 12/7 (933,1) | 8/5 (813,7) або 5/3 (884,4) | Iyengar 2018 / Sangeet Yatra та ін. |
| Скільки всього значень існує в літературі | ~250 | — | Sathyanarayana 1970: 70, через Komaragiri |

---

## 2. Які шруті реально є ступенями гами

### 2.1 Від 22 до 12

Сім śuddha-svara плюс п'ять vikṛta форм (komal Re, komal Ga, tīvra Ma, komal Dha, komal Ni) дають **12 svara-sthāna**. Sa і Pa — *achal* (незмінні), komal/tīvra форм не мають. (Thakur 2015, розд. 2.1; «Śrutis», Sangeet Yatra, https://bikashacharya.com/sangeet-yatra/singing/srutis.html)

- **Hindustani:** десять thāṭ (Bhatkhande) будуються з цих 12 позицій.
- **Carnatic:** 12 swarasthana, але з 16 назвами через енгармонічні збіги (Ri3 = Ga2, Da3 = Ni2 тощо), і 72 melakarta як комбінаторна надбудова. (Shruti Carnatic Tuner FAQ, https://kuyil.org/shruti/faq/; NIOS, *Carnatic Music*, кн. 1, https://nios.ac.in/media/documents/Carnatic_Music_243/Carnatic%20Music%20Book1%20(Complete).pdf)

Отже: **22 — це теоретичний резервуар, 12 — робочий алфавіт**. Практика використовує підмножину, і зазвичай лише одну з двох позицій для кожного рухомого ступеня в конкретній рагі.

### 2.2 Стандартний 12-ступеневий 5-лімітний набір

Це той набір, який треба кодувати як основний шар.

| Ступінь | Carnatic назва | Ратіо | Центи | Відхилення від 12-ET |
|---|---|---|---|---|
| Sa | Ṣaḍjam | 1/1 | 0,0 | 0 |
| re (komal Re) | Śuddha Riṣabham (Ri1) | 16/15 | 111,7 | +11,7 |
| Re | Catuḥśruti Riṣabham (Ri2) | 9/8 | 203,9 | +3,9 |
| ga (komal Ga) | Sādhāraṇa Gāndhāram (Ga2) | 6/5 | 315,6 | +15,6 |
| Ga | Antara Gāndhāram (Ga3) | 5/4 | 386,3 | −13,7 |
| Ma | Śuddha Madhyamam (Ma1) | 4/3 | 498,0 | −2,0 |
| Ma^ (tīvra Ma) | Prati Madhyamam (Ma2) | 45/32 | 590,2 | −9,8 |
| Pa | Pañcamam | 3/2 | 702,0 | +2,0 |
| dha (komal Dha) | Śuddha Dhaivatam (Da1) | 8/5 | 813,7 | +13,7 |
| Dha | Catuḥśruti Dhaivatam (Da2) | 5/3 | 884,4 | −15,6 |
| ni (komal Ni) | Kaiśiki Niṣādam (Ni2) | 9/5 | 1017,6 | +17,6 |
| Ni | Kākalī Niṣādam (Ni3) | 15/8 | 1088,3 | −11,7 |

Джерела: Shruti Carnatic Tuner FAQ (наводить саме ці 12 ратіо як «authentic» і зазначає, що альтернативи «figure only in gamakams»); Krishnaswamy, AES 2003, табл. 3 (той самий набір як «JI»).

### 2.3 Альтернативний («піфагорійський») 12-набір

Деякі автори для тих самих 12 позицій беруть піфагорійські значення. Різниця — у 81/80 на кожному русомому ступені:

| Ступінь | Ратіо | Центи |
|---|---|---|
| Sa | 1/1 | 0,0 |
| re | 256/243 | 90,2 |
| Re | 9/8 | 203,9 |
| ga | 32/27 | 294,1 |
| Ga | 5/4 | 386,3 |
| Ma | 4/3 | 498,0 |
| Ma^ | 729/512 | 611,7 |
| Pa | 3/2 | 702,0 |
| dha | 128/81 | 792,2 |
| Dha | 5/3 | 884,4 |
| ni | 16/9 | 996,1 |
| Ni | 15/8 | 1088,3 |

Джерело: Carnatic Corner, «Derivation of the 22 Srutis», табл. IV (https://www.carnaticcorner.com/articles/22_srutis.htm). Krishnaswamy 2003 зауважує, що Ri2, Ni2 і Ma2 мають по два загальновизнані значення — саме ці пари.

**Рекомендація для профілю:** основний шар — 5-лімітний (2.2); піфагорійські варіанти — як *альтернативні позиції* тих самих ступенів, а не як окремі ступені.

### 2.4 Що виміряно в живій практиці (і чому це не таблиця)

Вимірювання MMA (Melodic Movement Analyser, ISTAR, 1980-ті) для раги Toḍī (позиції в центах від Sa):

| Нота | Середнє | Ст. відхилення | Kishori Amonkar |
|---|---|---|---|
| re (komal) | 95 | 4 | 96 |
| ga (komal) | 294 | 4 | 288 |
| Ma^ | 606 | 10 | 594 |
| Pa | 702 | 1 | 702 |
| dha (komal) | 792 | 3 | 792 |
| (dha, нижня октава) | 806 | 3 | 810 |
| Ni | 1107 | 6 | 1110 |

Джерело: Bel, «Raga intonation» (https://bolprocessor.org/raga-intonation/), з посиланням на Bel 1988b, с. 15–16.

Порівняння виконавців (Toḍī, центи):

| Виконавець / джерело | re | ga | Ma^ | Pa | dha | (dha) | Ni |
|---|---|---|---|---|---|---|---|
| Mallikarjun Mansur (вокал) | 88 | 293 | 625 | 701 | 794 | — | — |
| Z. M. Dagar (rudra vīṇā) | 93 | 293 | 600 | 702 | 785 | — | 1108 |
| Faiyaz Khan (вокал) | 90 | 294 | 606 | 702 | — | 810 | 1104 |
| Bismillah Khan (śahnāī) | 99 | 303 | 617 | 705 | — | 805 | 1116 |
| Kishori Amonkar (вокал) | 96 | 288 | 594 | 702 | 792 | 810 | 1110 |
| Asad Ali Khan (rudra vīṇā) | 99 | 290 | 593 | 702 | 795 | 802 | 1105 |
| Bor & van der Meer (shruti harmonium) | 96 | 294 | 606 | 702 | 792 | 804 | 1110 |

Джерело: Bel, «Raga: Conceptual and Experimental Approaches» (англ. перекл.), https://bolprocessor.org/wp-content/uploads/raga-approches-en.pdf

**Висновки, які треба закодувати як поведінку, а не як числа:**
- Розкид між виконавцями — до ~30 центів на Ma^ і до ~15 на інших нотах. (там само)
- «Ati komal» у Darbari — це komal Ga ≈ 294 ¢, а не 316. Але Rao & van der Meer зауважують: якщо śuddha Re у Darbari = 204 ¢, то низька Ga дала б схему 4+1+4 шруті, «which certainly is not warranted by Bharata». (Rao & van der Meer 2004)
- Нота часто є *рухомою ціллю*, а не точкою; у Darbari «andol» між Re і komal Ga повзе до 300 ¢ протягом довгого часу. (Rao & van der Meer 2004, рис. 17–19)
- Висновок Bel: «no particular 'tuning scheme' could be taken for granted on the basis of 'raw' data». (Bel, «Raga intonation»)

**Практичний висновок для тюнера:** профіль має давати 12 цілей з допуском і з *кількома* прийнятними позиціями для re, ga, Ma^, dha, ni; а не 22 рівноправні ступені й не жорсткі ±0 центів.

---

## 3. Бансурі

### 3.1 Шість і сім отворів

- Бансурі — поперечна бамбукова флейта з корком у верхньому кінці, отвором для дуття і 6, 7 (рідко 8) пальцевими отворами. (Lyon Leifer, «About the Bansuri», National Flute Association, https://www.nfaonline.org/docs/default-source/committees-documents/global-flutes-committee/about-the-bansuri.pdf)
- Історично — сопранова флейта до ~14 дюймів, фольклорний інструмент; концертний статус — результат роботи Pannalal Ghosh (1911–1960) у 1930–1950-х. (Leifer, там само; David Philipson, «About the Bansuri», https://davidphilipson.com/music/bansuri/)
- Школи: прихильники Ghosh вважають 7 отворів необхідними; Leifer наводить єдину перевагу 6 отворів — не треба тягнутися правою рукою до сьомого. (Leifer, там само; конспект Leifer і Potter: https://saxonianfolkways.wordpress.com/2014/03/01/pannalal-ghosh-the-seventh-hole-of-madhyama/)

### 3.2 Як задається висота

**Конвенція «тоніки».** Sa — нота з закритими трьома верхніми отворами. «Ключ» інструмента — нота з усіма шістьма закритими (= Pa). Один інструмент називають і за тонікою, і за ключем. (Anubodh, каталог, https://anubodh.com/catalog.php; One World Flutes, «Flutes Call Out», https://oneworldflutes.com/PDF/FlutesCallOut.pdf; Shakuhachi.com, «North Indian Bansuri Flutes»; BansuriFlute.com, https://www.bansuriflute.com/selecting-bansuri/)

Це критично для тюнера: «бансурі в E» означає **Sa = E**, а не «інструмент у тональності E». Закриті шість отворів дають Pa = B.

**Акустика отворів.** Відкриті пальцеві отвори утворюють ґратку, що діє як фільтр верхніх частот із частотою відсікання:

  f_c = 0,110 · (b/a) · v / √(s · t_e),   t_e ≈ t + 1,5b

де b — радіус отвору, a — радіус каналу, s — половина відстані між центрами сусідніх отворів, t — глибина отвору (товщина стінки), v — швидкість звуку. Формула Benade (1976), *Fundamentals of Musical Acoustics*, с. 449. (N. H. Fletcher & J. Wolfe, «Cutoff frequencies and cross fingerings in baroque, classical, and modern flutes», *JASA* 114(4), 2003, https://www.phys.unsw.edu.au/jw/reprints/crossfingering.pdf; Joe Wolfe, «Cutoff frequencies and crossfingering in woodwinds», https://www.phys.unsw.edu.au/jw/cutoff.html)

Нижче f_c перший відкритий отвір працює як «коротке замикання» — труба поводиться як коротша. Вище f_c хвиля проходить повз отвори, ефективна довжина зростає, і вищі резонанси розстроюються. Для бансурі з великими отворами f_c висока, тому верхній регістр відносно стійкий — але не ідеально.

**Кінцева поправка.** Вузол тиску лежить приблизно на 0,6 радіуса за межі відкритого кінця (Wolfe, «Flute acoustics: an introduction», https://www.phys.unsw.edu.au/jw/fluteacoustics.html). Для отвору для дуття й пальцевих отворів Benade дає коефіцієнт ≈ 0,75 (Chrysalis Foundation, «Flute Tone Holes», https://www.chrysalis-foundation.org/musical-mathematics-pages/flute-tone-holes/, з посиланням на Benade).

**Практика виготовлення.** «Один не настроює флейту, один просто грає в строї»: остаточне настроювання робиться при виготовленні. Якщо нота низька — отвір розширюють напилком; якщо висока — отвір розширити не можна, ставлять латку. (The Hindu, «Bamboo to bansuri», 10.12.2015, https://www.thehindu.com/features/friday-review/bamboo-to-bansuri/article7970395.ece)

**Компенсація гравцем.** «Bansuri flutes do not have perfect intonation, so tuning is often done with compensation from the embouchure and the turning of the flute in or out to push the airstream further in the hole or further across the hole.» (конспект Leifer і Potter, saxonianfolkways) Leifer додає: повертаючи флейту всередину, можна розширити нижній діапазон на півтону або й на цілий тон (Leifer, NFA).

**Важливо:** отже висота бансурі — не одна фіксована точка на ступінь, а смуга, яку гравець зсуває губами й обертанням. Тюнер, який картає бансурі за ±15 центів, картає нормальну техніку.

### 3.3 Сьомий отвір Pannalal Ghosh

**Документовано:**
- Ghosh подовжив інструмент і додав додатковий отвір у нижньому кінці, поза центральною лінією пальцевих отворів; отвір грає правий мізинець; хват змінено, щоб мізинець діставав. (Wikipedia, «Pannalal Ghosh», https://en.wikipedia.org/wiki/Pannalal_Ghosh; The Hindu 2015)
- Mohan Nadkarni: подовжив бансурі до 48 см і додав «extra playing hole at the lower end … to extend its tonal range and also make possible the rendition of the finer points such as khatkas and murkis». (цит. за PulseConnects, «The Instrument and the Musician – Pannalal Ghosh and Hindustani Bansuri», 2013, https://www.pulsearchives.co.uk/the-instrument-and-the-musician-pannalal-ghosh-and-hindustani-bansuri/)
- Назва «Dhruva Madhyam» — від учня Prabhakar Nachane; отвір описано як «the heart of Pannalal Ghosh style of flute playing». (Parrikar-hosted біографія, https://www.parrikar.org/wp-content/uploads/2022/05/06-255-page/Pannalal-Ghosh-Bio.pdf)

**Заявлено (розбіжності в призначенні):**

| Джерело | Призначення сьомого отвору |
|---|---|
| Wikipedia; The Hindu (через Nityanand Haldipur) | **tīvra Ma нижньої октави** (mandra saptak), потрібен для meend у Darbari, Bihag, Puriya; може дати навіть kharaj ka gandhar (Ga нижньої октави) |
| David Philipson | «extends the range of the instrument, while also allowing for the more accurate rendition of many ragas» |
| Lyon Leifer (NFA) | «an extra half-step of low range and additional means for managing register breaks, alternative fingerings» |
| Parrikar-hosted біо (школа Ghosh) | «Dhruva Madhyam» = tīvra Ma у mandra saptak; розширює діапазон для Darbari, Yaman, Kedar, Todi, Pooriya, Shree |
| Bansuri Bliss | не призначення, а вимога до якості: tīvra Ma із закритими сімома отворами має бути в строї й **дорівнювати** tīvra Ma з відкритими отворами |

Джерела: як у таблиці; Philipson — https://davidphilipson.com/music/bansuri/; Bansuri Bliss — https://bansuribliss.com/7th-hole/

**Що це означає:** «сьомий отвір додає tīvra Ma нижньої октави» — найпоширеніше й найкраще засвідчене формулювання (учень Ghosh, Haldipur). Але функціонально він дає *нижній півтон діапазону плюс альтернативні аплікатури й спосіб керувати переходом регістрів*. Твердження Bansuri Bliss про рівність висот — це **вимога до майстерності виробника**, тобто визнання, що на практиці вона часто не виконується.

**Документовано vs заявлено — розміри:**
- «Концертна E-флейта 32 дюйми» — цифра, що циркулює в пресі (The Hindu 2015; bansuriflute.com: 30–32″). Каталоги дають: E bass — 30″ (Anubodh); E — 15″ у One World Flutes (інша номенклатура).
- Kulkarni (книга про Ghosh, розд. 3) документує підсумкове рішення як **семиотворну флейту 338 Гц** плюс відповідну чотириотворну басову флейту. (Vishvas Kulkarni, *Pannalal Ghosh*, через https://davidphilipson.com/pannalal-ghosh-book/) **338 Гц ≠ 329,63 Гц (ET E4)** — це на **43,4 цента** вище. Причина в джерелі **не вказана**. Тобто «E-флейта» Ghosh за документом не тотожна рівномірному E.
- Базова флейта Ghosh: «almost 45 inches» (The Hindu) проти «almost 40–42 inches» (Wikipedia) — джерела розходяться на ~3–5 дюймів.

### 3.4 Чому бансурі не настроюють за рівномірною шкалою

Виробники й педагоги прямо зазначають, що бансурі для Hindustani має бути в чистому строї, і що перевіряти її проти гармоніуму — помилка, бо гармоніум рівномірний. (BansuriFlute.com, «Selecting Bansuri», https://www.bansuriflute.com/selecting-bansuri/; BansuriFlute.com, «Ear Training»: «Hindustani musicians play their instruments or sing in what is known as the Just scale»)

Тобто: **інструмент фізично виготовляється під чисті інтервали**, а не під 12-ET. Це узгоджується з профілем 2.2.

---

## 4. Орнаментика, яку тюнер не повинен вважати помилкою інтонації

Ключове джерело для класифікації за формою контуру: Pratyush, «Analysis and Classification of Ornaments in North Indian (Hindustani) Classical Music», магістерська робота, MTG/UPF, 2010 (http://www.mtg.upf.edu/static/media/Pratyush-Master-Thesis-2010.pdf). Він поділяє орнаменти на **неперіодичні** (kan, meend) і **періодичні** (andolan, gamak), а періодичні розрізняє за частотою автокореляції.

| Орнамент | Що робить висота | Амплітуда | Тривалість / частота | Джерело |
|---|---|---|---|---|
| **Meend** | безперервний монотонний глісандр від ноти до ноти; може зупинятися на проміжних нотах; швидкість змінна; напрямок — висхідний або низхідний (неперіодичний) | від півтону до октави й більше | сотні мс і довше; «duration of meend is generally…» (обірвано в джерелі) — точної цифри немає | Pratyush 2010, §1.4.2; Gupta & Rao 2012 |
| **Andolan** | повільне коливання навколо ноти, торкаючись мікротонів у бік сусідньої; «gentle swing» | мікротональна, «extending as far as the next note» в крайньому разі | частота **нижча** за kampan; конкретне число год. не опубліковане | Pratyush 2010, §1.4.3; Carnatica.net, http://www.carnatica.net/ragasystem.htm; Rao & van der Meer 2004 (Darbari, andol Re↔komal Ga) |
| **Kampan / kampita** | швидке коливання на одній ноті; «a distinct shake or trembling» | **мала** («only a slight alteration of pitch») — sthana kampita не повинна навіть натякати на сусідню ноту; varika kampita — до сусідньої ноти | частота **вища** за andolan; вимірювана смуга для gamak загалом — 3–7,5 Гц | Carnatica.net (пряме протиставлення kampan/andolan); GCLN, «Ornamentation in Indian Classical Music», https://en.music.gurukul.edu.bd/ornamentation-in-indian-classical-music/; Rao & Rao, «Classification of Indian Classical Vocal Styles from Melodic Contours», https://www.ee.iitb.ac.in/student/~daplab/publications/2012/compmusic2_amruta.pdf |
| **Gamak** (Hindustani; Carnatic — парасольковий термін) | швидке коливання між двома нотами з «deliberate force and vigour»; чіткі початок і кінець | орієнтована на ноти, не на мікротони (на відміну від andolan) — тобто до півтону й більше | 3–7,5 Гц (документовано); може сягати 10 Гц для «oscillations-on-glide» | Pratyush 2010, §1.4.4; Rao & Rao (ER у смузі 3–7,5 Гц); Gupta & Rao 2012 («rate … may be as high as 10 Hz»; вібрато зазвичай 5–8 Гц) |
| **Murki** | короткий швидкий зворот із 2–4 нот навколо головної ноти; може включати мікротони | до сусідніх нот (кілька півтонів) | дуже коротка — «short, sharp figure of two or three notes … within a short span of time»; конкретні мс не опубліковані | Carnatica.net; Swar Sudha Trust, «Alankar», https://swarsudhatrust.org/Alankar.html («a short taan of three or four notes»); P. Sarkar, Glossary (https://www.p-sarkar.com/Glossary%20of%20Indian%20classical%20music.htm): «similar to a mordent» |
| **Kan** (Carnatic аналог — anuswaram / sphurita-janta) | дуже короткий дотик до сусідньої ноти перед або після головної; неперіодичний, односпрямований | зазвичай півтон або менше | коротша й тихіша за ноту, яку прикрашає; конкретні мс не опубліковані | Pratyush 2010, §1.4.1; Carnatica.net («duration (and also intensity) less than that of the note being ornamental») |

**Окремо про вібрато як хибний друг.** Gupta & Rao розрізняють: вібрато має приблизно сталу амплітуду й частоту 5–8 Гц; індійські коливальні орнаменти мають змінну амплітуду (амплітудну модуляцію) і можуть сягати 10 Гц. Отже **не** можна відсікати орнаменти простим фільтром «вібрато 5–8 Гц». (Gupta & Rao, «Objective Assessment of Ornamentation in Indian Classical Singing», CMMR/FRSM 2011, Springer LNCS 7172, 2012, https://www.ee.iitb.ac.in/student/~daplab/publications/2012/cg-pr-lncs2011_v11.pdf)

**Практичні пороги для тюнера (похідні, не цитати):**
- Неперіодичний монотонний рух > ~150 центів за < 1 с → meend, не помилка.
- Періодичне коливання з амплітудою < ~40 центів і частотою > 3 Гц → kampan/gamak, не помилка.
- Періодичне коливання з амплітудою 50–120 центів і частотою < 3 Гц → andolan, не помилка.
- Одинична коротка нота, що не досягає цілі, між двома стійкими → kan або murki, не помилка.
Ці пороги — **інженерне узагальнення** наведених джерел; самі джерела таких чисел не дають.

**Джерела розходяться — термінологія.** «Gamak» у Carnatic — парасольковий термін для 10–15 різновидів (kampita, sphurita, ullasita/jāru, andolita, līna, dhālu, ghumpita, anuswaram…); у Hindustani — переважно один конкретний сильний тремор. (GCLN; Swar Sudha Trust; Sarkar Glossary: «dasavidha gamaka … avaroha, dhalu, sphuritha, kampitha, ahata, pratyahatha, tripuchcha, andola, murchchana») Той самий фізичний рух може називатися по-різному в двох традиціях; і Carnatic `andolita` = Hindustani `andolan`, а Carnatic `ullasita/jāru` = Hindustani `meend`.

---

## 5. Дрон і опорна висота

### 5.1 Абсолютна висота теоретично не потрібна

Sa — рухома точка. «Saa frequency can be anything and is not a fixed frequency such as 'A' or 'C' in western notation.» (Thakur 2015, розд. 2.1)

Індійська класична висота **відносна**: усі ратіо — від Sa, а не в герцах. (Sangeet Yatra, «Śrutis»: «Indian classical pitch is relative: Sa is whatever tonic you choose»)

### 5.2 Що фактично використовується в концерті

Найповніше зібране емпіричне джерело — опитування 578 записів: Raga Junglism, «Survey of Sa Tunings» (https://ragajunglism.org/ragas/instruments/sa-survey/). Методологія: автор зіставляв танпуру/табла з ладами гітари; сам автор називає це «far from being rigorous science».

| Sa | Інструмент / традиція (n) |
|---|---|
| G2 | Surbahar (Imdadkhani) |
| G#2 | Rudra vīṇā (±1) |
| A3 | Surbahar (Maihar) |
| A#3 | Sarod (Bangash) |
| C3 | Sarod (Maihar/Shahjahanpur) |
| **C#3** | **Sitar (±1)**, śahnāī (+1), esraj |
| **D3** | Santoor (Shivkumari), dilruba, **khayal male (±2)** |
| D#3 | Santoor (Sufiyana/Maihar), sarangi (±1) |
| **E3** | **Bansuri (−1)**, violin (−2) |
| G#3 | Khayal female (нижня) |
| A#4 | Khayal female (вища) |

Ключове для цього проєкту:
- **Bansuri: n = 32; D# — 9 записів, E — 23.** «Hariprasad Chaurasia and most other prominent bansuriyas prefer E, with others such as Nityanand Haldipur going a shade lower to D#». (там само)
- **Dhrupad vocal: n = 31; B:4, C:3, C#:13, D:5, D#:5, E:1** — C# переважає. (там само)
- Harmonium: n = 10; усі в діапазоні C–D#. (там само)

Отже **документована конвенція існує, але вона інструментальна, не теоретична**: C# для ситару й дхрупаду, D для чоловічого хайялу, E для бансурі. Жодне джерело не подає це як припис теорії.

### 5.3 Практичні наслідки

- Танпура настроюється на Sa виконавця; лади Sa–Pa або Sa–Ma. (Raga Junglism, «Tanpura Samples», https://ragajunglism.org/ragas/tanpuras/; BansuriFlute.com, «Ear Training»)
- Бансурі виготовляють із розрахунком на **A = 440 Гц** як еталон, а Sa виводять із трьох закритих отворів. (Anubodh, каталог: «Tuning reference A = 440Hz»; Bansuri-shop: «All flutes are tuning in A 440Hz»)
- Існує задокументований виняток: Dagarvani «non-zero Sa» — навмисне інтонування мелодичного Sa трохи інакше, ніж Sa танпури. (Raga Junglism, sa-survey)
- Висота виконавця може змінюватися з роками: «Senior» Dagar Nasir Aminuddin знизив Sa після смерті брата 1966 р. (там само)

**Не засвідчено:** будь-яка індійська конвенція A = 432 Гц. У доступних джерелах — **not stated**. Не кодувати.

---

## 6. Акустика: циліндричний одноязичковий інструмент проти флейти

Це найважливіший розділ для гібрида «саксофонний мундштук + циліндричне тіло PE100».

### 6.1 Граничні умови визначають усе

| Тип | Отвір на дальньому кінці | Біля мундштука | Моди | Перший передих |
|---|---|---|---|---|
| Флейта (відкрито-відкрита циліндрична) | відкритий | **відкритий** (отвір для дуття) | усі гармоніки: f_n = n·c/2L | **октава** |
| Кларнет (закрито-відкрита циліндрична) | відкритий | **закритий** (язичок) | лише непарні: f_n = (2n−1)·c/4L | **дуодецима (12-та)** |
| Саксофон (закрито-відкрита конічна) | відкритий | закритий | повний ряд: f_n = n·f₁ | **октава** |

Джерела: Joe Wolfe, «Open vs Closed pipes (Flutes vs Clarinets)», UNSW (https://www.phys.unsw.edu.au/jw/flutes.v.clarinets.html); Joe Wolfe, «The Acoustics of Woodwind Musical Instruments», *Acoustics Today* 14(1), 2018, с. 50–59 (https://acoustics.today/… / https://www.phys.unsw.edu.au/jw/reprints/Wolfe_AT2018.pdf); Joe Wolfe, «Pipes and harmonics: cylindrical and conical bores» (https://www.phys.unsw.edu.au/jw/pipes.html).

Точні формулювання:
- Флейта: «the longest sine wave that fits into the open pipe is twice as long as the pipe … f_n = nc/2L». (Wolfe, flutes.v.clarinets)
- Кларнет: «the longest sine wave that fits into the closed pipe is four times as long as the pipe … we cannot fit in a wave with half or a quarter the fundamental wavelength … So the second register of the clarinet is a musical twelfth above the first.» (там само)
- Саксофон: «For a complete, open cone of length L, the solutions to the wave equation can form a complete harmonic series, with f_n = n·c/2L … These are the same frequencies as in an open-open cylinder of the same effective length.» (Wolfe, *Acoustics Today* 2018)

### 6.2 Що це робить із гармонійним рядом

- **Циліндричний із язичком:** «the first few odd harmonics of the clarinet sound are relatively strong, because they excite corresponding resonances in the bore, whereas the low frequency even harmonics do not coincide with resonances». (Dickens & France, «Clarinet Acoustics», *Acoustics Australia* 35(1), 2007, https://www.acoustics.asn.au/journal/2007/2007_35_1_Dickens_France.pdf)
- **Флейта:** «the flute's sound spectrum exhibits no systematic difference between odd and even harmonics». (там само)
- **Практичний наслідок для тюнера:** у циліндричному язичковому інструменті 2-га гармоніка слабка, 3-тя — сильна. Алгоритм визначення основного тону, який шукає максимум енергії, легко «залипне» на 3-й гармоніці й покаже висоту на дуодециму вище. Це не помилка інструмента, це артефакт детектора.

### 6.3 Чому флейтові аплікатури не переносяться

П'ять незалежних причин, кожна з джерелом:

1. **Інтервал передиху.** Флейта передихає в октаву, циліндричний язичковий — у дуодециму. Аплікатура, яка на флейті дає ту саму ноту октавою вище, на гібриді дасть ноту на 12-ту вище. (Wolfe, flutes.v.clarinets; Wolfe *Acoustics Today* 2018)

2. **Зсув усієї шкали на октаву.** «with the same length, the f1 of an ideal closed-open, cylindrical tube is half that of the open-open tube so it plays an octave lower». (Wolfe 2018) Тобто ті самі отвори на тій самій трубі дають ноту на октаву нижче — уся карта пальців зсувається.

3. **Різна природа мундштукового кінця.** На флейті отвір для дуття — це відкритий кінець із великою кінцевою поправкою (≈0,6–0,75 радіуса) і джерелом-повітряним струменем. На язичковому інструменті — майже закритий кінець: «the tiny aperture between reed and mouthpiece – a much smaller cross section than the bore … is enough to cause a reflection almost like that from a completely closed end». (Wolfe, «Clarinet acoustics: an introduction», https://www.phys.unsw.edu.au/jw/clarinetacoustics.html) Це змінює кожен резонанс, а не лише перший.

4. **Об'єм мундштука як додаткова піддатливість.** «The bore is acoustically in parallel with the volume of air inside the mouthpiece, plus an effective volume for the (flexible) reed: a larger volume or a softer reed lowers the resonance and usually plays flatter.» (Wolfe, у *Oxford Handbook* розділ, https://phys.unsw.edu.au/jw/reprints/Wolfe-OUP-handbook.pdf)

5. **Несумісність саксофонного мундштука з циліндром.** Саксофонний мундштук спроєктований так, щоб його об'єм (плюс піддатливість язичка) **дорівнював об'єму відсіченої вершини конуса** — саме це відновлює гармонічність: «harmonicity is approximately restored if the truncated apex is replaced by a mouthpiece having an equal effective volume». (Wolfe 2018) На **циліндричному** тілі відсіченої вершини немає, тож цей об'єм нічого не «відновлює»: він лише додає піддатливість, знижує резонанси й розтягує проміжок між регістрами. Wolfe прямо про це: обрізаний конус «stretches the frequency gap between resonances … unless compensated, it would stretch the interval between registers to over an octave», а мундштук компенсує «missing volume». (Wolfe, saxacoustics) На циліндрі компенсація не працює за призначенням.

**Додатково про регістровий отвір.** Ідеальне положення регістрового отвору для флейти — L/2 (фундаментальна мода знищується повністю, октава не зачіпається); для циліндричного язичкового — інша точка, і відкриття регістрового отвору підвищує верхню ноту: «A cylindrical clarinet might play that E3–B4 twelfth in tune if both notes were played without a register key … but adding the register key would play the upper note sharp.» (Wolfe, «Inharmonic resonances in wind instruments», https://www.phys.unsw.edu.au/jw/inharmonic-resonances.html; порівняння положень — https://www.acoustics-music-theory.com/essays/the-hole-that-spoils-a-note/)

### 6.4 Що це означає практично для гібрида

- Гібрид **поводиться як кларнет**, а не як бансурі: непарні гармоніки, передих у дуодециму, нота на октаву нижче за флейту тієї ж довжини.
- Отвори, розраховані для бансурі, дадуть **інші ноти**, а не ті самі на октаву нижче: ґратка отворів має ту саму f_c, але фундаментальна перемістилася на октаву вниз — отже більше гармонік лежить вище f_c, і ефективна довжина залежить від регістру сильніше, ніж на флейті. (Логіка з Wolfe, «Cutoff frequencies…»; Fletcher & Wolfe, *JASA* 2003)
- Друга октава вимагає **інших** аплікатур (як у кларнета), а не тих самих із швидшим струменем.
- Для тюнера: цільові висоти гібрида треба вимірювати на інструменті, а не виводити з бансурі-карти.

---

## 7. Таблиця ратіо для кодування як профілю

Нижче — те, що безпосередньо переноситься в конфігурацію. Кожен рядок має джерело.

### 7.1 Основний шар: 12 ступенів, 5-лімітний чистий стрій

| # | Ступінь | Ратіо | Центи | Джерело |
|---|---|---|---|---|
| 1 | Sa | 1/1 | 0,0 | kuyil Shruti Tuner FAQ; Krishnaswamy AES 2003 табл. 3; Oke (підмножина) |
| 2 | re (komal Re) | 16/15 | 111,7 | kuyil; Krishnaswamy 2003; Oke (r2) |
| 3 | Re (śuddha Re) | 9/8 | 203,9 | kuyil; Krishnaswamy 2003; Oke (R2) |
| 4 | ga (komal Ga) | 6/5 | 315,6 | kuyil; Krishnaswamy 2003; Oke (g2) |
| 5 | Ga (śuddha Ga) | 5/4 | 386,3 | kuyil; Krishnaswamy 2003; Oke (G1) |
| 6 | Ma (śuddha Ma) | 4/3 | 498,0 | kuyil; Krishnaswamy 2003; Oke (M1) |
| 7 | Ma^ (tīvra Ma) | 45/32 | 590,2 | kuyil; Krishnaswamy 2003; Oke (m1) |
| 8 | Pa | 3/2 | 702,0 | kuyil; Krishnaswamy 2003; Oke (P) |
| 9 | dha (komal Dha) | 8/5 | 813,7 | kuyil (Da1 = 128/81 — див. примітку); Krishnaswamy 2003; Oke (d2) |
| 10 | Dha (śuddha Dha) | 5/3 | 884,4 | kuyil; Krishnaswamy 2003; Oke (D1) |
| 11 | ni (komal Ni) | 9/5 | 1017,6 | kuyil; Krishnaswamy 2003; Oke (n2) |
| 12 | Ni (śuddha Ni) | 15/8 | 1088,3 | kuyil; Krishnaswamy 2003; Oke (N1) |

**Примітка до рядка 9 — джерела розходяться.** kuyil дає для Dha1 (komal Dha) **128/81 (792,2)**, а не 8/5. Krishnaswamy 2003 та Oke дають 8/5 (813,7). Різниця 21,5 цента = один 81/80. Тобто для komal Dha існують дві живі конвенції; це саме та «пара шруті» з розділу 1.4. Обидві треба зберегти як альтернативи.

**Примітка до рядка 7.** Для tīvra Ma альтернатива — **729/512 (611,7)**; див. 7.2 і 1.8.

### 7.2 Розширення: 10 додаткових позицій «решітки 81/80»

| # | Позиція | Ратіо | Центи | Джерело |
|---|---|---|---|---|
| 13 | нижня komal Re | 256/243 | 90,2 | Oke (r1); Thakur 2015; Komaragiri 2010 табл. A-1 |
| 14 | нижня śuddha Re | 10/9 | 182,4 | Oke (R1); Thakur 2015; Komaragiri 2010 |
| 15 | нижня komal Ga | 32/27 | 294,1 | Oke (g1); Thakur 2015; Komaragiri 2010 |
| 16 | верхня śuddha Ga | 81/64 | 407,8 | Oke (G2); Thakur 2015; Komaragiri 2010 |
| 17 | верхня śuddha Ma | 27/20 | 519,6 | Oke (M2); Thakur 2015; Komaragiri 2010 |
| 18 | верхня tīvra Ma | 729/512 **або** 64/45 | 611,7 **або** 609,8 | Oke (729/512) / 1929 Conference + Thakur + Komaragiri (64/45) |
| 19 | нижня komal Dha | 128/81 | 792,2 | Oke (d1); Thakur 2015; Komaragiri 2010 |
| 20 | верхня śuddha Dha | 27/16 | 905,9 | Oke (D2); Thakur 2015; Komaragiri 2010 |
| 21 | нижня komal Ni | 16/9 | 996,1 | Oke (n1); Thakur 2015; Komaragiri 2010 |
| 22 | верхня śuddha Ni | 243/128 | 1109,8 | Oke (N2); Thakur 2015; Komaragiri 2010 |

### 7.3 Альтернативний шар: піфагорійські значення тих самих 12 ступенів

| Ступінь | Ратіо | Центи | Джерело |
|---|---|---|---|
| re | 256/243 | 90,2 | Carnatic Corner, «Derivation of the 22 Srutis», табл. IV |
| Re | 9/8 | 203,9 | там само |
| ga | 32/27 | 294,1 | там само |
| Ga | 5/4 | 386,3 | там само |
| Ma^ | 729/512 | 611,7 | там само |
| dha | 128/81 | 792,2 | там само |
| Dha | 5/3 | 884,4 | там само |
| ni | 16/9 | 996,1 | там само |
| Ni | 15/8 | 1088,3 | там само |

### 7.4 Що НЕ кодувати

| Дані | Чому ні | Джерело |
|---|---|---|
| 22-EDO (54,55 ¢) як «індійський стрій» | одна з двох конкуруючих інтерпретацій, а не консенсус | Te Nijenhuis 1974 через Bel 2020 |
| Таблиця Daniélou як «канонічна» | інша прив'язка назв, інший набір; автор таблиці фіксує непослідовність | Raz; Daniélou 1991a с. 31–49 |
| Dha = 12/7 у Ahobala | септімальне значення, не підтверджене без рукопису | Iyengar 2018 |
| Жорсткі ±0 центів для будь-якого ступеня | виміряний розкид 1–30 центів | Bel; Rao & van der Meer 2004 |
| A = 432 Гц | не засвідчено в індійських джерелах | not stated |
| «22 рівноправні ступені» | практика використовує 12, з них підмножину | Thakur 2015; Rao & van der Meer 2004 |

---

## 8. Джерела

**Первинні трактати (через видання й переклади)**
1. Bharata, *Nāṭyaśāstra*, прибл. II ст. до н.е. – III ст. н.е. Кількість 22, розподіл 4-3-2-4-4-3-2; NS XXVIII.22–24 (13 і 9 шруті як saṃvādin; pramāṇa śruti). Без ратіо.
2. Śārṅgadeva, *Saṅgītaratnākara*, прибл. 1210–1247. 22 назви; без ратіо. Критичне видання: S. Subrahmanya Sastri, Adyar Library, 1943 (https://cdn.angkordatabase.asia/libs/docs/SANGITARATNKARA-OF-SARNGADEVA.pdf).
3. Ahobala, *Saṅgītapārijāta*, прибл. 1665, вв. 314–318. Довжини струни, без ратіо. Цит. за Iyengar 2018.

**Наукова й довідкова література**
4. Bel, Bernard. «A Mathematical Discussion of the Ancient Theory of Scales According to Nāṭyaśāstra». 1984, ред. 1988 і 2020. https://bolprocessor.org/wp-content/uploads/Bharata-paper.pdf
5. Bel, Bernard. «Raga intonation». 2020. https://bolprocessor.org/raga-intonation/
6. Bel, Bernard. «Raga: Conceptual and Experimental Approaches» (англ. перекл.). https://bolprocessor.org/wp-content/uploads/raga-approches-en.pdf
7. Bel, Bernard. «Just Intonation in Ancient Indian Theory: Its Applications to Modal and Harmonic Music» (англ. перекл.). https://bolprocessor.org/wp-content/uploads/intonation-juste-inde-en.pdf
8. Daniélou, Alain. *Sémantique musicale*, 3-є вид., 1991, с. 31–49 (через Raz).
9. Dickens, P. & France, R. «Clarinet Acoustics: Introducing a Compendium of Impedance and Sound Spectra». *Acoustics Australia* 35(1), 2007. https://www.acoustics.asn.au/journal/2007/2007_35_1_Dickens_France.pdf
10. Fletcher, N. H. & Wolfe, J. «Cutoff frequencies and cross fingerings in baroque, classical, and modern flutes». *JASA* 114(4), 2003. https://www.phys.unsw.edu.au/jw/reprints/crossfingering.pdf
11. Gupta, Chitralekha & Rao, Preeti. «Objective Assessment of Ornamentation in Indian Classical Singing». CMMR/FRSM 2011, Springer LNCS 7172, 2012. https://www.ee.iitb.ac.in/student/~daplab/publications/2012/cg-pr-lncs2011_v11.pdf
12. Iyengar, R. N. «Concept of Śruti, Svara and Rāga of Classical Music in Sanskrit Texts». *Indian Journal of History of Science* 53(2), 2018. https://insa.nic.in/writereaddata/UpLoadedFiles/IJHS/Vol53_2_2018__Art01.pdf
13. Kak, Subhash. «The Idea of 22 Śrutis». https://www.ece.lsu.edu/kak/shruti.pdf
14. Komaragiri, Madhu Mohan. «On the Tenability of the Ancient Śruti Scheme in the Current Fixed-Tonic, Variable-Interval Mēla System». Music Academy Conference, 2010. http://www.madhumohan.com/Articles/Music%20Academy%202010%20Paper.pdf
15. Komaragiri, Madhu Mohan. «Pitch Analysis in Karṇāṭaka Music» (синопсис дисертації). http://www.madhumohan.com/Articles/Synopsis%20of%20Doctoral%20Thesis.pdf
16. Krishnaswamy, Arvindh. «On the Twelve Basic Intervals in South Indian Classical Music». AES 115-та конвенція, 2003. https://ccrma.stanford.edu/~arvindh/cmt/aes11503.pdf
17. Leifer, Lyon. «About the Bansuri». National Flute Association. https://www.nfaonline.org/docs/default-source/committees-documents/global-flutes-committee/about-the-bansuri.pdf
18. Oke, Vidyadhar. 22-Shruti-Harmonium, дослідницька програма й патенти. https://22shruti.com (зокрема теми 35, 37, 40, 44, 47, 49)
19. Pratyush. «Analysis and Classification of Ornaments in North Indian (Hindustani) Classical Music». Магістерська робота, MTG/UPF, 2010. http://www.mtg.upf.edu/static/media/Pratyush-Master-Thesis-2010.pdf
20. Rao, Suvarnalata & van der Meer, Wim. «Shruti in Contemporary Hindustani Music». *Frontiers of Research in Speech and Music*, Annamalai, 2004, с. 110–121. https://archive.org/stream/ShrutiInContemporaryHindustaniMusic/Shruti_in_contemporary_Hindustani_Music_djvu.txt
21. Rao, Preeti & Rao, Suvarnalata. «Classification of Indian Classical Vocal Styles from Melodic Contours». https://www.ee.iitb.ac.in/student/~daplab/publications/2012/compmusic2_amruta.pdf
22. Raz, Ueli. «22 Shrutis in der indischen Musik / Shruti», розд. 3. https://www.ueliraz.ch/Sitar/DrittesKapitel.htm
23. Sathyanarayana, R. *Śruti* (1970), с. 70 — через Komaragiri 2010.
24. Te Nijenhuis, E. *Indian Music: History and Structure*. Leiden: Brill, 1974 — через Bel 2020.
25. Thakur, Dinesh S. «The Notion of Twenty-Two Shrutis». *Resonance* 20(6), 2015, с. 515–531. https://www.ias.ac.in/article/fulltext/reso/020/06/0515-0531
26. Vidwans, Vinod. «The Doctrine of Shruti in Indian Music». https://www.computationalmusic.com/research-publications/The-Doctrine-of-Shruti-in-Indian-Music.pdf
27. Wolfe, Joe. «Open vs Closed pipes (Flutes vs Clarinets)». UNSW. https://www.phys.unsw.edu.au/jw/flutes.v.clarinets.html
28. Wolfe, Joe. «Clarinet acoustics: an introduction». UNSW. https://www.phys.unsw.edu.au/jw/clarinetacoustics.html
29. Wolfe, Joe. «Introduction to saxophone acoustics». UNSW. https://phys.unsw.edu.au/jw/saxacoustics.html
30. Wolfe, Joe. «Pipes and harmonics: cylindrical and conical bores». UNSW. https://www.phys.unsw.edu.au/jw/pipes.html
31. Wolfe, Joe. «Cutoff frequencies and crossfingering in woodwinds». UNSW. https://www.phys.unsw.edu.au/jw/cutoff.html
32. Wolfe, Joe. «Flute acoustics: an introduction». UNSW. https://www.phys.unsw.edu.au/jw/fluteacoustics.html
33. Wolfe, Joe. «Inharmonic resonances in wind instruments». UNSW. https://www.phys.unsw.edu.au/jw/inharmonic-resonances.html
34. Wolfe, Joe. «The Acoustics of Woodwind Musical Instruments». *Acoustics Today* 14(1), 2018, с. 50–59. https://www.phys.unsw.edu.au/jw/reprints/Wolfe_AT2018.pdf
35. Wolfe, Joe. Розділ про акустику духових у *Oxford Handbook of Music Psychology* (препринт). https://phys.unsw.edu.au/jw/reprints/Wolfe-OUP-handbook.pdf
36. Benade, A. H. *Fundamentals of Musical Acoustics*. Oxford, 1976, с. 449 (формула f_c, t_e) — через Fletcher & Wolfe 2003 і Wolfe, cutoff.

**Джерела про практику, інструмент і конвенції**
37. Anubodh Bansuri Flutes, каталог. https://anubodh.com/catalog.php
38. Bansuri Bliss. «The 7th Hole On Bansuri». https://bansuribliss.com/7th-hole/
39. BansuriFlute.com. «Selecting Bansuri». https://www.bansuriflute.com/selecting-bansuri/
40. BansuriFlute.com. «Ear Training». https://www.bansuriflute.com/benefits-of-learning/ear-training/
41. Bansuri-shop (Wardhan). «Bansuri for Hindusthani Music». http://bansuri-shop.wardhan.com/Bansuri_for_Hindusthani_music.html
42. Carnatica.net. «Hindustani Music — Raga System». http://www.carnatica.net/ragasystem.htm
43. Carnatic Corner. «Derivation of the 22 Srutis». https://www.carnaticcorner.com/articles/22_srutis.htm
44. GCLN (Gurukul Campus Learning Network). «Ornamentation In Indian Classical Music». https://en.music.gurukul.edu.bd/ornamentation-in-indian-classical-music/
45. Kulkarni, Vishvas. *Pannalal Ghosh* — через https://davidphilipson.com/pannalal-ghosh-book/
46. kuyil.org. «Shruti Carnatic Tuner — FAQ». https://kuyil.org/shruti/faq/
47. Nadkarni, Mohan — цит. за PulseConnects, «The Instrument and the Musician – Pannalal Ghosh and Hindustani Bansuri», 2013. https://www.pulsearchives.co.uk/the-instrument-and-the-musician-pannalal-ghosh-and-hindustani-bansuri/
48. One World Flutes. «Flutes Call Out». https://oneworldflutes.com/PDF/FlutesCallOut.pdf
49. Parrikar, Rajan (ред.). «Pannalal Ghosh — Brief note». https://www.parrikar.org/wp-content/uploads/2022/05/06-255-page/Pannalal-Ghosh-Bio.pdf
50. Philipson, David. «About the Bansuri». https://davidphilipson.com/music/bansuri/
51. Raga Junglism. «Survey of Sa Tunings». https://ragajunglism.org/ragas/instruments/sa-survey/
52. Raga Junglism. «Tanpura Samples». https://ragajunglism.org/ragas/tanpuras/
53. Sarkar, P. «Glossary of Indian classical Music». https://www.p-sarkar.com/Glossary%20of%20Indian%20classical%20music.htm
54. saxonianfolkways. «Pannalal Ghosh — The Seventh Hole of Madhyama» (конспект Leifer і Potter), 2014. https://saxonianfolkways.wordpress.com/2014/03/01/pannalal-ghosh-the-seventh-hole-of-madhyama/
55. Sangeet Yatra. «Śrutis (Singing)». https://bikashacharya.com/sangeet-yatra/singing/srutis.html
56. Sangeet Yatra. «Other tunings». https://bikashacharya.com/sangeet-yatra/theory/other-tunings.html
57. Swar Sudha Trust. «Alankar». https://swarsudhatrust.org/Alankar.html
58. *The Hindu*. «Bamboo to bansuri», 10.12.2015. https://www.thehindu.com/features/friday-review/bamboo-to-bansuri/article7970395.ece
59. Wikipedia. «Pannalal Ghosh». https://en.wikipedia.org/wiki/Pannalal_Ghosh
60. Yahoo Tuning Groups (архів). Перелік ратіо Oke (файл `.scl`). https://yahootuninggroupsultimatebackup.github.io/tuning/topicId_74961.html
61. «The Methodologies of Bharata Muni and Dr. Vidyadhar Oke for Determination of 22 Shruti-s…». *Smṛti*. https://smrti.omeka.net/items/show/3

---

*Документ підготовлено як довідник для кодування, не як музикознавча публікація. Усі числа, позначені як «обчислено», отримані з наведених ратіо за формулою 1200·log₂(ratio). Твердження без джерела в тексті відсутні; де джерела не дають даних, це позначено як «not stated».*
