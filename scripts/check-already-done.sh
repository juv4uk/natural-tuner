#!/usr/bin/env bash
# Чи не зроблено це вже? Пошук за темою по злитому, відкритому й заявленому.
#
# Причина існування. `check-duplicate-prs.sh` дивиться, які **відкриті** PR
# зачіпають ті самі файли. Це ловить одночасну роботу, але не ловить інше:
# роботу, яку **вже злили**, поки ви її писали.
#
# Так було чотири рази за одну сесію: пошук основи за непарними частковими
# (злито в #172, коли я писав свою версію), дослідження задніх отворів (злито
# в fd47558 за годину до мого), і двічі — виправлення, які вже стояли на main.
# Кожен раз це година роботи в кошик і зайвий merge-конфлікт.
#
# Скрипт нічого не блокує. Він показує, що вже є, і дає вам вирішити.
#
# Використання:
#   scripts/check-already-done.sh отвір палець
#   scripts/check-already-done.sh --days 14 "непарн частков"
#
# Коди виходу: 0 — нічого не знайдено; 1 — знайдено (лише з --strict).

set -uo pipefail

days=7
strict=0
terms=()
while [ $# -gt 0 ]; do
  case "$1" in
    --days) days="$2"; shift 2 ;;
    --strict) strict=1; shift ;;
    -h|--help) sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) terms+=("$1"); shift ;;
  esac
done

if [ ${#terms[@]} -eq 0 ]; then
  echo "Вкажіть хоч одне слово теми. Наприклад: $0 отвір палець" >&2
  exit 2
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "Потрібен gh (GitHub CLI)." >&2
  exit 2
fi

found=0
# A source that could not be queried is NOT the same as a source that had nothing.
# Reporting "тема вільна" after a failed API call is the worst answer this script can
# give: it tells you to start work that may already be finished.
unavailable=()
pattern=$(IFS='|'; echo "${terms[*]}")

echo "== Злито в main за останні $days днів"
# A fresh CI checkout often has no `origin/main` — a shallow clone, or a detached HEAD.
# Falling back keeps the guard useful there instead of declaring the source unavailable.
base=""
for candidate in origin/main main HEAD; do
  if git rev-parse --verify --quiet "$candidate" >/dev/null 2>&1; then base="$candidate"; break; fi
done
if [ -z "$base" ]; then
  unavailable+=("злиті коміти (git log: немає жодної гілки)")
  merged=""
elif ! merged=$(git log --since="${days} days ago" --pretty='%h %s' "$base" 2>/dev/null); then
  unavailable+=("злиті коміти (git log)")
  merged=""
fi
merged=$(printf '%s\n' "$merged" | grep -Ei "$pattern" || true)
if [ -n "$merged" ]; then
  found=1
  echo "$merged" | sed 's/^/   /'
else
  echo "   нічого"
fi

echo
echo "== Відкриті PR"
if ! prs_raw=$(gh pr list --state open --limit 60 --json number,title,headRefName \
  --jq '.[] | "#\(.number) \(.title)"' 2>/dev/null); then
  unavailable+=("відкриті PR (gh)")
  prs=""
else
  prs=$(printf '%s\n' "$prs_raw" | grep -Ei "$pattern" || true)
fi
if [ -n "${prs:-}" ]; then
  found=1
  echo "$prs" | sed 's/^/   /'
else
  echo "   нічого"
fi

echo
echo "== Відкриті задачі"
if ! issues_raw=$(gh issue list --state open --limit 60 --json number,title \
  --jq '.[] | "#\(.number) \(.title)"' 2>/dev/null); then
  unavailable+=("відкриті задачі (gh)")
  issues=""
else
  issues=$(printf '%s\n' "$issues_raw" | grep -Ei "$pattern" || true)
fi
if [ -n "${issues:-}" ]; then
  found=1
  echo "$issues" | sed 's/^/   /'
else
  echo "   нічого"
fi

echo
echo "== Заявки на дошці"
board=$(grep -Ei "$pattern" docs/COORDINATION.md 2>/dev/null | grep '^|' || true)
if [ -n "$board" ]; then
  found=1
  echo "$board" | sed 's/^/   /'
else
  echo "   нічого"
fi

echo
echo "== Файли, чиї назви збігаються"
files=$(find docs src scripts tests -type f 2>/dev/null | grep -Ei "$pattern" || true)
if [ -n "$files" ]; then
  found=1
  echo "$files" | sed 's/^/   /'
else
  echo "   нічого"
fi

# Пошук за назвами файлів не знаходить роботу, чиї назви латиницею, а вміст
# українською — а це тут типовий випадок: BANSAX_THUMB_HOLES_RESEARCH.md
# містить слово «отвір» десятки разів, а назва його не містить.
echo
echo "== Документи, у тексті яких є ці слова"
hits=$(grep -rliE "$pattern" docs/*.md 2>/dev/null || true)
if [ -n "$hits" ]; then
  found=1
  for file in $hits; do
    count=$(grep -ciE "$pattern" "$file" 2>/dev/null || echo 0)
    echo "   $file ($count згадок)"
  done
else
  echo "   нічого"
fi

echo
if [ ${#unavailable[@]} -gt 0 ]; then
  echo "УВАГА: частину джерел не вдалося перевірити:"
  for source in "${unavailable[@]}"; do
    echo "   - $source"
  done
  echo
  echo "Це НЕ означає, що тема вільна. Політика виходу, ліміт API або мережа"
  echo "можуть ховати вже зроблену роботу. Повторіть пізніше або перевірте вручну."
  [ "$found" -eq 1 ] && echo "Те, що вдалося знайти, — вище."
  exit 3
fi

if [ "$found" -eq 1 ]; then
  echo "Щось уже є. Прочитайте це перед тим, як писати своє."
  [ "$strict" -eq 1 ] && exit 1
else
  echo "Нічого не знайдено — схоже, тема вільна."
fi
exit 0
