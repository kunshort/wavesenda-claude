import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const plugin = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const marketplace = resolve(plugin, '..')

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

test('the marketplace entry is installable by name', () => {
  /* `claude plugin install <name>@<marketplace>` resolves the name from this
     entry, not from the plugin's own manifest. Without it the marketplace
     still validates and still clones — and every install fails with "not
     found in marketplace", which points at the wrong file entirely. */
  const manifest = read(join(marketplace, '.claude-plugin/marketplace.json'))
  const entry = manifest.plugins[0]
  const plugin = read(join(marketplace, entry.source, '.claude-plugin/plugin.json'))

  assert.equal(entry.name, 'wavesenda-alerts')
  assert.equal(entry.name, plugin.name, 'the two manifests disagree on the name')
  assert.ok(entry.description, 'the gallery shows this')
})

test('the marketplace points at a plugin that is actually there', () => {
  /* A wrong `source` fails at install time on somebody else's machine, which
     is the worst place to find out. It is a relative path, so it broke once
     already when the manifest moved up a directory. */
  const manifest = read(join(marketplace, '.claude-plugin/marketplace.json'))
  const entry = manifest.plugins[0]

  assert.equal(entry.source, './wavesenda-alerts')
  assert.ok(existsSync(join(marketplace, entry.source, '.claude-plugin/plugin.json')))
})

test('the marketplace is self-contained, so a subtree split publishes it whole', () => {
  /* Everything the plugin needs sits under this directory. The moment one of
     these is referenced from outside it, the mirror becomes a copy job. */
  for (const path of [
    '.claude-plugin/marketplace.json',
    'wavesenda-alerts/.claude-plugin/plugin.json',
    'wavesenda-alerts/.mcp.json',
    'wavesenda-alerts/hooks/hooks.json',
    'wavesenda-alerts/scripts/alert.mjs',
    'wavesenda-alerts/scripts/transcript.mjs',
    'wavesenda-alerts/skills/alerting/SKILL.md',
  ]) {
    assert.ok(existsSync(join(marketplace, path)), `missing ${path}`)
  }
})

test('the hooks run a script the plugin ships', () => {
  const hooks = read(join(plugin, 'hooks/hooks.json'))
  const commands = Object.values(hooks.hooks)
    .flat()
    .flatMap((group) => group.hooks)
    .map((hook) => hook.command)

  assert.ok(commands.length >= 2)
  for (const command of commands) {
    // ${CLAUDE_PLUGIN_ROOT} is what makes the path work wherever it installs.
    assert.match(command, /\$\{CLAUDE_PLUGIN_ROOT\}/)
    const file = command.match(/\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)/)[1]
    assert.ok(existsSync(join(plugin, file)), `hook runs missing ${file}`)
  }
})

test('both events that should alert are wired', () => {
  const hooks = read(join(plugin, 'hooks/hooks.json'))

  assert.ok('Notification' in hooks.hooks)
  assert.ok('Stop' in hooks.hooks)
})

test('the MCP server is referenced by package, not by local path', () => {
  /* An installed plugin has no access to this repository, so a relative path
     to sdks/mcp would resolve to nothing on a customer's machine. */
  const mcp = read(join(plugin, '.mcp.json'))
  const server = mcp.mcpServers.wavesenda

  assert.equal(server.command, 'npx')
  assert.ok(server.args.includes('@kunshort/wavesenda-mcp'))
  assert.match(server.env.WAVESENDA_API_KEY, /^\$\{.+\}$/)
})
