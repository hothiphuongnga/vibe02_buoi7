#!/usr/bin/env bash
# PostToolUse (Edit|Write): tự format file vừa sửa bằng Prettier (nếu dự án có cài).
input=$(cat)
file=$(echo "$input" | jq -r '.tool_input.file_path // empty')
[ -z "$file" ] || [ ! -f "$file" ] && exit 0

case "$file" in
  *.js|*.jsx|*.ts|*.tsx|*.css|*.scss|*.html|*.json|*.md)
    cd "$CLAUDE_PROJECT_DIR" || exit 0
    if [ -x node_modules/.bin/prettier ]; then
      node_modules/.bin/prettier --write "$file" >/dev/null 2>&1
    fi ;;
esac
exit 0
