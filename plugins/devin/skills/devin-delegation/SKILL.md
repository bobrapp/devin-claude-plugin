---
name: devin-delegation
description: Use when the user wants to hand off, delegate, or offload a coding task to Devin, asks what Devin is working on, or wants to reply to or unblock a Devin session.
---

# Delegating to Devin

Devin (by Cognition) is an autonomous software engineer that works asynchronously in its own cloud machine. This plugin exposes it through the `devin` MCP server:

| Tool | Use |
| --- | --- |
| `devin_create_session` | Start Devin on a task. Returns session id + URL. |
| `devin_get_session` | Status, latest messages, PR link. |
| `devin_list_sessions` | Recent sessions. |
| `devin_send_message` | Answer / redirect a running session. |

## Rules
- Sessions spend the user's ACUs. Only create one when the user asked to involve Devin; never retry a create to "be safe" — check `devin_list_sessions` first.
- Devin can't see this conversation or local files. Write prompts that stand alone: repo `owner/name`, branch, the problem, relevant file paths, acceptance criteria, and "open a PR when done" if wanted.
- Good fits: well-scoped tickets, migrations, test backfills, bug fixes with a repro. Keep exploratory or design-heavy work here in Claude Code.
- Devin is async. After creating a session, give the user the URL and move on; don't poll in a tight loop. Check status when asked or when it makes sense.
- A status of `blocked` usually means Devin is waiting on the user — surface its question.
