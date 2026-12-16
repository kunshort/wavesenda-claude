/**
 * Reading a Claude Code transcript.
 *
 * A `Stop` hook says only that a turn ended. The two things an alert actually
 * needs — what the agent last said, and whether the person has been away long
 * enough to want telling — are both in the transcript, so they are read from
 * there rather than invented.
 */

import { readFileSync } from 'node:fs'

/** Every text block of one entry's content, joined. */
export function textOf(entry) {
  const content = entry?.message?.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join(' ')
    .trim()
}

/** Whether a `user` entry is a tool result rather than somebody typing. */
export function isToolResult(entry) {
  const content = entry?.message?.content
  return Array.isArray(content) && content.some((part) => part?.type === 'tool_result')
}

export function parse(lines, now = Date.now()) {
  let text = ''
  let lastUserAt = null

  for (const line of lines) {
    if (!line.trim()) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }

    if (entry.type === 'assistant') {
      const candidate = textOf(entry)
      // Keep overwriting: the last non-empty assistant text is what the person
      // would have read on screen. A turn ending in a tool call leaves an empty
      // final entry, and the words before it are still the answer.
      if (candidate) text = candidate
    } else if (entry.type === 'user' && !isToolResult(entry)) {
      // Somebody typed, so anything the agent said before it is already read.
      if (entry.timestamp) lastUserAt = entry.timestamp
      text = ''
    }
  }

  const idleSeconds =
    lastUserAt === null ? Infinity : (now - new Date(lastUserAt).getTime()) / 1000

  return { text, idleSeconds }
}

export function readTranscript(path, now = Date.now()) {
  if (!path) return { text: '', idleSeconds: Infinity }
  try {
    return parse(readFileSync(path, 'utf8').split('\n'), now)
  } catch {
    // A missing or unreadable transcript must not stop the alert: an infinite
    // idle time means a `Stop` still reports, just without the detail.
    return { text: '', idleSeconds: Infinity }
  }
}
