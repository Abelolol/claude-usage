import type { EngineInterface, Register } from 'claude-code'

// ---- Usage status line ----

async function draw($: EngineInterface) {
  const usage = await $.session.usage()
  const five = usage.rateLimits.find(r => r.kind === 'five_hour')
  const week = usage.rateLimits.find(r => r.kind === 'seven_day')
  const p = (r?: { percentUsed: number }) => (r ? r.percentUsed + '%' : '—')
  const c = usage.cost
  const cost = c ? `$${c.usd.toFixed(2)}${c.hasUnknownPrice ? '*' : ''}` : '—'
  $.ui.status(`5h ${p(five)} · 7d ${p(week)} · cost ${cost}`)
}

// ---- Alerts above the prompt ----

type Kind = 'skill' | 'agent' | 'mcp'

type Alert = { id: number; kind: Kind; label: string }

const MAX_ROWS = 3
const SHOW_MS = 4_000

const KIND_LABEL: Record<Kind, string> = {
  skill: 'skill',
  agent: 'agent spawned',
  mcp: 'mcp',
}

// MCP servers that come with Claude Code and the desktop app. These do not alert.
// Add a server name here to hide it too (crawl4ai and other third-party servers alert).
const BUILT_IN_SERVERS = new Set([
  'terminal',
  'visualize',
  'Claude_Browser',
  'Claude_Code_iOS_Simulator',
  'computer-use',
  'claude-in-chrome',
  'scheduled-tasks',
  'mcp-registry',
  'plugin-authoring',
  'easel',
  'claude-artifacts',
])

function isBuiltIn(name: string): boolean {
  const server = name.split('__')[1] ?? ''
  return (
    server.startsWith('ccd_') ||
    BUILT_IN_SERVERS.has(server) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(server) // the docs server has a UUID name
  )
}

// mcp__github__create_issue -> github › create_issue
function mcpLabel(name: string): string {
  const [, server = '', ...rest] = name.split('__')
  return `${server} › ${rest.join('__')}`
}

let alerts: Alert[] = []
let nextId = 0
const lastSeen = new Map<string, number>()

function push($: EngineInterface, kind: Kind, label: string) {
  // Skip an identical alert that just showed (a typed /skill can raise two events).
  const now = Date.now()
  const prev = lastSeen.get(label)
  lastSeen.set(label, now)
  if (prev !== undefined && now - prev < 1_500) return

  const id = ++nextId
  alerts = [...alerts, { id, kind, label }].slice(-MAX_ROWS)
  try {
    $.ui.invalidate('ui.render')
    $.clock.after(SHOW_MS, () => {
      alerts = alerts.filter(a => a.id !== id)
      $.ui.invalidate('ui.render')
    })
  } catch {}
}

export const register: Register = on => {
  // Usage status line.
  on('session.start', async ($, e, next) => {
    await draw($)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await draw($)
    return next(e)
  })

  // Skills, typed as /name or run by the Skill tool.
  on('skill.prompt', ($, e, next) => {
    push($, 'skill', `/${e.skill}`)
    return next(e)
  })

  // Subagents.
  on('agent.spawn', ($, e, next) => {
    const what = e.description ? `${e.subagentType}: ${e.description}` : e.subagentType
    push($, 'agent', what)
    return next(e)
  })

  // MCP tools only; built-in tools (Bash, Edit, ...) do not alert.
  on('tool.call', ($, e, next) => {
    const name: string = e.tool
    if (name.startsWith('mcp__') && !isBuiltIn(name)) push($, 'mcp', mcpLabel(name))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (alerts.length === 0 || e.props.hasSurvey) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {alerts.map(a => (
          <Box key={String(a.id)}>
            <Text bold>{KIND_LABEL[a.kind]}</Text>
            <Text dimColor>  {a.label}</Text>
          </Box>
        ))}
      </Box>
    )
  })
}
