#!/usr/bin/env bash
# Перевірка файлових перетинів із відкритими PR перед створенням нового PR.
# Скрипт лише показує перетини; рішення про дублікат залишається за людиною.
#
# Використання:
#   git fetch origin
#   scripts/check-duplicate-prs.sh
#   scripts/check-duplicate-prs.sh --strict
#   BASE_REF=upstream/main scripts/check-duplicate-prs.sh
#
# --strict повертає код 1, якщо знайдено PR із перетином файлів.

set -euo pipefail
export LC_ALL=C

strict=0
for arg in "$@"; do
  case "$arg" in
    --strict) strict=1 ;;
    -h|--help)
      sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Невідомий аргумент: $arg" >&2
      exit 2
      ;;
  esac
done

if ! command -v git >/dev/null 2>&1; then
  echo "Потрібен git." >&2
  exit 2
fi
if ! command -v gh >/dev/null 2>&1; then
  echo "Потрібен GitHub CLI (gh)." >&2
  exit 2
fi
if ! gh auth status >/dev/null 2>&1; then
  echo "GitHub CLI не автентифікований. Виконай gh auth login." >&2
  exit 2
fi

base="$(printenv BASE_REF || true)"
if [ -z "$base" ]; then
  base="origin/main"
fi
if ! git rev-parse --verify "$base^{commit}" >/dev/null 2>&1; then
  echo "Базове посилання '$base' не знайдене. Спочатку виконай git fetch origin або встанови BASE_REF." >&2
  exit 2
fi

changed="$(git diff --name-only "$base"...HEAD)"
if [ -z "$changed" ]; then
  echo "Немає змінених файлів відносно $base — перевіряти нічого."
  exit 0
fi

echo "Змінено файлів: $(printf '%s\n' "$changed" | wc -l | tr -d ' ')"
echo

current_branch="$(git symbolic-ref --short HEAD 2>/dev/null || git rev-parse --short HEAD)"
overlap=0

pr_list="$(gh pr list --state open --limit 1000 --json number,headRefName,title \
  --jq '.[] | [(.number|tostring), .headRefName, .title] | @tsv')" || {
  echo "Не вдалося отримати список відкритих PR через gh." >&2
  exit 2
}

if [ -n "$pr_list" ]; then
  while IFS=$'\t' read -r number head title; do
    [ -z "$number" ] && continue
    [ "$head" = "$current_branch" ] && continue

    files="$(gh pr view "$number" --json files --jq '.files[].path')" || {
      echo "Не вдалося прочитати файли PR #$number." >&2
      exit 2
    }
    [ -z "$files" ] && continue

    shared="$(comm -12 \
      <(printf '%s\n' "$changed" | sort -u) \
      <(printf '%s\n' "$files" | sort -u) || true)"

    if [ -n "$shared" ]; then
      overlap=$((overlap + 1))
      echo "PR #$number ($head) — $title"
      printf '%s\n' "$shared" | sed 's/^/    спільний файл: /'
      echo
    fi
  done <<< "$pr_list"
fi

if [ "$overlap" -eq 0 ]; then
  echo "Перетину з відкритими PR не знайдено."
  exit 0
fi

echo "Перетин є у $overlap PR. Перевір, чи це та сама робота, та узгодь її з авторами."
if [ "$strict" -eq 1 ]; then
  exit 1
fi
