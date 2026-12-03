import type { EngineInterface, Register } from 'claude-code'

// ---- Cache timer ----

// The main chat's prompt cache lasts 1 hour; a subagent's lasts 5 minutes.
// The clock starts when a request is sent, and every new request renews it.
const MAIN_TTL_MS = 3_600_000
const AGENT_TTL_MS = 300_000
const TICK_MS = 5_000

let lastMainAt: number | undefined
const agentAt = new Map<string, number>()
let usageText = ''

// Red shows when less than this is left.
const RED_MS = 10 * 60_000

// One unit only: hours, minutes or seconds.
function fmt(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  if (total >= 3600) return `${Math.floor(total / 3600)}h`
  if (total >= 60) return `${Math.floor(total / 60)}m`
  return `${total}s`
}

function cacheText(now: number): string {
  let main = 'cache —'
  if (lastMainAt !== undefined) {
    const left = MAIN_TTL_MS - (now - lastMainAt)
    if (left <= 0) {
      main = '⚫ cache expired'
    } else {
      main = `${left < RED_MS ? '🔴 ' : ''}cache ${fmt(left)}`
    }
  }
  // The subagent that expires soonest, among those still warm.
  let soonest: number | undefined
  for (const [id, at] of agentAt) {
    const left = AGENT_TTL_MS - (now - at)
    if (left <= 0) agentAt.delete(id)
    else if (soonest === undefined || left < soonest) soonest = left
  }
  return soonest === undefined ? main : `${main} · agent ${fmt(soonest)}`
}

async function render($: EngineInterface) {
  const now = await $.clock.now()
  $.ui.status([usageText, cacheText(now)].filter(Boolean).join(' · '))
}

// ---- Usage status line ----

async function draw($: EngineInterface) {
  const usage = await $.session.usage()
  const five = usage.rateLimits.find(r => r.kind === 'five_hour')
  const week = usage.rateLimits.find(r => r.kind === 'seven_day')
  const p = (r?: { percentUsed: number }) => (r ? r.percentUsed + '%' : '—')
  const c = usage.cost
  const cost = c ? `$${c.usd.toFixed(2)}${c.hasUnknownPrice ? '*' : ''}` : '—'
  usageText = `5h ${p(five)} · 7d ${p(week)} · cost ${cost}`
  await render($)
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
    $.clock.every(TICK_MS, () => render($))
    return next(e)
  })

  // A request just went out: that is when the cache clock starts over.
  on('turn.step', async function* ($, e, next) {
    const now = await $.clock.now()
    if (e.agentId) agentAt.set(e.agentId, now)
    else lastMainAt = now
    void render($)
    return yield* next(e)
  })

  // Before a message is sent: if the main cache has expired, ask first.
  on('prompt.submit', async ($, e, next) => {
    if (e.isMeta || e.origin.kind !== 'composer' || lastMainAt === undefined) return next(e)
    const now = await $.clock.now()
    const over = now - lastMainAt - MAIN_TTL_MS
    if (over <= 0) return next(e)
    const SEND = 'Send anyway'
    const CANCEL = 'Cancel'
    let answer = CANCEL
    try {
      answer = await $.ui.ask(
        `The cache expired ${fmt(over)} ago. Sending now re-reads the whole conversation at full price. Send anyway?`,
        { options: [SEND, CANCEL], header: 'Cache cold' },
      )
    } catch {}
    if (answer !== SEND) return { drop: 'Not sent: the cache had expired.' }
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
