# Android APK для Natural Tuner

<!-- SPDX-License-Identifier: SEE LICENSE IN LICENSE -->

Застосунок уже опублікований як PWA: <https://juv4uk.github.io/natural-tuner/>.
APK — це обгортка навколо тієї самої сторінки, а не друга реалізація.

## Підхід: Trusted Web Activity

| Варіант | Що дає | Чого коштує |
| :--- | :--- | :--- |
| **TWA** (Bubblewrap) — обрано | сторінку відкриває Chrome: дозвіл на мікрофон, service worker і офлайн-кеш працюють як у браузері | повноекранний режим залежить від `assetlinks.json` (див. нижче) |
| Capacitor | повний контроль над WebView, локальний бандл | мікрофон у WebView вимагає `onPermissionRequest`; кеш і SW треба реалізовувати самому |
| Ручний WebView | нічого зайвого | те саме, що Capacitor, плюс власна збірка |

Тюнер **читає мікрофон**. У TWA це той самий Chrome, який уже має дозвіл для
цього origin, тож найризикованіша частина — доступ до мікрофона — не потребує
нового коду. Це і є причина вибору.

## Що лежить у репозиторії

- `android/twa-manifest.json` — єдине джерело налаштувань Android.
  Android-проєкт **не** зберігається: його генерує `bubblewrap update` у
  `android/dist`, і цей каталог не комітиться.
- `.github/workflows/android-apk.yml` — збирає APK і AAB **без підпису** й віддає
  їх артефактом. Запускається вручну або на зміни в `android/**`.

## Перевірка перед збиранням

```sh
npx @bubblewrap/cli@1.24.1 update --skipVersionUpgrade \
  --manifest=android/twa-manifest.json --directory=android/dist
cd android/dist && npx @bubblewrap/cli@1.24.1 build --skipSigning --manifest=../twa-manifest.json
```

Потрібні JDK 17 і Android SDK; у CI вони є, локально — за смаком.

## Перешкода, яку варто знати до першого встановлення

TWA показує сторінку **без адресного рядка** лише тоді, коли origin підтвердив
зв'язок із застосунком через Digital Asset Links. Для цього файл мусить лежати
**у корені origin**:

```
https://juv4uk.github.io/.well-known/assetlinks.json
```

Це не `/natural-tuner/.well-known/…`. Origin тут — `juv4uk.github.io`, а не
підкаталог проєкту, тож файл може віддати лише репозиторій із назвою
`juv4uk.github.io`, якого **зараз не існує**.

Наслідок: APK працює й сьогодні, але відкриває сторінку з адресним рядком
(режим Custom Tab), а не на весь екран. Щоб отримати повноекранний режим, є два
шляхи:

1. створити репозиторій `juv4uk.github.io` і покласти туди
   `.well-known/assetlinks.json` з відбитком підпису APK;
2. перевести застосунок на власний домен, де корінь origin під контролем.

Обидва — рішення власника, тому жоден не зроблено.

Вміст файла, коли він знадобиться:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "io.github.juv4uk.naturaltuner",
    "sha256_cert_fingerprints": ["<SHA-256 відбиток ключа, з двокрапками>"]
  }
}]
```

## Підпис

Непідписаний APK не встановлюється на телефон. Підпис вимагає ключа, а ключ — не
той артефакт, який творець коду має право створити за власника. Тому:

1. власник створює ключ і зберігає його як секрети репозиторію
   (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`);
2. окремий крок підписує зібране й віддає підписаний APK артефактом;
3. ключ ніколи не потрапляє ні в репозиторій, ні в лог, ні в артефакт.

Крок підпису **не доданий**, бо без ключа він завжди червоний. Він з'явиться
разом із секретами.

## Версії

`appVersionName` / `appVersionCode` у `android/twa-manifest.json` мусять рости
разом із версією застосунку. `appVersionCode` — ціле, яке Play не дозволяє
повторювати.

## Чого це не робить

- Не публікує в Google Play: потрібен акаунт розробника й AAB, підписаний ключем
  завантаження.
- Не замінює PWA: сайт лишається основною формою, APK — обгортка.
- Не перевіряє акустику: мікрофон у TWA — це мікрофон Chrome.
