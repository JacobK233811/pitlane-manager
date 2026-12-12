import { Hono } from 'hono'

import {
  addHandoverTask,
  captureLead,
  composeReply,
  extractLead,
  isStopPhrase,
  runFollowUps,
  wantsHuman,
  type Turn,
} from '../ai'
import { AI_SESSION_SELECT, id, mapAiAgent, mapAiKnowledge, mapAiMessage, mapAiSession, now, requireDb } from '../db'
import type { AppContext } from '../env'
import type { AiAgent } from '../../shared/types'

// Public endpoints for the website chat widget. The widget key names the
// workspace; nothing here trusts a session cookie. A key can read and write
// only its own conversations.

export const widget = new Hono<AppContext>()

widget.use('*', requireDb)

const str = (value: unknown, max = 400) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const BOOKING = /appointment|book|test drive|schedule|come in|visit|see the car|trade/i

interface AgentOwner {
  agent: AiAgent
  owner: string
}

async function agentFor(db: D1Database, key: string): Promise<AgentOwner | null> {
  if (!key || key.length > 80) return null
  const row = await db.prepare(`SELECT * FROM ai_agents WHERE widget_key = ?`).bind(key).first<Record<string, unknown>>()
  if (!row) return null
  return { agent: mapAiAgent(row), owner: String(row.owner_sub) }
}

interface SessionState {
  id: string
  status: string
  turns: number
  followUpsSent: number
  lastVisitorAt: number | null
  lastBotAt: number | null
  contactId: string | null
  dealId: string | null
  visitorName: string | null
  visitorPhone: string | null
  visitorEmail: string | null
}

async function sessionFor(db: D1Database, owner: string, sessionId: string) {
  const row = await db.prepare(`${AI_SESSION_SELECT} WHERE s.owner_sub = ? AND s.id = ?`).bind(owner, sessionId).first<Record<string, unknown>>()
  if (!row) return null
  const state: SessionState = {
    id: String(row.id),
    status: String(row.status),
    turns: Number(row.turns ?? 0),
    followUpsSent: Number(row.follow_ups_sent ?? 0),
    lastVisitorAt: row.last_visitor_at === null || row.last_visitor_at === undefined ? null : Number(row.last_visitor_at),
    lastBotAt: row.last_bot_at === null || row.last_bot_at === undefined ? null : Number(row.last_bot_at),
    contactId: (row.contact_id as string | null) ?? null,
    dealId: (row.deal_id as string | null) ?? null,
    visitorName: (row.visitor_name as string | null) ?? null,
    visitorPhone: (row.visitor_phone as string | null) ?? null,
    visitorEmail: (row.visitor_email as string | null) ?? null,
  }
  return { state, session: mapAiSession(row) }
}

async function messagesFor(db: D1Database, owner: string, sessionId: string) {
  const rows = await db
    .prepare(`SELECT * FROM ai_messages WHERE owner_sub = ? AND session_id = ? ORDER BY created_at ASC LIMIT 120`)
    .bind(owner, sessionId)
    .all()
  return (rows.results as Record<string, unknown>[]).map(mapAiMessage)
}

async function knowledgeFor(db: D1Database, owner: string) {
  const rows = await db.prepare(`SELECT * FROM ai_knowledge WHERE owner_sub = ? ORDER BY created_at ASC`).bind(owner).all()
  return (rows.results as Record<string, unknown>[]).map(mapAiKnowledge)
}

async function handOver(
  db: D1Database,
  owner: string,
  session: SessionState,
  reason: string,
  line: string,
): Promise<void> {
  const t = now()
  await db.batch([
    db
      .prepare(`UPDATE ai_sessions SET status = 'needs_human', last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`)
      .bind(line, t, owner, session.id),
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'bot', ?, ?)`)
      .bind(id(), owner, session.id, line, t),
  ])
  await addHandoverTask(db, owner, session.id, reason, session.contactId, session.dealId)
}

// The missed call calculator posts its numbers here. Same key, same lead shape.
widget.post('/lead', async (c) => {
  const db = c.get('db')
  const input = await c.req.json<{
    key?: string
    name?: string
    phone?: string
    email?: string
    notes?: string
    lostMonthly?: number
    fee?: number
  }>()
  const found = await agentFor(db, str(input.key, 80))
  if (!found) return c.json({ error: 'Unknown widget.' }, 404)
  const { agent, owner } = found
  const name = str(input.name, 80)
  const phone = str(input.phone, 40)
  const email = str(input.email, 120)
  if (!name) return c.json({ error: 'Add your name.' }, 400)
  if (!phone && !email) return c.json({ error: 'Add a phone number or an email.' }, 400)

  const lost = Math.max(0, Math.min(100_000_000, Math.round(Number(input.lostMonthly) || 0)))
  const fee = Math.max(0, Math.min(1_000_000, Math.round(Number(input.fee) || 0)))
  const created = await captureLead(db, owner, agent, { name, phone, email })
  const t = now()
  await db.batch([
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, created_at) VALUES (?, ?, 'note', ?, ?, ?, ?)`)
      .bind(
        id(),
        owner,
        `Missed call calculator: about ${lost} dollars a month lost. Fee ${fee} a month.`.slice(0, 400),
        created.contactId,
        created.dealId,
        t,
      ),
    db
      .prepare(`INSERT INTO tasks (id, owner_sub, title, due_at, contact_id, deal_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(id(), owner, 'Call about the missed call numbers from the calculator.', t + 3_600_000, created.contactId, created.dealId, t),
  ])
  return c.json({ ok: true, contactId: created.contactId }, 201)
})

widget.get('/config', async (c) => {
  const found = await agentFor(c.get('db'), c.req.query('key') ?? '')
  if (!found) return c.json({ error: 'Unknown widget.' }, 404)
  return c.json(
    {
      name: found.agent.name,
      businessName: found.agent.businessName,
      greeting: found.agent.greeting,
      active: found.agent.active && found.agent.mode !== 'off',
      delay: found.agent.responseDelaySec,
    },
    { headers: { 'cache-control': 'public, max-age=60' } },
  )
})

widget.post('/session', async (c) => {
  const db = c.get('db')
  const input = await c.req.json<{ key?: string; pageUrl?: string }>()
  const found = await agentFor(db, str(input.key, 80))
  if (!found) return c.json({ error: 'Unknown widget.' }, 404)
  const { agent, owner } = found
  if (!agent.active || agent.mode === 'off') return c.json({ error: 'This chat is closed.' }, 403)
  const sessionId = id()
  const t = now()
  const greeting =
    agent.greeting || `Hi, this is ${agent.name} at ${agent.businessName || 'the dealership'}. What can I help you with today?`
  await db.batch([
    db
      .prepare(
        `INSERT INTO ai_sessions (id, owner_sub, agent_id, page_url, status, turns, last_message, last_message_at, created_at)
         VALUES (?, ?, ?, ?, 'bot', 0, ?, ?, ?)`,
      )
      .bind(sessionId, owner, agent.id, str(input.pageUrl, 300) || null, greeting, t, t),
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'bot', ?, ?)`)
      .bind(id(), owner, sessionId, greeting, t),
  ])
  return c.json(
    {
      sessionId,
      greeting,
      delay: agent.responseDelaySec,
      name: agent.name,
      businessName: agent.businessName,
      mode: agent.mode,
    },
    201,
  )
})

widget.get('/session/:id', async (c) => {
  const db = c.get('db')
  const found = await agentFor(db, c.req.query('key') ?? '')
  if (!found) return c.json({ error: 'Unknown widget.' }, 404)
  const { agent, owner } = found
  const current = await sessionFor(db, owner, c.req.param('id'))
  if (!current) return c.json({ error: 'Not found.' }, 404)
  const knowledge = await knowledgeFor(db, owner)
  await runFollowUps(c.env, db, owner, { agent, knowledge }, current.state)
  return c.json({
    messages: await messagesFor(db, owner, current.state.id),
    status: (await sessionFor(db, owner, current.state.id))?.state.status ?? current.state.status,
    name: agent.name,
    delay: agent.responseDelaySec,
  })
})

widget.post('/session/:id/messages', async (c) => {
  const db = c.get('db')
  const input = await c.req.json<{ key?: string; body?: string; name?: string; phone?: string; email?: string }>()
  const found = await agentFor(db, str(input.key, 80))
  if (!found) return c.json({ error: 'Unknown widget.' }, 404)
  const { agent, owner } = found
  if (!agent.active || agent.mode === 'off') return c.json({ error: 'This chat is closed.' }, 403)
  const current = await sessionFor(db, owner, c.req.param('id'))
  if (!current) return c.json({ error: 'Not found.' }, 404)
  const body = str(input.body, 1000)
  if (!body) return c.json({ error: 'Write a message.' }, 400)

  const { state } = current
  const stored = await messagesFor(db, owner, state.id)
  const history: Turn[] = stored
    .filter((message) => message.role !== 'system')
    .slice(-12)
    .map((message) => ({ role: message.role === 'visitor' ? 'visitor' : 'bot', body: message.body }))

  const t = now()
  await db.batch([
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'visitor', ?, ?)`)
      .bind(id(), owner, state.id, body, t),
    db
      .prepare(`UPDATE ai_sessions SET turns = turns + 1, last_visitor_at = ?, last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`)
      .bind(t, body, t, owner, state.id),
  ])

  // Lead capture: a phone number or an email is enough to open a lead card.
  const captured = extractLead(body)
  const lead = {
    name: str(input.name, 60) || captured.name || state.visitorName || null,
    phone: str(input.phone, 40) || captured.phone || state.visitorPhone || null,
    email: str(input.email, 120) || captured.email || state.visitorEmail || null,
  }
  if (lead.name !== state.visitorName || lead.phone !== state.visitorPhone || lead.email !== state.visitorEmail) {
    await db
      .prepare(`UPDATE ai_sessions SET visitor_name = ?, visitor_phone = ?, visitor_email = ? WHERE owner_sub = ? AND id = ?`)
      .bind(lead.name, lead.phone, lead.email, owner, state.id)
      .run()
  }
  if (!state.contactId && (lead.phone || lead.email)) {
    const created = await captureLead(db, owner, agent, { name: lead.name ?? '', phone: lead.phone, email: lead.email })
    state.contactId = created.contactId
    state.dealId = created.dealId
    await db
      .prepare(`UPDATE ai_sessions SET contact_id = ?, deal_id = ? WHERE owner_sub = ? AND id = ?`)
      .bind(created.contactId, created.dealId, owner, state.id)
      .run()
  }

  // A person took this over: the widget waits for them.
  if (state.status !== 'bot') {
    return c.json({ messages: await messagesFor(db, owner, state.id), status: state.status })
  }

  if (isStopPhrase(body, agent)) {
    const line = 'Thanks for stopping by. If you need anything else, just open this chat again.'
    await db.batch([
      db.prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'bot', ?, ?)`).bind(id(), owner, state.id, line, t),
      db.prepare(`UPDATE ai_sessions SET status = 'closed', last_bot_at = ?, last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`).bind(t, line, t, owner, state.id),
    ])
    return c.json({ messages: await messagesFor(db, owner, state.id), status: 'closed' })
  }

  if (wantsHuman(body, agent)) {
    await handOver(
      db,
      owner,
      state,
      'A website visitor asked for a person.',
      `Of course. I will bring a teammate in. Leave your name and number here and we will pick it up right away.`,
    )
    return c.json({ messages: await messagesFor(db, owner, state.id), status: 'needs_human' })
  }

  if (state.turns + 1 >= agent.maxMessages) {
    await handOver(
      db,
      owner,
      state,
      'The website chat reached its message limit.',
      'I have asked a teammate to take it from here. They will reply in this chat shortly.',
    )
    return c.json({ messages: await messagesFor(db, owner, state.id), status: 'needs_human' })
  }

  const knowledge = await knowledgeFor(db, owner)
  const answer = await composeReply(c.env, { agent, knowledge }, history, body)

  if (agent.mode === 'suggestive') {
    await db.batch([
      db
        .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'system', ?, ?)`)
        .bind(id(), owner, state.id, `Draft reply: ${answer.reply}`, t),
      db.prepare(`UPDATE ai_sessions SET status = 'needs_human' WHERE owner_sub = ? AND id = ?`).bind(owner, state.id),
    ])
    await addHandoverTask(db, owner, state.id, 'Send the drafted reply in the website chat.', state.contactId, state.dealId)
    return c.json({ messages: await messagesFor(db, owner, state.id), status: 'needs_human' })
  }

  await db.batch([
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'bot', ?, ?)`)
      .bind(id(), owner, state.id, answer.reply, t),
    db
      .prepare(`UPDATE ai_sessions SET last_bot_at = ?, last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`)
      .bind(t, answer.reply, t, owner, state.id),
  ])

  // A booking request moves the new deal along and puts a task on the desk.
  if (state.contactId && BOOKING.test(body)) {
    const deal = await db.prepare(`SELECT id, stage FROM deals WHERE owner_sub = ? AND contact_id = ? ORDER BY created_at DESC LIMIT 1`).bind(owner, state.contactId).first<{ id: string; stage: string }>()
    if (deal && deal.stage === 'new') {
      await db.batch([
        db.prepare(`UPDATE deals SET stage = 'appointment', updated_at = ? WHERE owner_sub = ? AND id = ?`).bind(t, owner, deal.id),
        db
          .prepare(`INSERT INTO tasks (id, owner_sub, title, due_at, contact_id, deal_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .bind(id(), owner, 'Confirm the appointment request from the website chat.', t + 86_400_000, state.contactId, deal.id, t),
        db
          .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, created_at) VALUES (?, ?, 'note', ?, ?, ?, ?)`)
          .bind(id(), owner, 'Asked to book in the website chat.', state.contactId, deal.id, t),
      ])
    }
  }

  return c.json({ messages: await messagesFor(c.get('db'), owner, state.id), status: 'bot' })
})
