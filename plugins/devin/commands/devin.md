---
description: Hand a task to Devin (starts a Devin session)
argument-hint: <task for Devin>
---

The user wants to delegate this task to Devin:

$ARGUMENTS

1. If the task is empty or too vague for an autonomous engineer, ask one focused question first.
2. Turn it into a self-contained Devin prompt: the repository (owner/name), the goal, relevant context from this conversation or codebase, acceptance criteria, and whether Devin should open a pull request.
3. Call `devin_create_session` with that prompt and a short title.
4. Reply with the session URL and a one-line summary of what Devin was asked to do. Mention that `/devin-status` checks on it.
