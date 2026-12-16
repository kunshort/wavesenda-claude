import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isToolResult, parse, textOf } from '../scripts/transcript.mjs'

const NOW = new Date('2026-12-16T12:00:00Z').getTime()

function entry(object) {
  return JSON.stringify(object)
}

test('the last thing the agent said is what the alert reports', () => {
  const { text } = parse(
    [
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'First' }] } }),
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'Second' }] } }),
    ],
    NOW,
  )

  assert.equal(text, 'Second')
})

test('a turn ending in a tool call still reports the words before it', () => {
  const { text } = parse(
    [
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'Running tests' }] } }),
      entry({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }),
    ],
    NOW,
  )

  assert.equal(text, 'Running tests')
})

test('a tool result is not somebody typing', () => {
  const result = { type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } }

  assert.equal(isToolResult(result), true)
  assert.equal(isToolResult({ type: 'user', message: { content: 'hello' } }), false)
})

test('idle time is measured from the last thing a person typed', () => {
  const { idleSeconds } = parse(
    [
      entry({
        type: 'user',
        message: { content: 'go' },
        timestamp: '2026-12-16T11:55:00Z',
      }),
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'Done' }] } }),
    ],
    NOW,
  )

  assert.equal(idleSeconds, 300)
})

test('a tool result does not reset the idle clock', () => {
  /* Otherwise a long task full of tool calls looks like somebody actively
     typing, and the alert never fires — the exact case it exists for. */
  const { idleSeconds } = parse(
    [
      entry({ type: 'user', message: { content: 'go' }, timestamp: '2026-12-16T11:50:00Z' }),
      entry({
        type: 'user',
        message: { content: [{ type: 'tool_result', content: 'ok' }] },
        timestamp: '2026-12-16T11:59:00Z',
      }),
    ],
    NOW,
  )

  assert.equal(idleSeconds, 600)
})

test('what the agent said before a person replied is already read', () => {
  const { text } = parse(
    [
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'Old news' }] } }),
      entry({ type: 'user', message: { content: 'thanks' }, timestamp: '2026-12-16T11:59:00Z' }),
    ],
    NOW,
  )

  assert.equal(text, '')
})

test('a half-written line does not take the whole transcript down', () => {
  const { text } = parse(
    [
      entry({ type: 'assistant', message: { content: [{ type: 'text', text: 'Fine' }] } }),
      '{"type":"assistant","message":{"content":[{"type":"te',
    ],
    NOW,
  )

  assert.equal(text, 'Fine')
})

test('a transcript nobody has typed into reads as infinitely idle', () => {
  assert.equal(parse([], NOW).idleSeconds, Infinity)
})

test('string content is read as well as block content', () => {
  assert.equal(textOf({ message: { content: 'plain' } }), 'plain')
  assert.equal(textOf({ message: { content: null } }), '')
  assert.equal(textOf({}), '')
})
