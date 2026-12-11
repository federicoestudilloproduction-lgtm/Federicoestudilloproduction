#!/bin/bash
# Brings this checkout up to date with GitHub when a Claude Code session starts
# or resumes, on any PC or in a cloud session.
#
# It only fast-forwards: it never overwrites local changes and never merges
# work that has diverged. Whatever it prints is passed to Claude as context.
# It always exits 0, so a sync problem never stops a session from starting.

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
git remote get-url origin >/dev/null 2>&1 || exit 0

# Fail instead of waiting for a password prompt or a stalled connection.
export GIT_TERMINAL_PROMPT=0
if ! git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=15 fetch --quiet --prune origin 2>/dev/null; then
  echo "GitHub sync: could not reach GitHub, so this checkout was not updated. Tell the user it may be out of date."
  exit 0
fi

branch=$(git symbolic-ref --quiet --short HEAD 2>/dev/null)
if [ -z "$branch" ]; then
  echo "GitHub sync: no branch is checked out (detached HEAD), so nothing was updated."
  exit 0
fi

default=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null)
default=${default#origin/}
default=${default:-main}

# Move HEAD forward to $1 if that is a fast-forward; report the result.
fast_forward() {
  if git merge --ff-only --quiet "$1" >/dev/null 2>&1; then
    echo "GitHub sync: updated $branch with $2 new commit(s) from $1."
  else
    echo "GitHub sync: $1 has $2 new commit(s), but updating $branch would overwrite local changes, so it was left as is. Tell the user before starting work."
  fi
}

# 1. Catch up with this branch's own copy on GitHub.
upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null)
if [ -n "$upstream" ]; then
  read -r ahead behind < <(git rev-list --left-right --count "HEAD...$upstream")
  if [ "$behind" -gt 0 ] && [ "$ahead" -eq 0 ]; then
    fast_forward "$upstream" "$behind"
  elif [ "$behind" -gt 0 ]; then
    echo "GitHub sync: $branch and $upstream have diverged ($ahead local, $behind remote commit(s)). Nothing was changed. Tell the user before starting work."
  fi
fi

# 2. On a branch other than the default one, pick up what was merged there.
if [ "$branch" != "$default" ] && git rev-parse --quiet --verify "origin/$default" >/dev/null; then
  missing=$(git rev-list --count "HEAD..origin/$default")
  if [ "$missing" -gt 0 ]; then
    if [ "$(git rev-list --count "origin/$default..HEAD")" -eq 0 ]; then
      fast_forward "origin/$default" "$missing"
    else
      echo "GitHub sync: origin/$default has $missing commit(s) that $branch does not. Merge origin/$default before work that depends on them."
    fi
  fi
fi

# 3. Point out work that exists only on this machine.
if [ -n "$upstream" ]; then
  unpushed=$(git rev-list --count "$upstream..HEAD")
  [ "$unpushed" -gt 0 ] && echo "GitHub sync: $branch has $unpushed commit(s) not on GitHub yet. Push them once they are ready."
else
  echo "GitHub sync: $branch has never been pushed to GitHub."
fi
[ -n "$(git status --porcelain)" ] && echo "GitHub sync: there are uncommitted changes in this checkout."

exit 0
