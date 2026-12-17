# Claude Code → WhatsApp alerts

Tells the person running an agent when it needs them, on the phone in their
pocket. Two hooks fire without the model's involvement — one when Claude is
blocked waiting for a person, one when a long task finishes — and a
`send_alert` tool covers the cases only the model can judge.

```
/plugin marketplace add kunshort/wavesenda-claude
/plugin install wavesenda-alerts@wavesenda
```

The key goes in the environment, not the config:

```sh
export WAVESENDA_API_KEY=ws_live_…
```

The console's **Connect to Claude** button issues a key already bound to a
destination and hands back both lines ready to paste.

## What arrives

```
*Claude Code* · Waiting for you

💬 Claude needs your permission to run git push
📂 wavesend · main
💻 MacBook-Pro-de-USER
↩️ claude --resume 30e0c447-3a95-488c-8c42-061763e4f44c
```

The resume line is the point. A notification saying an agent is stuck is a
worry; one that hands back the command to pick it up is an action. The full
session id is carried rather than a readable prefix because the line is meant
to be pasted.

## Why it cannot message your customers

The key the plugin holds carries one scope, `alerts:send`, and the destination
is fixed on the key before it is issued. `POST /v1/alerts/` has no recipient
field, so there is nothing for a leaked key to point at — the worst it can do
is make its owner's own phone buzz.

That is also why `send_alert` is available while `send_message` stays behind
`WAVESENDA_ALLOW_SEND`. They are different powers wearing similar words.

## Why `Stop` does not alert every turn

A `Stop` hook fires at the end of every reply, and a phone that buzzes per turn
gets silenced within the hour. The script reads the transcript and alerts only
when the person has been away longer than `WAVESENDA_ALERT_MIN_SECONDS`
(default 180) — measured from the last thing *they* typed, with tool results
ignored, because a long task is mostly tool results and would otherwise look
like somebody actively typing.

## The ceiling

An account is held to 20 alerts an hour (`ALERTS_MAX_PER_HOUR`). Over it, alerts
are counted rather than sent, and the next one through says how many were
missed. An agent in a retry loop is exactly the four-hundred-an-hour traffic
that gets a WhatsApp number banned, and the number it would burn is the one the
business runs on.

Being over the ceiling answers `202`, not `429`: a hook that saw an error would
retry, and spend the hour hammering a limit that is already full.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `WAVESENDA_API_KEY` | — | Required. A key with `alerts:send` and a destination. |
| `WAVESENDA_BASE_URL` | `https://api.wavesenda.com/api/v1` | Point at your own deployment. |
| `WAVESENDA_ALERT_MIN_SECONDS` | `180` | How long a turn must run before finishing is worth an alert. |

## Tests

```sh
make test-claude
```

Covers the transcript reading, which is the part that can be quietly wrong: get
the idle clock wrong and either every turn alerts or none of them do, and both
failures look like "the integration isn't working" long after anybody is
watching.

## Publishing

This directory is a complete marketplace: the manifest beside this file points
at `./wavesenda-alerts`, so nothing outside it is needed. That is what makes
the mirror a subtree split rather than a copy.

```sh
git subtree split --prefix=integrations/claude -b claude-plugin
git push git@github.com:kunshort/wavesenda-claude.git claude-plugin:main
```

Re-run both lines on each release. This repository stays authoritative — it is
where `make test-claude` runs — and the public one is only a view of this
directory, so the two cannot drift.

Installing from a checkout, without the public repository, takes a path:

```
/plugin marketplace add ./integrations/claude
```

The plugin's MCP server is the published `@kunshort/wavesenda-mcp`, not the
source in `sdks/mcp`. A release that changes a tool has to publish that package
too, or an installed plugin will keep running the previous one. The hooks are
unaffected — they call the API directly and never load the MCP server.
