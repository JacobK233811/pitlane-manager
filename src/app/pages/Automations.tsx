import { ArrowRight, Clock, Mail, MessageSquare, MoreHorizontal, Pencil, Plus, Trash2, Zap } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  useFieldId,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useAutomations } from '../lib/api'
import { cx } from '../lib/cx'
import { AUTOMATION_TRIGGERS, type Automation, type AutomationStep } from '../../shared/types'

const triggerLabel = (trigger: string) => AUTOMATION_TRIGGERS.find((t) => t.key === trigger)?.label ?? trigger

function waitLabel(hours: number): string {
  if (hours === 0) return 'Right away'
  if (hours < 24) return `Wait ${hours}h`
  const days = Math.round(hours / 24)
  return `Wait ${days}d`
}

function buildSteps(message: string): AutomationStep[] {
  return [
    { channel: 'sms', delayHours: 0, body: message },
    { channel: 'wait', delayHours: 24, body: '' },
    { channel: 'sms', delayHours: 24, body: message },
  ]
}

export function Automations() {
  const { data, isLoading } = useAutomations()
  const toast = useToast()
  const [editing, setEditing] = useState<Automation | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Automation | null>(null)

  const items = data?.items ?? []
  const sends = items.reduce((sum, item) => sum + item.runs, 0)
  const replies = items.reduce((sum, item) => sum + item.replies, 0)
  const replyRate = sends ? Math.round((replies / sends) * 100) : 0

  const toggle = useApiMutation(
    (input: { id: string; active: boolean }) => api(`/automations/${input.id}`, { method: 'PATCH', json: { active: input.active } }),
    ['automations'],
  )

  const remove = useApiMutation((id: string) => api(`/automations/${id}`, { method: 'DELETE' }), ['automations', 'overview'], {
    onSuccess: () => {
      toast('Automation deleted')
      setDeleting(null)
    },
  })

  const kpis = [
    { label: 'Active sequences', value: String(items.filter((item) => item.active).length), hint: `${items.length} total` },
    { label: 'Messages sent', value: sends.toLocaleString('en-US'), hint: 'all time' },
    { label: 'Replies', value: replies.toLocaleString('en-US'), hint: 'from customers' },
    { label: 'Reply rate', value: `${replyRate}%`, hint: 'replies per send' },
  ]

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader
        title="Automations"
        subtitle="Follow-up that runs while the lot is busy."
        actions={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus />
            New automation
          </Button>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-card" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[92px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums">{kpi.value}</p>
                  <p className="mt-0.5 text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      {isLoading ? (
        <div className="mt-3 flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[168px] rounded-card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="mt-3">
          <EmptyState
            icon={<Zap />}
            title="No automations yet"
            description="Send the first text in seconds and follow up until the customer replies."
            action={
              <Button variant="primary" onClick={() => setEditing('new')}>
                <Plus />
                New automation
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {items.map((automation) => (
            <AutomationCard
              key={automation.id}
              automation={automation}
              onToggle={(active) => toggle.mutate({ id: automation.id, active })}
              onEdit={() => setEditing(automation)}
              onDelete={() => setDeleting(automation)}
            />
          ))}
        </div>
      )}

      <AutomationDialog
        open={editing !== null}
        initial={editing === 'new' ? undefined : editing ?? undefined}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this automation?"
        description={deleting ? `“${deleting.name}” stops at once. Customers in the sequence are not messaged again.` : ''}
      />
    </div>
  )
}

function AutomationCard({
  automation,
  onToggle,
  onEdit,
  onDelete,
}: {
  automation: Automation
  onToggle: (active: boolean) => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-[15px] font-semibold">{automation.name}</h2>
            <Badge tone={automation.active ? 'success' : 'neutral'} dot>
              {automation.active ? 'Active' : 'Paused'}
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-muted">
            Starts when: <span className="text-fg">{triggerLabel(automation.trigger)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={automation.active}
            aria-label={automation.active ? `Pause ${automation.name}` : `Activate ${automation.name}`}
            onClick={() => onToggle(!automation.active)}
            className={cx(
              'flex h-8 items-center gap-2 rounded-control border px-2.5 text-[12.5px] font-medium transition-colors',
              automation.active
                ? 'border-success/30 bg-success-soft text-success'
                : 'border-line-strong bg-surface text-muted hover:bg-surface-2',
            )}
          >
            <span className={cx('relative h-4 w-7 rounded-full transition-colors', automation.active ? 'bg-success/70' : 'bg-line-strong')}>
              <span
                className={cx(
                  'absolute top-0.5 size-3 rounded-full bg-white shadow-sm transition-[left] duration-150',
                  automation.active ? 'left-[14px]' : 'left-0.5',
                )}
              />
            </span>
            {automation.active ? 'Active' : 'Paused'}
          </button>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label="Automation options">
                <MoreHorizontal />
              </Button>
            }
            items={[
              { label: 'Edit', icon: <Pencil />, onSelect: onEdit },
              { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: onDelete },
            ]}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent-soft px-2.5 text-[12.5px] font-medium text-accent">
          <Zap className="size-3.5" />
          {triggerLabel(automation.trigger)}
        </span>
        {automation.steps.map((step, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <ArrowRight className="size-3.5 shrink-0 text-faint" />
            <StepChip step={step} />
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
        <span>
          <span className="font-medium tabular-nums text-fg">{automation.runs.toLocaleString('en-US')}</span> runs
        </span>
        <span>
          <span className="font-medium tabular-nums text-fg">{automation.replies.toLocaleString('en-US')}</span> replies
        </span>
        <span className="text-faint">{automation.steps.filter((step) => step.channel !== 'wait').length} messages</span>
      </div>
    </Card>
  )
}

function StepChip({ step }: { step: AutomationStep }) {
  if (step.channel === 'wait') {
    return (
      <span className="inline-flex h-8 items-center gap-1.5 rounded-control border border-dashed border-line-strong bg-surface px-2.5 text-[12.5px] text-muted">
        <Clock className="size-3.5" />
        {waitLabel(step.delayHours)}
      </span>
    )
  }
  return (
    <span className="inline-flex max-w-[240px] items-center gap-2 rounded-control border border-line bg-surface-2/70 px-2.5 py-1.5 text-[12.5px]">
      <span className="shrink-0 text-muted">{step.channel === 'sms' ? <MessageSquare className="size-3.5" /> : <Mail className="size-3.5" />}</span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-faint">{step.channel}</span>
        <span className="line-clamp-2 text-fg/90">{step.body || 'No message'}</span>
      </span>
    </span>
  )
}

function FieldInput(props: React.ComponentPropsWithoutRef<typeof Input>) {
  const id = useFieldId()
  return <Input id={id} {...props} />
}

function FieldSelect(props: React.ComponentPropsWithoutRef<typeof Select>) {
  const id = useFieldId()
  return <Select id={id} {...props} />
}

function AutomationDialog({ open, initial, onClose }: { open: boolean; initial?: Automation; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [trigger, setTrigger] = useState<string>(AUTOMATION_TRIGGERS[0].key)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? '')
    setTrigger(initial?.trigger ?? AUTOMATION_TRIGGERS[0].key)
    setMessage(initial?.steps.find((step) => step.channel === 'sms')?.body ?? '')
  }, [open, initial])

  const save = useApiMutation(
    (input: { name: string; trigger: string; message: string }) => {
      const payload = { name: input.name, trigger: input.trigger, steps: buildSteps(input.message) }
      return initial
        ? api<{ automation: Automation }>(`/automations/${initial.id}`, { method: 'PATCH', json: payload })
        : api<{ automation: Automation }>('/automations', { method: 'POST', json: payload })
    },
    ['automations', 'overview'],
    {
      onSuccess: () => {
        toast(initial ? 'Automation updated' : 'Automation created')
        onClose()
      },
    },
  )

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !message.trim()) return
    save.mutate({ name: name.trim(), trigger, message: message.trim() })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? 'Edit automation' : 'New automation'}
      description="Send a text right away, then follow up a day later."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="automation-form" loading={save.isPending} disabled={!name.trim() || !message.trim()}>
            {initial ? 'Save' : 'Create automation'}
          </Button>
        </>
      }
    >
      <form id="automation-form" onSubmit={submit} className="grid gap-4">
        <Field label="Name">
          <FieldInput required value={name} onChange={(e) => setName(e.target.value)} placeholder="Speed to lead" />
        </Field>
        <Field label="Start when">
          <FieldSelect value={trigger} onChange={(e) => setTrigger(e.target.value)}>
            {AUTOMATION_TRIGGERS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <Field label="SMS message" hint="Sent at once, then again after one day. Keep it short.">
          <Textarea
            required
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hi {{first_name}}, this is {{rep}} at Pitlane. You asked about the {{vehicle}}. Is now a good time?"
          />
        </Field>
        <p className="-mt-2 text-right text-[12px] tabular-nums text-faint">{message.length}/500</p>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </form>
    </Dialog>
  )
}
