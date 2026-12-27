import { describe, expect, test } from 'bun:test'

import { knowledgeAnswer } from '../src/worker/ai'
import { ensureSchema, mapAiAgent, mapAiKnowledge } from '../src/worker/db'
import { clearWorkspace, jupiterSeed, seedWorkspace } from '../src/worker/seed'
import { MemoryD1 } from './support/sqlite-d1'

const OWNER = 'u_demo'

async function seeded() {
  const memory = new MemoryD1()
  const db = memory as unknown as D1Database
  await ensureSchema(db)
  memory.sqlite.prepare('INSERT INTO workspaces (owner_sub, name, created_at) VALUES (?, ?, ?)').run(OWNER, 'Pitlane Motors', 1)
  await seedWorkspace(db, OWNER)
  return { memory, db }
}

const rows = (memory: MemoryD1, table: string) =>
  memory.sqlite.query(`SELECT * FROM ${table} WHERE owner_sub = ?`).all(OWNER) as Record<string, unknown>[]

describe('Jupiter in the sample data', () => {
  test('the seed adds a live Jupiter agent whose facts answer buyer questions', async () => {
    const { memory } = await seeded()

    const agents = rows(memory, 'ai_agents')
    expect(agents.length).toBe(1)
    const agent = mapAiAgent(agents[0])
    expect(agent.name).toBe('Jupiter')
    expect(agent.businessName).toBe('Pitlane Motors')
    expect(agent.mode).toBe('autopilot')
    expect(agent.active).toBe(true)
    expect(agent.greeting.length).toBeGreaterThan(10)
    expect(agent.greeting.includes('\n')).toBe(false)
    expect(agent.widgetKey.length).toBe(32)

    const knowledge = rows(memory, 'ai_knowledge').map(mapAiKnowledge)
    expect(knowledge.length).toBe(jupiterSeed.facts.length)
    expect(knowledge.length).toBeGreaterThanOrEqual(3)
    expect(knowledgeAnswer(knowledge, 'What are your hours?')).toBe('We are open Monday to Saturday, 9:00 to 18:00. The lot is closed on Sunday.')
    expect(knowledgeAnswer(knowledge, 'Do you take trade-ins?') ?? '').toContain('trade-ins')
    expect(knowledgeAnswer(knowledge, 'Can I book a test drive?') ?? '').toContain('car')
    expect(knowledgeAnswer(knowledge, 'Which cars do you have on the lot?') ?? '').toContain('Jeep Wrangler')
  })

  test('clear removes the agent and its facts, and the next seed brings them back', async () => {
    const { memory, db } = await seeded()

    await clearWorkspace(db, OWNER)
    expect(rows(memory, 'ai_agents').length).toBe(0)
    expect(rows(memory, 'ai_knowledge').length).toBe(0)

    await seedWorkspace(db, OWNER)
    expect(rows(memory, 'ai_agents').length).toBe(1)
    expect(rows(memory, 'ai_knowledge').length).toBe(jupiterSeed.facts.length)
  })
})
