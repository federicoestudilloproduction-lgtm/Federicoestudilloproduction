# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

- `flexxo/`: Flexxo Casino, a play-money casino site with seven original
  games, a wallet, rewards, a Club and provably fair results. See
  `flexxo/README.md`. It shares its logo and green with the separate Flexxo
  sports and trading site, which lives in another project.

## Stack

- Plain HTML, CSS and JavaScript modules. No framework, no build step, no
  dependencies.
- Hash routing (`#lobby`, `#surge`, ...), state in localStorage.
- Font: Archivo, self-hosted in `flexxo/assets/fonts/`.
- Preview: a private Claude artifact. Do not deploy it to Netlify or any
  other host unless the user asks.

## Commands

- Run locally: `cd flexxo && python3 -m http.server 8765`, then open
  http://localhost:8765 (it must be http or https, not a file:// page).
- Regenerate Cascade's payout tables: `node flexxo/tools/cascade-tables.js`.
- No tests or linter yet.

## Design rules for flexxo

- No colour-wash or rainbow gradients, no glass blur, no pills around static
  text. Depth comes from lit top edges and soft shadows.
- Interface motion: 100/150/200/300ms, ease-out in, ease-in out, transform
  and opacity only, no bounce. Game animations are content and may run
  longer. Every animation respects reduced motion and the Animations
  preference.
- It must not look like the trading site: no price tickers, sparklines or
  line charts.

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
