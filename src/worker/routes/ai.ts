import { Hono } from 'hono'

import { composeReply, type Turn } from '../ai'
import { privateJson } from '../auth'
import { AI_SESSION_SELECT, id, mapAiAgent, mapAiKnowledge, mapAiMessage, mapAiSession, now } from '../db'
import type { AppContext } from '../env'
import type { AiAgent, AiFollowUp, AiKnowledge, AiMode, AiSetup, AiStats } from '../../shared/types'

// Settings, knowledge base and conversations for the AI receptionist.
// The public widget endpoints live in routes/widget.ts.

export const ai = new Hono<AppContext>()

const str = (value: unknown, max = 400) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const num = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const phrases = (value: unknown, fallback: string[]): string[] => {
  if (!Array.isArray(value)) return fallback
  const clean = value.map((item) => str(item, 60)).filter(Boolean)
  return clean.slice(0, 12).length ? clean.slice(0, 12) : fallback
}
const followUps = (value: unknown): AiFollowUp[] => {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, 5)
    .map((item) => ({
      delayMinutes: num((item as AiFollowUp)?.delayMinutes, 60, 1, 20_160),
      body: str((item as AiFollowUp)?.body, 600),
    }))
}
const modes: AiMode[] = ['autopilot', 'suggestive', 'off']

async function loadAgent(db: D1Database, owner: string): Promise<AiAgent | null> {
  const row = await db.prepare(`SELECT * FROM ai_agents WHERE owner_sub = ?`).bind(owner).first()
  return row ? mapAiAgent(row as Record<string, unknown>) : null
}

async function loadKnowledge(db: D1Database, owner: string) {
  const rows = await db.prepare(`SELECT * FROM ai_knowledge WHERE owner_sub = ? ORDER BY created_at ASC`).bind(owner).all()
  return (rows.results as Record<string, unknown>[]).map(mapAiKnowledge)
}

async function loadStats(db: D1Database, owner: string): Promise<AiStats> {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const rows = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM ai_sessions WHERE owner_sub = ?`).bind(owner),
    db.prepare(`SELECT COALESCE(SUM(turns),0) AS n FROM ai_sessions WHERE owner_sub = ?`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n FROM ai_sessions WHERE owner_sub = ? AND contact_id IS NOT NULL`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n FROM ai_sessions WHERE owner_sub = ? AND status IN ('needs_human','human')`).bind(owner),
    db.prepare(`SELECT COUNT(*) AS n FROM ai_sessions WHERE owner_sub = ? AND created_at >= ?`).bind(owner, start.getTime()),
  ])
  const count = (index: number) => Number((rows[index].results[0] as { n: number } | undefined)?.n ?? 0)
  return { sessions: count(0), turns: count(1), leads: count(2), handovers: count(3), today: count(4) }
}

ai.get('/agent', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const [agent, knowledge, stats] = await Promise.all([loadAgent(db, owner), loadKnowledge(db, owner), loadStats(db, owner)])
  return privateJson(c, { agent, knowledge, stats } satisfies AiSetup)
})

ai.put('/agent', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<Partial<AiAgent>>()
  const existing = await loadAgent(db, owner)
  const name = str(input.name, 40)
  if (!name) return c.json({ error: 'Give the agent a name.' }, 400)
  const agentId = existing?.id ?? id()
  const widgetKey = existing?.widgetKey ?? crypto.randomUUID().replace(/-/g, '')
  const values = {
    name,
    businessName: str(input.businessName, 80),
    mode: modes.includes(input.mode as AiMode) ? (input.mode as AiMode) : 'autopilot',
    active: input.active === undefined ? (existing?.active ?? false) : Boolean(input.active),
    greeting: str(input.greeting, 400),
    personality: str(input.personality, 600),
    goal: str(input.goal, 600),
    extraInfo: str(input.extraInfo, 1200),
    hours: str(input.hours, 120),
    responseDelaySec: num(input.responseDelaySec, 8, 0, 120),
    maxMessages: num(input.maxMessages, 15, 2, 60),
    stopPhrases: phrases(input.stopPhrases, existing?.stopPhrases ?? ['bye', 'goodbye', 'have a nice day']),
    handoverPhrases: phrases(input.handoverPhrases, existing?.handoverPhrases ?? ['human', 'person', 'manager', 'call me']),
    followUpEnabled: input.followUpEnabled === undefined ? (existing?.followUpEnabled ?? true) : Boolean(input.followUpEnabled),
    followUps: input.followUps === undefined ? (existing?.followUps ?? []) : followUps(input.followUps),
  }
  const t = now()
  if (existing) {
    await db
      .prepare(
        `UPDATE ai_agents SET name = ?, business_name = ?, mode = ?, active = ?, greeting = ?, personality = ?, goal = ?, extra_info = ?,
           hours = ?, response_delay_sec = ?, max_messages = ?, stop_phrases = ?, handover_phrases = ?, follow_up_enabled = ?, follow_ups = ?, updated_at = ?
         WHERE owner_sub = ?`,
      )
      .bind(
        values.name, values.businessName, values.mode, values.active ? 1 : 0, values.greeting, values.personality,
        values.goal, values.extraInfo, values.hours, values.responseDelaySec, values.maxMessages,
        JSON.stringify(values.stopPhrases), JSON.stringify(values.handoverPhrases), values.followUpEnabled ? 1 : 0,
        JSON.stringify(values.followUps), t, owner,
      )
      .run()
  } else {
    await db
      .prepare(
        `INSERT INTO ai_agents (id, owner_sub, widget_key, name, business_name, mode, active, greeting, personality, goal, extra_info, hours,
           response_delay_sec, max_messages, stop_phrases, handover_phrases, follow_up_enabled, follow_ups, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        agentId, owner, widgetKey, values.name, values.businessName, values.mode, values.active ? 1 : 0, values.greeting,
        values.personality, values.goal, values.extraInfo, values.hours, values.responseDelaySec, values.maxMessages,
        JSON.stringify(values.stopPhrases), JSON.stringify(values.handoverPhrases), values.followUpEnabled ? 1 : 0,
        JSON.stringify(values.followUps), t, t,
      )
      .run()
  }
  const agent = await loadAgent(db, owner)
  return privateJson(c, { agent })
})

ai.post('/agent/key', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const existing = await loadAgent(db, owner)
  if (!existing) return c.json({ error: 'Create the agent first.' }, 404)
  const widgetKey = crypto.randomUUID().replace(/-/g, '')
  await db.prepare(`UPDATE ai_agents SET widget_key = ?, updated_at = ? WHERE owner_sub = ?`).bind(widgetKey, now(), owner).run()
  return privateJson(c, { widgetKey })
})

// Knowledge base

ai.post('/knowledge', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const input = await c.req.json<{ kind?: string; title?: string; question?: string; body?: string }>()
  const body = str(input.body, 4000)
  if (body.length < 4) return c.json({ error: 'Add the answer the agent should use.' }, 400)
  const kind = input.kind === 'faq' ? 'faq' : 'text'
  const question = kind === 'faq' ? str(input.question, 200) : null
  const title = str(input.title, 80) || question || `${body.split(/\s+/).slice(0, 5).join(' ')}…`
  const t = now()
  const knowledgeId = id()
  await db
    .prepare(`INSERT INTO ai_knowledge (id, owner_sub, kind, title, question, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(knowledgeId, owner, kind, title, question, body, t, t)
    .run()
  const row = await db.prepare(`SELECT * FROM ai_knowledge WHERE owner_sub = ? AND id = ?`).bind(owner, knowledgeId).first()
  return privateJson(c, { knowledge: mapAiKnowledge(row as Record<string, unknown>) }, 201)
})

ai.patch('/knowledge/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const knowledgeId = c.req.param('id')
  const existing = await db.prepare(`SELECT * FROM ai_knowledge WHERE owner_sub = ? AND id = ?`).bind(owner, knowledgeId).first()
  if (!existing) return c.json({ error: 'Not found.' }, 404)
  const current = mapAiKnowledge(existing as Record<string, unknown>)
  const input = await c.req.json<Partial<AiKnowledge>>()
  const kind = input.kind === 'faq' ? 'faq' : input.kind === 'text' ? 'text' : current.kind
  const body = input.body === undefined ? current.body : str(input.body, 4000)
  if (body.length < 4) return c.json({ error: 'Add the answer the agent should use.' }, 400)
  const question = kind === 'faq' ? (input.question === undefined ? current.question : str(input.question, 200)) : null
  const title = input.title === undefined ? current.title : str(input.title, 80) || current.title
  await db
    .prepare(`UPDATE ai_knowledge SET kind = ?, title = ?, question = ?, body = ?, updated_at = ? WHERE owner_sub = ? AND id = ?`)
    .bind(kind, title, question, body, now(), owner, knowledgeId)
    .run()
  const row = await db.prepare(`SELECT * FROM ai_knowledge WHERE owner_sub = ? AND id = ?`).bind(owner, knowledgeId).first()
  return privateJson(c, { knowledge: mapAiKnowledge(row as Record<string, unknown>) })
})

ai.delete('/knowledge/:id', async (c) => {
  await c.get('db').prepare(`DELETE FROM ai_knowledge WHERE owner_sub = ? AND id = ?`).bind(c.get('user').sub, c.req.param('id')).run()
  return privateJson(c, { ok: true })
})

// Conversations

ai.get('/sessions', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const agent = await loadAgent(db, owner)
  const rows = await db
    .prepare(`${AI_SESSION_SELECT} WHERE s.owner_sub = ? ORDER BY s.last_message_at DESC LIMIT 80`)
    .bind(owner)
    .all()
  const items = (rows.results as Record<string, unknown>[]).map(mapAiSession)
  return privateJson(c, { items, status: agent?.active ?? false })
})

ai.get('/sessions/:id', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const sessionId = c.req.param('id')
  const [sessionRow, messageRows, agent] = await Promise.all([
    db.prepare(`${AI_SESSION_SELECT} WHERE s.owner_sub = ? AND s.id = ?`).bind(owner, sessionId).first(),
    db.prepare(`SELECT * FROM ai_messages WHERE owner_sub = ? AND session_id = ? ORDER BY created_at ASC LIMIT 200`).bind(owner, sessionId).all(),
    loadAgent(db, owner),
  ])
  if (!sessionRow) return c.json({ error: 'Not found.' }, 404)
  return privateJson(c, {
    session: mapAiSession(sessionRow as Record<string, unknown>),
    messages: (messageRows.results as Record<string, unknown>[]).map(mapAiMessage),
    agent,
  })
})

ai.post('/sessions/:id/reply', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const sessionId = c.req.param('id')
  const { body: raw } = await c.req.json<{ body?: string }>()
  const body = str(raw, 1200)
  if (!body) return c.json({ error: 'Write a message.' }, 400)
  const session = await db.prepare(`SELECT id FROM ai_sessions WHERE owner_sub = ? AND id = ?`).bind(owner, sessionId).first()
  if (!session) return c.json({ error: 'Not found.' }, 404)
  const t = now()
  await db.batch([
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'human', ?, ?)`)
      .bind(id(), owner, sessionId, body, t),
    db
      .prepare(`UPDATE ai_sessions SET status = 'human', last_bot_at = ?, last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`)
      .bind(t, body, t, owner, sessionId),
  ])
  const row = await db.prepare(`SELECT * FROM ai_messages WHERE owner_sub = ? AND session_id = ? ORDER BY created_at DESC LIMIT 1`).bind(owner, sessionId).first()
  return privateJson(c, { message: mapAiMessage(row as Record<string, unknown>) }, 201)
})

ai.post('/sessions/:id/status', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const sessionId = c.req.param('id')
  const { status } = await c.req.json<{ status?: string }>()
  if (status !== 'bot' && status !== 'closed') return c.json({ error: 'Unknown status.' }, 400)
  await db.prepare(`UPDATE ai_sessions SET status = ? WHERE owner_sub = ? AND id = ?`).bind(status, owner, sessionId).run()
  return privateJson(c, { ok: true })
})

// The test console: same engine, no stored conversation.
ai.post('/test', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const { messages, text } = await c.req.json<{ messages?: { role?: string; body?: string }[]; text?: string }>()
  const agent = await loadAgent(db, owner)
  if (!agent) return c.json({ error: 'Create the agent first.' }, 404)
  const clean = str(text, 1000)
  if (!clean) return c.json({ error: 'Write a message.' }, 400)
  const history: Turn[] = (messages ?? [])
    .slice(-10)
    .map((turn): Turn => ({ role: turn.role === 'visitor' ? 'visitor' : 'bot', body: str(turn.body, 1000) }))
    .filter((turn) => turn.body.length > 0)
  const knowledge = await loadKnowledge(db, owner)
  const answer = await composeReply(c.env, { agent, knowledge }, history, clean)
  return privateJson(c, answer)
})
