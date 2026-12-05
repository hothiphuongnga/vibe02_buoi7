#!/usr/bin/env bash
# PreToolUse (Bash): chặn lệnh nguy hiểm.
input=$(cat)
cmd=$(echo "$input" | jq -r '.tool_input.command // empty')

patterns=(
  'rm -rf /'
  'rm -rf ~'
  'git push --force'
  'git push -f'
  'git reset --hard'
  'DROP DATABASE'
  'DROP TABLE'
)
for p in "${patterns[@]}"; do
  if echo "$cmd" | grep -qiF -- "$p"; then
    echo "Chặn lệnh nguy hiểm: '$p'. Hãy hỏi người dùng trước." >&2
    exit 2
  fi
done
exit 0
