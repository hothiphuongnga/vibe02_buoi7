#!/usr/bin/env bash
# PreToolUse (Edit|Write): chặn Claude sửa file nhạy cảm.
# Exit 2 = chặn, nội dung stderr được gửi lại cho Claude.
input=$(cat)
file=$(echo "$input" | jq -r '.tool_input.file_path // empty')
[ -z "$file" ] && exit 0

case "$file" in
  *.env|*.env.*|*/.git/*|*package-lock.json|*pnpm-lock.yaml|*yarn.lock)
    echo "Chặn: không được sửa trực tiếp file nhạy cảm/tự sinh: $file" >&2
    exit 2 ;;
esac
exit 0
