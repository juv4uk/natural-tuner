# PWA та офлайн-режим Natural Tuner

## Що працює

- `public/manifest.webmanifest` задає встановлювану standalone-оболонку та іконки 192×192 і 512×512.
- `public/service-worker.js` кешує production HTML shell, маніфест, іконки та локальні JS/CSS-ресурси.
- Навігація працює network-first із кешованим HTML fallback; статичні ресурси — cache-first.
- В інтерфейсі є індикатор онлайн/офлайн.
- Service worker реєструється лише у production та secure context; локальний `localhost` також підходить для розробки, але dev-сервер не реєструє production worker.
- GitHub Pages build використовує `/natural-tuner/` через `npm run build:pages`.

## Перше відкриття та офлайн

Перше відкриття застосунку й встановлення PWA потребують мережі. Service worker кешує оболонку під час першої успішної інсталяції. Після цього повторна навігація та вже завантажені ресурси доступні з кешу без мережі.

Мікрофон не надає браузеру доступ автоматично: потрібен дозвіл користувача та secure context (HTTPS або localhost). Офлайн-режим сам по собі не зберігає доступ до мікрофона, якщо браузер/ОС його заборонили.

Локальний журнал вимірювань і профілі залишаються у браузерному сховищі. Перед очищенням даних браузера експортуй CSV та власні JSON-профілі.

## Локальна перевірка

```sh
npm ci
npm test
npm run build
npm run build:pages
npm run preview
```

Production Pages output створюється у `dist/` із base path `/natural-tuner/`. Для перевірки service worker потрібно відкривати production preview/Pages через HTTPS або localhost, а не напряму відкривати HTML через `file://`.

## Увімкнення GitHub Pages у репозиторії

Workflow `.github/workflows/deploy-pages.yml` використовує `actions/configure-pages`, `upload-pages-artifact` та `deploy-pages`. GitHub API на момент першого запуску повернув 404 для Pages site, тобто сайт ще не створено/не активовано.

Одноразово відкрий:

1. `juv4uk/natural-tuner` → **Settings** → **Pages**.
2. У **Build and deployment** обери **Source: GitHub Actions**.
3. Після цього повторно запусти workflow **Deploy GitHub Pages** (Actions → Deploy GitHub Pages → Run workflow) або зроби push у `main`.

Тільки після успішного deploy job можна вважати сайт опублікованим. Очікувана адреса проєктного сайту: `https://juv4uk.github.io/natural-tuner/`.


## Android APK (Capacitor)

За підтвердженим запитом власника додано нативну Android-обгортку через Capacitor. Це відхилення від початкового PWA-only критерію issue #3; PWA лишається основним веб-шляхом.

### Що додано

- `capacitor.config.ts` — `appId=com.juv4uk.naturaltuner`, `webDir=dist`, `androidScheme=https`.
- `android/` — нативний Android-проєкт Capacitor.
- Дозволи Android: `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`.
- Скрипти: `npm run cap:sync`, `npm run cap:open`, `npm run android:debug`.

### Локальна збірка debug APK

Потрібні JDK 17+ і Android SDK (platform-tools, platforms;android-36, build-tools;36.0.0 або сумісні з проєктом).

```powershell
$env:JAVA_HOME="C:\Program Files\Microsoft\jdk-25.0.5.102-hotspot"
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
$env:Path="$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
npm run android:debug
```

Результат: `android/app/build/outputs/apk/debug/app-debug.apk`.

### Примітки

- Debug APK не призначений для Play Store.
- Release потребує keystore, signing config, перевірки `versionCode/versionName`, політики приватності та мікрофона.
- Перед публікацією перевірити роботу мікрофона на реальному пристрої: дозвіл має запитуватися лише після дії користувача.
