# Паспорт саксафона-бансурі в Natural Tuner — Implementation Plan

> **For agentic workers:** Виконувати inline у цій гілці; кроки позначені checkbox-списком.

**Goal:** Додати в Natural Tuner згортану українську секцію з повним паспортом експериментального саксафона-бансурі.

**Architecture:** Семантичний HTML `details/summary` у `index.html`, стилі секції у `src/styles.css`, окремий Markdown-паспорт у `docs/SAXOPHONE_BANSURI.md`. Аудіологіка й стан тюнера не змінюються.

**Tech Stack:** HTML, CSS, Markdown, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-saxophone-bansuri-design.md`

## Global Constraints

- Український інтерфейс і документація.
- Без нових залежностей.
- Основний тюнер лишається першим робочим інструментом; паспорт згорнутий за замовчуванням.
- 9 отворів — план, не факт готової конструкції.
- 180/194,4 Гц — цілі з таблиці, не твердження про вже налаштовані ноти.
- Частоти 169–709 Гц — повідомлені режими експериментів; не плутати з одночасними спектральними піками.
- Ніяких непідтверджених місць/діаметрів отворів і ніякої зміни аудіодетектора.

## Review Focus

- Відкривання/закривання секції клавіатурою: нативний `details/summary` має це забезпечувати.
- Дуже вузький екран: таблиця частот має не створювати горизонтального overflow.
- Зміни без JavaScript: весь паспорт лишається доступним у HTML та офлайн-кешованій оболонці.
- Відмінність фізичної й акустичної довжини: текст не називає суму 55 см акустичною довжиною.
- Історичні режими: текст не представляє 480 Гц третьою гармонікою 177,5 Гц.

---

### Task 1: Додати паспорт інструмента

**Files:**
- Create: `tests/saxophone-bansuri.test.ts`
- Modify: `index.html`
- Modify: `src/styles.css`
- Create: `docs/SAXOPHONE_BANSURI.md`
- Modify: `docs/COORDINATION.md`

**Interfaces:**
- Нативний блок `<details id="saxophone-bansuri" class="panel instrument-panel">`.
- Нативний `<summary class="instrument-summary">` як доступний перемикач.
- Дані статичні; ніяких JS API або localStorage.

- [x] **Step 1: Write the failing UI-contract test.**
  Додати тести, які читають `index.html` і перевіряють наявність секції, нативного disclosure, PE100/25,2 мм/44 см/11 см, 9-отворної саме планованої схеми, цілей 180/194,4 Гц, вимірюваних діапазонів 177–178/478–482/702–709 Гц та застережень про 4:1 як спостереження і фізичну довжину як не акустичну.

- [x] **Step 2: Run the test and verify expected failure.**
  Run: `npm test -- tests/saxophone-bansuri.test.ts`
  Expected: FAIL because the dossier section does not yet exist.

- [x] **Step 3: Implement the minimal passport section and styles.**
  Додати згорнуту за замовчуванням секцію після вступу й перед тюнером; CSS має складатися в одну колонку на вузькому екрані. Додати повний Markdown-паспорт у `docs/SAXOPHONE_BANSURI.md`. Логіку `src/main.ts` не змінювати.

- [x] **Step 4: Run focused and full verification.**
  Run: `npm test -- tests/saxophone-bansuri.test.ts`
  Expected: PASS.
  Run: `npm test`
  Expected: all tests PASS.
  Run: `npm run build`
  Expected: TypeScript and Vite production build PASS.
  Run: `npm run build:pages`
  Expected: GitHub Pages base-path build PASS.

- [x] **Step 5: Review and commit.**
  Перевірити diff на точність вимірювань/гіпотез і відсутність змін аудіологіки; commit message: `Додати паспорт саксафона-бансурі до тюнера`.


## Final verification

- [x] CI for final head: `npm test` (111 tests), `npm run build`, `npm run build:pages` — success in [run 46907541536](https://github.com/juv4uk/natural-tuner/actions/runs/46907541536).
