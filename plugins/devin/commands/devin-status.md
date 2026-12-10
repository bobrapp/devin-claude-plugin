---
description: Check on Devin sessions (all recent, or one by id)
argument-hint: [session_id]
---

$ARGUMENTS

If a session id was given, call `devin_get_session` for it and report: status, what Devin last said, and any PR link. If Devin is blocked waiting on input, show its question and offer to answer it with `devin_send_message`.

If no id was given, call `devin_list_sessions` (limit 10) and show a compact table: title, status, updated, URL. Call out any session that is blocked.
