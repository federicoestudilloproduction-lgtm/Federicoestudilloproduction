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
  sessions. GitHub is the source of truth.
- Commit and push finished work before a session ends. Cloud session machines
  are temporary, and anything not pushed is lost.
- Keep project-wide Claude settings in the repository so they travel with it:
  this file, `.claude/settings.json`, `.claude/skills/` and `.mcp.json`.
  Personal settings in `~/.claude` stay on one machine.

## Rules

- The default branch is `main`.
- The repository is public. Never commit API keys, passwords, `.env` files or
  other secrets.
