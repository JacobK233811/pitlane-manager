import type { AiAgent, AiKnowledge } from '../shared/types'
import { hueFor, id, now } from './db'
import type { Env } from './env'

// The receptionist engine. It holds no delivery logic: the routes decide what to
// store, this file decides what the agent says and what it can pull from the
// knowledge base.
//
// Two ways to answer:
//  - a model, when AI_API_KEY is set (any OpenAI-compatible endpoint);
//  - a local answer built from the knowledge base, so the widget works before a
//    key is added and the demo needs no paid call.

export interface Turn {
  role: 'visitor' | 'bot' | 'human'
  body: string
}

export interface AgentContext {
  agent: AiAgent
  knowledge: AiKnowledge[]
}

const DEFAULT_HANDOVER = ['human', 'person', 'manager', 'representative', 'real person', 'call me']
const DEFAULT_STOP = ['bye', 'goodbye', 'have a nice day', 'thanks, that is all']

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2)

function phraseHit(text: string, phrases: string[]): boolean {
  const low = ` ${text.toLowerCase()} `
  return phrases.some((phrase) => {
    const clean = phrase.trim().toLowerCase()
    return clean.length > 1 && low.includes(clean)
  })
}

export const wantsHuman = (text: string, agent: AiAgent) =>
  phraseHit(text, agent.handoverPhrases.length ? agent.handoverPhrases : DEFAULT_HANDOVER)

export const isStopPhrase = (text: string, agent: AiAgent) =>
  phraseHit(text, agent.stopPhrases.length ? agent.stopPhrases : DEFAULT_STOP)

export function extractPhone(text: string): string | null {
  const match = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/)
  if (!match) return null
  const digits = match[0].replace(/[^\d+]/g, '')
  return digits.replace(/\D/g, '').length >= 9 ? match[0].trim().slice(0, 40) : null
}

export function extractEmail(text: string): string | null {
  const match = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)
  return match ? match[0].slice(0, 120) : null
}

export function extractName(text: string): string | null {
  const match = text.match(/\b(?:my name is|this is|i am|i'm|it's)\s+([A-Za-z][a-z]+(?:\s+[A-Z][a-z]+)?)/i)
  if (!match) return null
  const name = match[1]
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
  // "I am interested" is not a name.
  if (/^(interested|looking|trying|here|not|just|good|fine|ok|okay)$/i.test(name)) return null
  return name.slice(0, 60)
}

export function extractLead(text: string) {
  return { phone: extractPhone(text), email: extractEmail(text), name: extractName(text) }
}

export function knowledgeAnswer(knowledge: AiKnowledge[], text: string): string | null {
  const asked = new Set(words(text))
  if (asked.size === 0) return null
  let best: { score: number; body: string } | null = null
  for (const item of knowledge) {
    const source = `${item.title} ${item.question ?? ''} ${item.body}`
    const haystack = new Set(words(source))
    let score = 0
    for (const word of asked) if (haystack.has(word)) score += 1
    const direct = item.question ? words(item.question).filter((word) => asked.has(word)).length : 0
    score += direct
    if (!best || score > best.score) best = { score, body: item.body }
  }
  if (!best || best.score < 2) return null
  return best.body.length > 900 ? `${best.body.slice(0, 900).trim()}…` : best.body
}

function localAnswer({ agent, knowledge }: AgentContext, history: Turn[], text: string): string {
  const answer = knowledgeAnswer(knowledge, text)
  if (answer) return answer

  if (/hour|open|close|weekend|available|when/i.test(text) && agent.hours) {
    return `We are open ${agent.hours}. Would you like me to pass your details to the team?`
  }
  if (/appointment|book|test drive|visit|schedule|come in|see the car/i.test(text)) {
    return 'I can set that up. What day and time works for you, and what is the best phone number to reach you on?'
  }
  if (/price|cost|how much|payment|finance|financing/i.test(text)) {
    return 'Pricing depends on the vehicle and the trade-in. Tell me which car you have in mind and the team will send you an exact number.'
  }
  if (history.filter((turn) => turn.role === 'visitor').length === 0) {
    return `Hi, this is ${agent.name} at ${agent.businessName || 'the dealership'}. What can I help you with today?`
  }
  return 'I can help with that. Tell me a little more, or ask for a person and I will bring one in.'
}

export function systemPrompt({ agent, knowledge }: AgentContext): string {
  const facts = knowledge
    .map((item) => `### ${item.title}${item.question ? `\nQ: ${item.question}` : ''}\n${item.body}`)
    .join('\n\n')
    .slice(0, 8000)
  return [
    `You are ${agent.name}, the receptionist for ${agent.businessName || 'an independent car dealership'}.`,
    agent.personality && `Personality: ${agent.personality}`,
    agent.goal && `Your goal: ${agent.goal}`,
    agent.extraInfo && `Extra instructions: ${agent.extraInfo}`,
    agent.hours && `Business hours: ${agent.hours}`,
    '',
    'Rules:',
    '- Reply in two or three short sentences. Use plain words.',
    '- Answer only from the facts below. If a fact is missing, say you will check with the team.',
    '- Never invent prices, stock, payments or hours.',
    '- When someone wants to book, ask for their name and phone number, then tell them the team will confirm the time.',
    '- If someone asks for a person, or is upset, or needs something you cannot do, offer a teammate in one sentence.',
    '- No emojis. No markdown headings. No lists unless asked.',
    '',
    'Facts:',
    facts || 'No facts yet. Ask the team to add details.',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
}

/** One model call. Returns null when no key is set or the call fails. */
export async function modelReply(
  env: Env,
  context: AgentContext,
  history: Turn[],
  text: string,
): Promise<string | null> {
  if (!env.AI_API_KEY) return null
  const base = (env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model = env.AI_MODEL || 'gpt-4o-mini'
  const messages = [
    { role: 'system', content: systemPrompt(context) },
    ...history.slice(-10).map((turn) => ({
      role: turn.role === 'visitor' ? 'user' : 'assistant',
      content: turn.body,
    })),
    { role: 'user', content: text },
  ]
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.AI_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 260 }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) {
      console.error('AI provider answered', response.status, await response.text().catch(() => ''))
      return null
    }
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
    const reply = data.choices?.[0]?.message?.content?.trim()
    return reply ? reply.slice(0, 1200) : null
  } catch (error) {
    console.error('AI provider failed', error)
    return null
  }
}

export async function composeReply(
  env: Env,
  context: AgentContext,
  history: Turn[],
  text: string,
): Promise<{ reply: string; source: 'model' | 'knowledge' }> {
  const answer = await modelReply(env, context, history, text)
  if (answer) return { reply: answer, source: 'model' }
  return { reply: localAnswer(context, history, text), source: 'knowledge' }
}

/** A nudge when the visitor goes quiet. An empty body lets the model write it. */
export async function composeFollowUp(env: Env, context: AgentContext, history: Turn[]): Promise<string> {
  const last = [...history].reverse().find((turn) => turn.role === 'visitor')
  if (!last) {
    return `Hi, this is ${context.agent.name} at ${context.agent.businessName || 'the dealership'}. Is there anything I can help with?`
  }
  const answer = await modelReply(
    env,
    context,
    history,
    'The customer has not replied for a while. Write one short, friendly follow-up that continues this conversation and asks one question.',
  )
  return answer ?? 'Just checking in. Is there anything else you would like to know?'
}

export interface LeadPatch {
  name?: string | null
  phone?: string | null
  email?: string | null
}

/** Creates the lead and the pipeline card once we know how to reach someone. */
export async function captureLead(
  db: D1Database,
  owner: string,
  agent: AiAgent,
  patch: Required<LeadPatch>,
): Promise<{ contactId: string; dealId: string }> {
  const full = (patch.name ?? '').trim()
  const first = full.split(/\s+/)[0] || 'Website visitor'
  const last = full.split(/\s+/).slice(1).join(' ')
  const key = patch.email || patch.phone || full
  const t = now()
  const contactId = id()
  const dealId = id()
  await db.batch([
    db
      .prepare(
        `INSERT INTO contacts (id, owner_sub, first_name, last_name, email, phone, status, source, hue, last_activity_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'lead', 'website', ?, ?, ?, ?)`,
      )
      .bind(contactId, owner, first, last, patch.email, patch.phone, hueFor(key), t, t, t),
    db
      .prepare(
        `INSERT INTO deals (id, owner_sub, title, contact_id, value, stage, position, trade_in_value, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, 'new', 0, 0, ?, ?)`,
      )
      .bind(dealId, owner, `${first} ${last}`.trim(), contactId, t, t),
    db
      .prepare(`INSERT INTO activities (id, owner_sub, kind, body, contact_id, deal_id, created_at) VALUES (?, ?, 'note', ?, ?, ?, ?)`)
      .bind(id(), owner, `Captured by ${agent.name} in the website chat.`, contactId, dealId, t),
  ])
  return { contactId, dealId }
}

/** Adds a task so a person picks up what the agent could not finish. */
export async function addHandoverTask(
  db: D1Database,
  owner: string,
  sessionId: string,
  title: string,
  contactId: string | null,
  dealId: string | null,
): Promise<void> {
  const t = now()
  await db
    .prepare(`INSERT INTO tasks (id, owner_sub, title, due_at, contact_id, deal_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(id(), owner, title.slice(0, 160), t + 3_600_000, contactId, dealId, t)
    .run()
  await db
    .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'system', ?, ?)`)
    .bind(id(), owner, sessionId, title.slice(0, 400), t)
    .run()
}

/**
 * Sends the nudges that are due. Follow-ups are materialised on read, so the
 * feature works without a scheduler: the widget poll and the inbox both call
 * this, and the first request after the delay sends the message.
 */
export async function runFollowUps(
  env: Env,
  db: D1Database,
  owner: string,
  context: AgentContext,
  session: { id: string; status: string; followUpsSent: number; lastVisitorAt: number | null; lastBotAt: number | null },
): Promise<boolean> {
  const { agent } = context
  if (!agent.followUpEnabled || agent.mode !== 'autopilot' || session.status !== 'bot') return false
  if (session.followUpsSent >= agent.followUps.length) return false
  const next = agent.followUps[session.followUpsSent]
  const last = Math.max(session.lastVisitorAt ?? 0, session.lastBotAt ?? 0)
  if (!last || now() - last < next.delayMinutes * 60_000) return false

  const rows = await db
    .prepare(`SELECT role, body FROM ai_messages WHERE owner_sub = ? AND session_id = ? ORDER BY created_at ASC LIMIT 40`)
    .bind(owner, session.id)
    .all<{ role: 'visitor' | 'bot' | 'human'; body: string }>()
  const history = rows.results ?? []
  const body = next.body.trim() || (await composeFollowUp(env, context, history))
  const t = now()
  await db.batch([
    db
      .prepare(`INSERT INTO ai_messages (id, owner_sub, session_id, role, body, created_at) VALUES (?, ?, ?, 'bot', ?, ?)`)
      .bind(id(), owner, session.id, body, t),
    db
      .prepare(`UPDATE ai_sessions SET follow_ups_sent = follow_ups_sent + 1, last_bot_at = ?, last_message = ?, last_message_at = ? WHERE owner_sub = ? AND id = ?`)
      .bind(t, body, t, owner, session.id),
  ])
  return true
}
