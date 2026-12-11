# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A website. The repository is new and holds only a README so far.

## Stack

Not chosen yet. When a framework, build tool or hosting provider is picked,
record it here.

## Commands

None yet. Add the install, dev server, build and test commands here once they
exist.

## Working across machines

- This project is opened from more than one PC and from Claude Code cloud
  sessions. GitHub is the source of truth, and every copy is kept in sync
  with it.
- Downloading: when a session starts or resumes, the hook in
  `.claude/hooks/session-start.sh` fetches from GitHub and fast-forwards this
  checkout. It never overwrites local changes or merges diverged work. Read
  its "GitHub sync:" lines. If it could not update, found diverged work, or
  found changes it could not apply, tell the user before starting work.
- Uploading: when a change is finished, commit it and push it to GitHub
  right away, without waiting to be asked. Cloud session machines are
  temporary, and anything not pushed is lost.
- Work pushed to a branch other than `main` reaches the other PCs only once
  it is merged into `main`. When such work is done, tell the user and offer
  to open a pull request.
- Keep project-wide Claude settings in the repository so they travel with it:
  this file, `.claude/settings.json`, `.claude/hooks/`, `.claude/skills/`
  and `.mcp.json`. Personal settings in `~/.claude` stay on one machine.
- Shell scripts must keep Unix line endings (set in `.gitattributes`) so the
  hook also runs on Windows.

## Rules

- The default branch is `main`.
- The repository is public. Never commit API keys, passwords, `.env` files or
  other secrets.
