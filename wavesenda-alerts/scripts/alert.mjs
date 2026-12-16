#!/usr/bin/env node
/**
 * Turns a Claude Code hook event into a WhatsApp alert.
 *
 * Reads the hook payload on stdin, works out whether this event is worth
 * interrupting somebody for, and posts one line to WaveSenda. The destination
 * is fixed on the API key, so this script never chooses a recipient.
 *
 * It always exits 0. A `Stop` hook that exits non-zero blocks Claude from
 * stopping, and an alerting integration that can wedge the agent it is
 * reporting on is worse than no alerting at all.
 */

import { execFileSync } from 'node:child_process'
import { basename } from 'node:path'
import { hostname } from 'node:os'

import { readTranscript } from './transcript.mjs'

const API_KEY = process.env.WAVESENDA_API_KEY
const BASE_URL = (process.env.WAVESENDA_BASE_URL || 'https://api.wavesenda.com/api/v1').replace(
  /\/$/,
  '',
)

// A Stop fires at the end of every turn, including the ten-second ones. Nobody
// wants a WhatsApp message per reply, so a finish only alerts when the turn ran
// long enough that the person plausibly walked away from it.
const MIN_SECONDS = Number(process.env.WAVESENDA_ALERT_MIN_SECONDS ?? 180)

function log(message) {
  // stderr: a hook's stdout can be fed back to the model.
  process.stderr.write(`wavesenda-alerts: ${message}\n`)
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

/** The branch, or "" outside a repository. Never throws. */
function branchOf(cwd) {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
    }).trim()
  } catch {
    return ''
  }
}

async function main() {
  if (!API_KEY) {
    log('WAVESENDA_API_KEY is not set — no alert sent.')
    return
  }

  let payload
  try {
    payload = JSON.parse(await readStdin())
  } catch {
    log('could not parse the hook payload.')
    return
  }

  const event = payload.hook_event_name
  const cwd = payload.cwd || process.cwd()
  const transcript = readTranscript(payload.transcript_path)

  let kind
  let text

  if (event === 'Notification') {
    // Claude is waiting on a person — for permission, or because it has been
    // idle. This is the whole reason the integration exists, so it is never
    // rate-gated here; the server's hourly ceiling is the only brake.
    kind = 'waiting'
    text = payload.message || 'Claude Code needs you.'
  } else if (event === 'Stop') {
    if (transcript.idleSeconds < MIN_SECONDS) {
      log(`turn took ${Math.round(transcript.idleSeconds)}s — too short to alert.`)
      return
    }
    kind = 'finished'
    text = transcript.text || 'Finished, with nothing to report.'
  } else {
    log(`nothing to do for ${event}.`)
    return
  }

  const body = {
    text,
    event: kind,
    source: 'Claude Code',
    session_id: payload.session_id || '',
    project: basename(cwd),
    directory: cwd,
    branch: branchOf(cwd),
    host: hostname(),
  }

  try {
    const response = await fetch(`${BASE_URL}/alerts/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      log(`alert refused (${response.status}) ${detail.slice(0, 200)}`)
      return
    }

    const result = await response.json().catch(() => ({}))
    log(result.status === 'over_ceiling' ? 'over the hourly ceiling' : `sent to ${result.sent_to}`)
  } catch (error) {
    log(`could not reach WaveSenda — ${error.message}`)
  }
}

// Belt and braces around the exit code: anything unhandled still leaves 0.
main()
  .catch((error) => log(`unexpected — ${error?.message ?? error}`))
  .finally(() => process.exit(0))
