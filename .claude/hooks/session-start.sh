#!/usr/bin/env bash
# SessionStart: in ra ngữ cảnh nhanh (stdout được thêm vào context của Claude).
cd "$CLAUDE_PROJECT_DIR" || exit 0
echo "== COFFEEPOS context =="
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Branch: $(git branch --show-current)"
  echo "Thay đổi chưa commit:"; git status --short | head -20
fi
[ -f package.json ] && echo "Scripts: $(jq -r '.scripts | keys | join(", ")' package.json 2>/dev/null)"
exit 0
