---
name: alerting
description: Send the operator a WhatsApp alert when something genuinely needs them away from the terminal. Use when a long task finishes, a deploy or migration fails, or you are blocked and cannot continue without a decision.
---

# Alerting someone who is not at the terminal

The `send_alert` tool reaches one address — the operator of this WaveSenda
account, chosen when the key was issued. It takes no recipient and cannot reach
anybody else.

## When to send one

Send an alert when **a person who walked away needs to come back**:

- A long-running task finished and nothing further can happen without them.
- A deploy, migration, or release failed in a way you cannot fix yourself.
- You are blocked on a decision only they can make, and you have no way to ask.
- Something you were asked to watch has changed.

## When not to

Most turns do not warrant one. A phone that buzzes for everything gets silenced,
and then the one alert that mattered is missed with all the rest.

- Not to confirm you finished something they are sitting there watching.
- Not for progress — "starting step 3 of 5" is a terminal line, not a message.
- Not for anything they will see the moment they look at the screen.
- Not twice for the same thing.

The `Notification` and `Stop` hooks in this plugin already alert on being
blocked and on long tasks finishing. Those fire without you, so do not send an
alert for either — you would send a second one.

## Writing the text

The reader is looking at a lock screen, away from the machine, possibly hours
later. Lead with what happened and name the thing:

> Migration 0004 failed on staging — duplicate key on `wa_session.name`.

Not:

> The task encountered an error during execution.

Keep it to one or two lines. The alert already carries the project, branch,
host and a `claude --resume` line, so do not repeat any of them in the text.

Pass `session_id` whenever you know it: it becomes the resume command, which is
the one thing that turns a notification into an action.

## When it does not arrive

If the tool answers `over_ceiling`, the account is over its hourly alert limit
and the alert was deliberately not sent. Do not retry — say so in the terminal
instead. The next alert that does go out reports how many were missed.
