import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Copy,
  Globe,
  KeyRound,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  useFieldId,
  useToast,
} from '../components/ui'
import { api, useAiSession, useAiSessions, useAiSetup, useApiMutation } from '../lib/api'
import { cx } from '../lib/cx'
import { relativeTime } from '../lib/format'
import {
  AI_MODES,
  AI_SESSION_STATUSES,
  type AiAgent,
  type AiFollowUp,
  type AiKnowledge,
  type AiKnowledgeKind,
  type AiMessage,
  type AiMode,
  type AiSession,
  type AiSessionStatus,
} from '../../shared/types'

// Jupiter, the AI receptionist: train the agent, check its facts, read the
// website conversations it holds, and put the widget on a site.

type Tab = 'setup' | 'knowledge' | 'conversations' | 'install'

const TABS: { key: Tab; label: string; icon: typeof Bot }[] = [
  { key: 'setup', label: 'Setup', icon: Sparkles },
  { key: 'knowledge', label: 'Knowledge', icon: BookOpen },
  { key: 'conversations', label: 'Conversations', icon: MessageSquare },
  { key: 'install', label: 'Install', icon: Globe },
]

const statusTone: Record<AiSessionStatus, 'info' | 'warning' | 'accent' | 'neutral'> = {
  bot: 'info',
  needs_human: 'warning',
  human: 'accent',
  closed: 'neutral',
}

const statusLabel = (status: AiSessionStatus) => AI_SESSION_STATUSES.find((item) => item.key === status)?.label ?? status

function waitLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.round(minutes / 60)} hours`
  return `${Math.round(minutes / 1440)} days`
}

export function Jupiter() {
  const { data, isLoading } = useAiSetup()
  const [tab, setTab] = useState<Tab>('setup')
  const agent = data?.agent ?? null
  const stats = data?.stats

  const kpis = [
    { label: 'Conversations', value: stats?.sessions ?? 0, hint: `${stats?.today ?? 0} today` },
    { label: 'Messages', value: stats?.turns ?? 0, hint: 'from visitors' },
    { label: 'Leads captured', value: stats?.leads ?? 0, hint: 'with a name and number' },
    { label: 'Handovers', value: stats?.handovers ?? 0, hint: 'a person took over' },
  ]

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader
        title="Jupiter"
        subtitle="The AI receptionist that answers the website chat, captures leads and hands over to you."
        actions={
          agent ? (
            <Badge tone={agent.active ? 'success' : 'neutral'} dot>
              {agent.active ? 'Live on your site' : 'Not live yet'}
            </Badge>
          ) : undefined
        }
      />

      {isLoading ? (
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-card" />
          ))}
        </div>
      ) : (
        agent && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[92px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums">{kpi.value.toLocaleString('en-US')}</p>
                  <p className="mt-0.5 text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      <div className="mt-5 flex flex-wrap items-center gap-1 border-b border-line pb-2">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cx(
              'inline-flex h-9 items-center gap-2 rounded-control px-3 text-[13.5px] font-medium transition-colors [&_svg]:size-4',
              tab === key ? 'bg-fg text-white' : 'text-muted hover:bg-surface-2 hover:text-fg',
            )}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-[220px] rounded-card" />
            ))}
          </div>
        ) : tab === 'setup' ? (
          <SetupTab agent={agent} />
        ) : tab === 'knowledge' ? (
          <KnowledgeTab knowledge={data?.knowledge ?? []} />
        ) : tab === 'conversations' ? (
          <ConversationsTab />
        ) : (
          <InstallTab agent={agent} onSetup={() => setTab('setup')} />
        )}
      </div>
    </div>
  )
}

// Setup

interface Draft {
  name: string
  businessName: string
  mode: AiMode
  greeting: string
  personality: string
  goal: string
  extraInfo: string
  hours: string
  responseDelaySec: number
  maxMessages: number
  followUpEnabled: boolean
  followUps: AiFollowUp[]
  stopText: string
  handoverText: string
}

function draftFromAgent(agent: AiAgent | null): Draft {
  if (!agent) {
    return {
      name: 'Jupiter',
      businessName: 'Pitlane Motors',
      mode: 'autopilot',
      greeting: 'Hi, this is Jupiter at Pitlane Motors. Looking for a car, or do you have a question?',
      personality: 'Friendly, direct and patient. Short replies, no pushy sales talk.',
      goal: 'Book test drives and answer questions about the cars on the lot.',
      extraInfo: 'Never quote a payment or a final price. Ask for a name and a phone number before a visit.',
      hours: 'Mon-Sat 9:00-18:00',
      responseDelaySec: 8,
      maxMessages: 15,
      followUpEnabled: true,
      followUps: [{ delayMinutes: 60, body: '' }],
      stopText: 'bye, goodbye, have a nice day',
      handoverText: 'human, person, manager, call me',
    }
  }
  return {
    name: agent.name,
    businessName: agent.businessName,
    mode: agent.mode,
    greeting: agent.greeting,
    personality: agent.personality,
    goal: agent.goal,
    extraInfo: agent.extraInfo,
    hours: agent.hours,
    responseDelaySec: agent.responseDelaySec,
    maxMessages: agent.maxMessages,
    followUpEnabled: agent.followUpEnabled,
    followUps: agent.followUps.length ? agent.followUps : [{ delayMinutes: 60, body: '' }],
    stopText: agent.stopPhrases.join(', '),
    handoverText: agent.handoverPhrases.join(', '),
  }
}

const splitPhrases = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

interface AgentPayload {
  name: string
  businessName: string
  mode: AiMode
  greeting: string
  personality: string
  goal: string
  extraInfo: string
  hours: string
  responseDelaySec: number
  maxMessages: number
  followUpEnabled: boolean
  followUps: AiFollowUp[]
  stopPhrases: string[]
  handoverPhrases: string[]
  active?: boolean
}

const payloadFromDraft = (draft: Draft): AgentPayload => ({
  name: draft.name.trim(),
  businessName: draft.businessName.trim(),
  mode: draft.mode,
  greeting: draft.greeting.trim(),
  personality: draft.personality.trim(),
  goal: draft.goal.trim(),
  extraInfo: draft.extraInfo.trim(),
  hours: draft.hours.trim(),
  responseDelaySec: draft.responseDelaySec,
  maxMessages: draft.maxMessages,
  followUpEnabled: draft.followUpEnabled,
  followUps: draft.followUps,
  stopPhrases: splitPhrases(draft.stopText),
  handoverPhrases: splitPhrases(draft.handoverText),
})

function FieldInput(props: React.ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function FieldTextarea(props: React.ComponentPropsWithoutRef<typeof Textarea>) {
  const id = useFieldId()
  return <Textarea id={id} {...props} />
}

function FieldSelect(props: React.ComponentPropsWithoutRef<typeof Select>) {
  const id = useFieldId()
  return <Select id={id} {...props} />
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'inline-flex h-8 items-center gap-2 rounded-control border px-2.5 text-[12.5px] font-medium transition-colors',
        checked ? 'border-success/30 bg-success-soft text-success' : 'border-line-strong bg-surface text-muted hover:bg-surface-2',
      )}
    >
      <span className={cx('relative h-4 w-7 rounded-full transition-colors', checked ? 'bg-success/70' : 'bg-line-strong')}>
        <span className={cx('absolute top-0.5 size-3 rounded-full bg-white shadow-sm transition-[left] duration-150', checked ? 'left-[14px]' : 'left-0.5')} />
      </span>
      {checked ? 'On' : 'Off'}
    </button>
  )
}

function SetupTab({ agent }: { agent: AiAgent | null }) {
  const toast = useToast()
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => draftFromAgent(agent))

  useEffect(() => {
    setDraft(draftFromAgent(agent))
    setCreating(false)
  }, [agent?.id, agent?.updatedAt])

  const save = useApiMutation<AgentPayload, { agent: AiAgent }>(
    (payload) => api<{ agent: AiAgent }>('/ai/agent', { method: 'PUT', json: payload }),
    ['ai-setup', 'ai-sessions'],
    { onSuccess: () => toast(agent ? 'Agent saved' : 'Agent created') },
  )

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }))

  if (!agent && !creating) {
    return (
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:p-8">
          <div className="grid size-12 shrink-0 place-items-center rounded-card bg-accent-soft text-accent">
            <Bot className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold">Put Jupiter on the website</h2>
            <p className="mt-1 max-w-xl text-[13.5px] text-muted">
              It answers buyers while the lot is busy, saves the lead, and calls you in when it should.
            </p>
            <ul className="mt-4 grid gap-2 text-[13.5px] sm:grid-cols-2">
              {[
                'Answers from your facts, not guesses',
                'Saves a lead and a pipeline card',
                'Books the visit as a task for you',
                'Hands over when someone asks for a person',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2 text-muted">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Sparkles />
                Create the agent
              </Button>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold">{agent ? 'Agent setup' : 'New agent'}</h2>
              <p className="mt-0.5 text-[13px] text-muted">Who it is, how it sounds and when it stops.</p>
            </div>
            {agent && <Switch label="Agent live" checked={agent.active} onChange={(next) => save.mutate({ ...payloadFromDraft(draft), active: next })} />}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Agent name">
              <FieldInput value={draft.name} onChange={(e) => update('name', e.target.value)} placeholder="Jupiter" maxLength={40} />
            </Field>
            <Field label="Business name">
              <FieldInput value={draft.businessName} onChange={(e) => update('businessName', e.target.value)} placeholder="Pitlane Motors" maxLength={80} />
            </Field>
            <Field label="Mode" hint={AI_MODES.find((mode) => mode.key === draft.mode)?.blurb} className="sm:col-span-2">
              <FieldSelect value={draft.mode} onChange={(e) => update('mode', e.target.value as AiMode)}>
                {AI_MODES.map((mode) => (
                  <option key={mode.key} value={mode.key}>
                    {mode.label}
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field label="First message" className="sm:col-span-2">
              <FieldTextarea value={draft.greeting} onChange={(e) => update('greeting', e.target.value)} rows={2} maxLength={400} />
            </Field>
            <Field label="Personality" hint="How it should sound.">
              <FieldTextarea value={draft.personality} onChange={(e) => update('personality', e.target.value)} rows={3} maxLength={600} />
            </Field>
            <Field label="Goal" hint="What a good chat ends in.">
              <FieldTextarea value={draft.goal} onChange={(e) => update('goal', e.target.value)} rows={3} maxLength={600} />
            </Field>
            <Field label="Extra instructions" className="sm:col-span-2" hint="Limits and rules the agent must keep.">
              <FieldTextarea value={draft.extraInfo} onChange={(e) => update('extraInfo', e.target.value)} rows={3} maxLength={1200} />
            </Field>
            <Field label="Hours">
              <FieldInput value={draft.hours} onChange={(e) => update('hours', e.target.value)} placeholder="Mon-Sat 9:00-18:00" maxLength={120} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Reply delay" hint="Seconds.">
                <FieldInput
                  type="number"
                  min={0}
                  max={120}
                  value={draft.responseDelaySec}
                  onChange={(e) => update('responseDelaySec', Math.max(0, Math.min(120, Number(e.target.value) || 0)))}
                />
              </Field>
              <Field label="Max messages" hint="Then a person.">
                <FieldInput
                  type="number"
                  min={2}
                  max={60}
                  value={draft.maxMessages}
                  onChange={(e) => update('maxMessages', Math.max(2, Math.min(60, Number(e.target.value) || 2)))}
                />
              </Field>
            </div>
            <Field label="Stop phrases" hint="Comma separated. The agent closes the chat." className="sm:col-span-2">
              <FieldInput value={draft.stopText} onChange={(e) => update('stopText', e.target.value)} />
            </Field>
            <Field label="Handover phrases" hint="Comma separated. The agent brings in a person." className="sm:col-span-2">
              <FieldInput value={draft.handoverText} onChange={(e) => update('handoverText', e.target.value)} />
            </Field>
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[14px] font-semibold">Follow up when the visitor goes quiet</h3>
                <p className="mt-0.5 text-[12.5px] text-muted">Up to five nudges. Leave the words empty and the agent writes them.</p>
              </div>
              <Switch label="Follow up" checked={draft.followUpEnabled} onChange={(next) => update('followUpEnabled', next)} />
            </div>

            <div className="mt-3 flex flex-col gap-2">
              {draft.followUps.map((followUp, index) => (
                <div key={index} className="flex items-start gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={20160}
                    aria-label={`Follow-up ${index + 1} delay in minutes`}
                    value={followUp.delayMinutes}
                    onChange={(e) =>
                      update(
                        'followUps',
                        draft.followUps.map((item, i) =>
                          i === index ? { ...item, delayMinutes: Math.max(1, Number(e.target.value) || 1) } : item,
                        ),
                      )
                    }
                    className="w-[92px]"
                  />
                  <span className="grid h-9 shrink-0 place-items-center text-[12px] text-faint">min</span>
                  <Input
                    aria-label={`Follow-up ${index + 1} message`}
                    value={followUp.body}
                    onChange={(e) =>
                      update(
                        'followUps',
                        draft.followUps.map((item, i) => (i === index ? { ...item, body: e.target.value } : item)),
                      )
                    }
                    placeholder="Leave empty to let the agent write it"
                    maxLength={600}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove follow-up ${index + 1}`}
                    onClick={() => update('followUps', draft.followUps.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  size="sm"
                  disabled={draft.followUps.length >= 5 || !draft.followUpEnabled}
                  onClick={() => update('followUps', [...draft.followUps, { delayMinutes: 1440, body: '' }])}
                >
                  <Plus />
                  Add follow-up
                </Button>
              </div>
            </div>
          </div>

          {save.error && <p role="alert" className="mt-4 text-[13px] text-danger">{save.error.message}</p>}

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-line pt-4">
            <p className="mr-auto text-[12px] text-faint">
              {draft.followUps.filter((item) => item.delayMinutes > 0).length} follow-ups · {waitLabel(draft.followUps[0]?.delayMinutes ?? 60)} after the last message
            </p>
            <Button variant="primary" loading={save.isPending} disabled={!draft.name.trim()} onClick={() => save.mutate({ ...payloadFromDraft(draft), active: agent ? agent.active : true })}>
              <Save />
              {agent ? 'Save' : 'Create agent'}
            </Button>
          </div>
        </Card>
      </div>

      <TestPanel canTest={Boolean(agent)} />
    </div>
  )
}

function TestPanel({ canTest }: { canTest: boolean }) {
  const toast = useToast()
  const [messages, setMessages] = useState<{ role: 'visitor' | 'bot'; body: string }[]>([])
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, pending])

  async function send() {
    const clean = text.trim()
    if (!clean || pending || !canTest) return
    const history = messages
    setMessages([...history, { role: 'visitor', body: clean }])
    setText('')
    setPending(true)
    setError(null)
    try {
      const result = await api<{ reply: string }>('/ai/test', { method: 'POST', json: { messages: history, text: clean } })
      setMessages([...history, { role: 'visitor', body: clean }, { role: 'bot', body: result.reply }])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The test did not answer.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="flex h-[520px] flex-col lg:sticky lg:top-4">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h3 className="text-[14px] font-semibold">Try it</h3>
          <p className="text-[12px] text-muted">Not saved. Answers come from your facts.</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Reset the test" onClick={() => (setMessages([]), setError(null), toast('Test reset'))} disabled={!messages.length}>
          <RotateCcw />
        </Button>
      </div>

      <div ref={scroller} className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="m-auto max-w-[220px] text-center text-[12.5px] text-faint">
            {canTest ? 'Ask about a car, the hours, or a test drive.' : 'Create the agent first, then test it here.'}
          </p>
        )}
        {messages.map((message, index) => (
          <div key={index} className={cx('flex', message.role === 'visitor' ? 'justify-end' : 'justify-start')}>
            <p
              className={cx(
                'max-w-[85%] whitespace-pre-wrap rounded-[16px] px-3 py-2 text-[13px] leading-relaxed',
                message.role === 'visitor' ? 'bg-fg text-white' : 'bg-surface-2 text-fg',
              )}
            >
              {message.body}
            </p>
          </div>
        ))}
        {pending && <p className="text-[12.5px] text-faint">Agent is typing…</p>}
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {error && <p role="alert" className="mb-2 text-[12.5px] text-danger">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask the agent…"
            aria-label="Test message"
            disabled={!canTest}
          />
          <Button type="submit" variant="primary" size="icon" aria-label="Send test message" loading={pending} disabled={!text.trim() || !canTest}>
            <Send />
          </Button>
        </form>
      </div>
    </Card>
  )
}

// Knowledge

function KnowledgeTab({ knowledge }: { knowledge: AiKnowledge[] }) {
  const toast = useToast()
  const [editing, setEditing] = useState<AiKnowledge | 'new' | null>(null)
  const [deleting, setDeleting] = useState<AiKnowledge | null>(null)

  const remove = useApiMutation((id: string) => api(`/ai/knowledge/${id}`, { method: 'DELETE' }), ['ai-setup'], {
    onSuccess: () => {
      toast('Fact removed')
      setDeleting(null)
    },
  })

  return (
    <div>
      <Card className="flex flex-wrap items-center justify-between gap-3 border border-accent/15 bg-accent-soft/40 p-4">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-0.5 size-4 shrink-0 text-accent" />
          <p className="text-[13px] text-fg">
            The agent answers only from these facts. If a fact is missing, say so in a note and it will ask you instead of making it up.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setEditing('new')}>
          <Plus />
          Add fact
        </Button>
      </Card>

      {knowledge.length === 0 ? (
        <Card className="mt-3">
          <EmptyState
            icon={<BookOpen />}
            title="No facts yet"
            description="Add the hours, the address, financing basics and the questions buyers ask every day."
            action={
              <Button variant="primary" onClick={() => setEditing('new')}>
                <Plus />
                Add the first fact
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {knowledge.map((item) => (
            <Card key={item.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone={item.kind === 'faq' ? 'accent' : 'neutral'}>{item.kind === 'faq' ? 'FAQ' : 'Note'}</Badge>
                    <h3 className="truncate text-[14px] font-semibold">{item.title}</h3>
                  </div>
                  {item.question && <p className="mt-2 text-[12.5px] font-medium text-muted">{item.question}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${item.title}`} onClick={() => setEditing(item)}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${item.title}`} onClick={() => setDeleting(item)}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-[13px] leading-relaxed text-muted">{item.body}</p>
              <p className="mt-auto pt-3 text-[11.5px] text-faint">Updated {relativeTime(item.updatedAt)}</p>
            </Card>
          ))}
        </div>
      )}

      <KnowledgeDialog item={editing === 'new' ? null : editing} open={editing !== null} onClose={() => setEditing(null)} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Remove this fact?"
        description={deleting ? `“${deleting.title}” is no longer used in an answer.` : ''}
      />
    </div>
  )
}

function KnowledgeDialog({ item, open, onClose }: { item: AiKnowledge | null; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<AiKnowledgeKind>('faq')
  const [title, setTitle] = useState('')
  const [question, setQuestion] = useState('')
  const [body, setBody] = useState('')

  useEffect(() => {
    if (!open) return
    setKind(item?.kind ?? 'faq')
    setTitle(item?.title ?? '')
    setQuestion(item?.question ?? '')
    setBody(item?.body ?? '')
  }, [open, item])

  const save = useApiMutation<{ kind: AiKnowledgeKind; title: string; question: string; body: string }, unknown>(
    (payload) =>
      item
        ? api(`/ai/knowledge/${item.id}`, { method: 'PATCH', json: payload })
        : api('/ai/knowledge', { method: 'POST', json: payload }),
    ['ai-setup'],
    {
      onSuccess: () => {
        toast(item ? 'Fact updated' : 'Fact added')
        onClose()
      },
    },
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() || (kind === 'faq' && !question.trim())) return
    save.mutate({ kind, title: title.trim(), question: question.trim(), body: body.trim() })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={item ? 'Edit fact' : 'Add a fact'}
      description="Short, plain answers work best."
      width={520}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            type="submit"
            form="knowledge-form"
            loading={save.isPending}
            disabled={!body.trim() || (kind === 'faq' && !question.trim())}
          >
            {item ? 'Save' : 'Add fact'}
          </Button>
        </>
      }
    >
      <form id="knowledge-form" onSubmit={submit} className="grid gap-4">
        <Field label="Type">
          <FieldSelect value={kind} onChange={(e) => setKind(e.target.value as AiKnowledgeKind)}>
            <option value="faq">Question and answer</option>
            <option value="text">Free note</option>
          </FieldSelect>
        </Field>
        {kind === 'faq' && (
          <Field label="Question" hint="How a buyer would ask it.">
            <FieldInput required value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Do you finance bad credit?" maxLength={200} />
          </Field>
        )}
        <Field label="Title" hint="Only used to find this fact later.">
          <FieldInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Financing" maxLength={80} />
        </Field>
        <Field label="Answer">
          <FieldTextarea required value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={4000} placeholder="Yes. We work with three lenders and take a $500 down payment." />
        </Field>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}

// Conversations

function ConversationsTab() {
  const { data, isLoading } = useAiSessions()
  const [selected, setSelected] = useState<string | null>(null)
  const items = data?.items ?? []

  useEffect(() => {
    if (selected || items.length === 0) return
    if (typeof window === 'undefined') return
    if (window.matchMedia('(min-width: 1024px)').matches) setSelected(items[0].id)
  }, [items, selected])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[88px] rounded-card" />
        ))}
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<MessageSquare />}
          title="No website chats yet"
          description="Once the widget is live, every chat lands here with the lead it captured."
        />
      </Card>
    )
  }

  return (
    <Card className="flex min-h-[520px] flex-col overflow-hidden lg:flex-row">
      <div className="flex w-full flex-col border-line lg:w-[320px] lg:shrink-0 lg:border-r">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-4">
          <p className="text-[13px] font-semibold">Website chats</p>
          <Badge tone={data?.status ? 'success' : 'neutral'} dot>
            {data?.status ? 'Live' : 'Paused'}
          </Badge>
        </div>
        <ul className="scrollbar-thin max-h-[320px] flex-1 overflow-y-auto p-1.5 lg:max-h-none">
          {items.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                onClick={() => setSelected(session.id)}
                className={cx(
                  'flex w-full flex-col gap-1 rounded-control px-2.5 py-2.5 text-left transition-colors',
                  selected === session.id ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{session.visitorName ?? 'Website visitor'}</span>
                  <span className="shrink-0 text-[11.5px] tabular-nums text-faint">{relativeTime(session.lastMessageAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={statusTone[session.status]}>{statusLabel(session.status)}</Badge>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">{session.lastMessage}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-h-0 min-w-0 flex-1">
        {selected ? (
          <SessionPane key={selected} id={selected} onBack={() => setSelected(null)} />
        ) : (
          <div className="grid h-full place-items-center">
            <EmptyState icon={<MessageSquare />} title="Pick a chat" description="Choose a conversation to read it and reply." />
          </div>
        )}
      </div>
    </Card>
  )
}

function SessionPane({ id, onBack }: { id: string; onBack: () => void }) {
  const toast = useToast()
  const { data, isLoading } = useAiSession(id)
  const [body, setBody] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const session: AiSession | undefined = data?.session
  const messages: AiMessage[] = data?.messages ?? []

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, id])

  const reply = useApiMutation(
    (text: string) => api(`/ai/sessions/${id}/reply`, { method: 'POST', json: { body: text } }),
    ['ai-session', 'ai-sessions', 'ai-setup'],
    { onSuccess: () => setBody('') },
  )

  const status = useApiMutation(
    (next: 'bot' | 'closed') => api(`/ai/sessions/${id}/status`, { method: 'POST', json: { status: next } }),
    ['ai-session', 'ai-sessions', 'ai-setup'],
    { onSuccess: (_result, next) => toast(next === 'closed' ? 'Chat closed' : 'Agent is back on') },
  )

  return (
    <div className="flex h-full min-h-[520px] flex-col">
      <header className="flex flex-wrap items-start gap-2 border-b border-line px-4 py-3">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Back to chats" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[13.5px] font-semibold">{session?.visitorName ?? 'Website visitor'}</p>
            {session && <Badge tone={statusTone[session.status]}>{statusLabel(session.status)}</Badge>}
          </div>
          <p className="mt-0.5 truncate text-[12px] text-faint">
            {[session?.visitorPhone, session?.visitorEmail].filter(Boolean).join(' · ') || 'No contact details yet'}
            {session?.pageUrl ? ` · ${session.pageUrl}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {session?.contactId && (
            <Link
              to={`/contacts/${session.contactId}`}
              className="inline-flex h-8 shrink-0 items-center rounded-tile border border-line-strong bg-surface px-3 text-[13px] font-medium transition-colors hover:bg-surface-2"
            >
              View lead
            </Link>
          )}
          {session && session.status !== 'closed' && (
            <Button size="sm" loading={status.isPending} onClick={() => status.mutate('closed')}>
              Close chat
            </Button>
          )}
          {session && session.status !== 'bot' && (
            <Button size="sm" variant="primary" loading={status.isPending} onClick={() => status.mutate('bot')}>
              Hand back to agent
            </Button>
          )}
        </div>
      </header>

      <div ref={scroller} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {isLoading && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className={cx('h-12 rounded-[16px]', i % 2 === 0 ? 'w-2/3' : 'ml-auto w-1/2')} />
            ))}
          </div>
        )}
        <ol className="flex flex-col gap-2">
          {messages.map((message) => {
            if (message.role === 'system') {
              return (
                <li key={message.id} className="flex justify-center py-1">
                  <span className="max-w-[85%] rounded-[10px] bg-surface-2 px-2.5 py-1 text-center text-[11.5px] text-faint">{message.body}</span>
                </li>
              )
            }
            const mine = message.role === 'visitor'
            return (
              <li key={message.id} className={cx('flex flex-col', mine ? 'items-end' : 'items-start')}>
                <div className="max-w-[82%]">
                  {message.role === 'human' && <p className="mb-1 text-[11px] font-medium text-accent">Teammate</p>}
                  <p
                    className={cx(
                      'whitespace-pre-wrap rounded-[16px] px-3.5 py-2 text-[13.5px] leading-relaxed',
                      mine ? 'bg-fg text-white' : message.role === 'human' ? 'border border-accent/25 bg-accent-soft text-fg' : 'bg-surface-2 text-fg',
                    )}
                  >
                    {message.body}
                  </p>
                  <p className={cx('mt-1 text-[11px] tabular-nums text-faint', mine ? 'text-right' : 'text-left')}>
                    {new Date(message.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {reply.error && <p role="alert" className="mb-2 text-[12.5px] text-danger">{reply.error.message}</p>}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (body.trim() && !reply.isPending) reply.mutate(body.trim())
          }}
          className="rounded-control border border-line-strong bg-surface p-1.5 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15"
        >
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                if (body.trim() && !reply.isPending) reply.mutate(body.trim())
              }
            }}
            placeholder="Reply as yourself. The agent stops when you send."
            aria-label="Reply to the visitor"
            className="max-h-[132px] min-h-[56px] resize-none border-0 bg-transparent px-2 py-1 focus:ring-0"
          />
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
            <span className="text-[11.5px] text-faint">Sent in the website chat</span>
            <Button type="submit" variant="primary" size="sm" loading={reply.isPending} disabled={!body.trim()}>
              <Send />
              Send
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Install

function InstallTab({ agent, onSetup }: { agent: AiAgent | null; onSetup: () => void }) {
  const toast = useToast()
  const [rotating, setRotating] = useState(false)
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const snippet = agent ? `<script src="${origin}/pitlane-widget.js" data-pitlane="${agent.widgetKey}" async></script>` : ''

  const rotate = useApiMutation(() => api<{ widgetKey: string }>('/ai/agent/key', { method: 'POST' }), ['ai-setup'], {
    onSuccess: () => {
      toast('New key made. Paste the new code on your site.')
      setRotating(false)
    },
  })

  if (!agent) {
    return (
      <Card>
        <EmptyState
          icon={<Globe />}
          title="No agent to install yet"
          description="Create the agent on the Setup tab, then come back for the code."
          action={
            <Button variant="primary" onClick={onSetup}>
              <Sparkles />
              Go to setup
            </Button>
          }
        />
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">Put the chat on your site</h2>
          <Badge tone={agent.active ? 'success' : 'warning'} dot>
            {agent.active ? 'Agent is live' : 'Agent is paused'}
          </Badge>
        </div>
        {!agent.active && (
          <p className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-[12.5px] text-warning">
            The widget opens but says the chat is closed. Turn the agent on in Setup first.
          </p>
        )}

        <p className="mt-3 text-[13px] text-muted">Paste this before the closing body tag. It works on WordPress, Wix, Squarespace, Webflow and a plain HTML site.</p>
        <pre className="scrollbar-thin mt-3 overflow-x-auto rounded-control bg-fg p-3.5 text-[12.5px] leading-relaxed text-white">
          <code>{snippet}</code>
        </pre>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={() => {
              void navigator.clipboard.writeText(snippet).then(
                () => toast('Copied'),
                () => toast('Copy failed. Select the code by hand.', 'danger'),
              )
            }}
          >
            <Copy />
            Copy code
          </Button>
          <Button onClick={() => setRotating(true)}>
            <KeyRound />
            New key
          </Button>
        </div>

        <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
          {[
            { step: '1', title: 'Copy the code', body: 'It names your agent and holds the key to this workspace.' },
            { step: '2', title: 'Paste it on the site', body: 'Any page where a buyer might have a question.' },
            { step: '3', title: 'Watch the chats', body: 'Leads land in Leads. Chats land in Conversations.' },
          ].map((item) => (
            <div key={item.step}>
              <span className="grid size-6 place-items-center rounded-[8px] bg-surface-2 text-[12px] font-semibold text-muted">{item.step}</span>
              <p className="mt-2 text-[13.5px] font-medium">{item.title}</p>
              <p className="mt-0.5 text-[12.5px] text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="text-[14px] font-semibold">Widget key</h3>
        <p className="mt-1 text-[12.5px] text-muted">The key names this workspace to the public widget. It cannot read anything else.</p>
        <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap rounded-control bg-surface-2 px-3 py-2 font-mono text-[12px] text-muted">{agent.widgetKey}</p>
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-[14px] font-semibold">Calculator link</h3>
          <p className="mt-1 text-[12.5px] text-muted">Send this to a dealer. It shows what missed calls cost, and the numbers they send back land in Leads.</p>
          <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap rounded-control bg-surface-2 px-3 py-2 font-mono text-[12px] text-muted">
            {origin}/calculator?key={agent.widgetKey}
          </p>
          <Button
            className="mt-3"
            onClick={() => {
              void navigator.clipboard.writeText(`${origin}/calculator?key=${agent.widgetKey}`).then(
                () => toast('Copied'),
                () => toast('Copy failed. Select the link by hand.', 'danger'),
              )
            }}
          >
            <Copy />
            Copy link
          </Button>
        </div>

        <div className="mt-4 flex flex-col gap-2 text-[12.5px] text-muted">
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
            Leads open with the name and number the visitor gives.
          </p>
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
            A new key stops the old code at once.
          </p>
          <p className="flex items-start gap-2">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
            No cookie is needed on the visitor's browser.
          </p>
        </div>
      </Card>

      <ConfirmDialog
        open={rotating}
        onClose={() => setRotating(false)}
        onConfirm={() => rotate.mutate()}
        loading={rotate.isPending}
        title="Make a new widget key?"
        description="The old code stops working on every site. Paste the new snippet after this."
        confirmLabel="Make new key"
      />
    </div>
  )
}

