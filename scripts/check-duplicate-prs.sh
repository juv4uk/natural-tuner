#!/usr/bin/env bash
# Перевірка на дублікати перед відкриттям PR.
#
# Причина існування: за один день у цьому репозиторії відкрилося три родини
# PR на ту саму роботу — навігація колом (#12 і #20), виправлення маркерів
# конфлікту (#69 і мій), кадри з відео FaaR. Кожна пара — це чиясь втрачена
# година і чийсь merge-конфлікт.
#
# Скрипт показує, які відкриті PR зачіпають ті самі файли, що й ваша зміна.
# Він **не блокує** нічого: рішення лишається за людиною, бо іноді перетин
# файлів неминучий, а іноді це справжній дублікат.
#
# Використання:
#   scripts/check-duplicate-prs.sh            # порівняти з origin/main
#   scripts/check-duplicate-prs.sh --strict   # код 1, якщо є перетин

set -euo pipefail

strict=0
for arg in "$@"; do
  case "$arg" in
    --strict) strict=1 ;;
    -h|--help)
      sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $arg" >&2
      exit 2
      ;;
  esac
done

if ! command -v gh >/dev/null 2>&1; then
  echo "Потрібен gh (GitHub CLI)." >&2
  exit 2
fi

base="${BASE_REF:-origin/main}"
changed="$(git diff --name-only "$base"...HEAD 2>/dev/null || true)"

if [ -z "$changed" ]; then
  echo "Немає змін відносно $base — перевіряти нічого."
  exit 0
fi

echo "Змінено файлів: $(printf '%s\n' "$changed" | wc -l | tr -d ' ')"
echo

overlap=0
current_branch="$(git rev-parse --abbrev-ref HEAD)"

# Відкриті PR: номер, гілка, назва і перелік файлів.
while IFS=$'\t' read -r number head title; do
  [ -z "${number:-}" ] && continue
  if [ "$head" = "$current_branch" ]; then
    continue
  fi

  files="$(gh pr view "$number" --json files --jq '.files[].path' 2>/dev/null || true)"
  [ -z "$files" ] && continue

  shared="$(comm -12 <(printf '%s\n' "$changed" | sort -u) <(printf '%s\n' "$files" | sort -u) || true)"
  if [ -n "$shared" ]; then
    overlap=$((overlap + 1))
    echo "PR #$number ($head) — $title"
    printf '%s\n' "$shared" | sed 's/^/    спільний файл: /'
    echo
  fi
done < <(gh pr list --state open --limit 60 --json number,headRefName,title \
          --jq '.[] | [(.number|tostring), .headRefName, .title] | @tsv')

if [ "$overlap" -eq 0 ]; then
  echo "Перетину з відкритими PR не знайдено."
  exit 0
fi

echo "Перетин є у $overlap PR. Прочитайте їхні назви: якщо робота та сама —"
echo "закрийте свій PR як дублікат або домовтеся в коментарі."

if [ "$strict" -eq 1 ]; then
  exit 1
fi
