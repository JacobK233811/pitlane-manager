import { ClipboardList, Clock, MoreHorizontal, Star, Store } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Field,
  Menu,
  PageHeader,
  Skeleton,
  Stars,
  Textarea,
  useToast,
} from '../components/ui'
import { api, useApiMutation, useJobs } from '../lib/api'
import { cx } from '../lib/cx'
import { clockTime, dayHeading, money } from '../lib/format'
import { JOB_STATUSES, VENDOR_CATEGORIES, type JobStatus, type MarketplaceJob } from '../../shared/types'

type Filter = 'all' | JobStatus

const statusTone: Record<JobStatus, 'warning' | 'info' | 'accent' | 'success' | 'neutral'> = {
  requested: 'warning',
  accepted: 'info',
  in_progress: 'accent',
  completed: 'success',
  canceled: 'neutral',
}

const statusLabel: Record<JobStatus, string> = {
  requested: 'Requested',
  accepted: 'Accepted',
  in_progress: 'In progress',
  completed: 'Completed',
  canceled: 'Canceled',
}

const categoryLabel = Object.fromEntries(VENDOR_CATEGORIES.map((c) => [c.key, c.label])) as Record<string, string>

const nextStep: Partial<Record<JobStatus, { label: string; next: JobStatus }>> = {
  requested: { label: 'Accept job', next: 'accepted' },
  accepted: { label: 'Start job', next: 'in_progress' },
  in_progress: { label: 'Mark complete', next: 'completed' },
}

export function WorkOrders() {
  const { data, isLoading } = useJobs()
  const [filter, setFilter] = useState<Filter>('all')
  const [rating, setRating] = useState<MarketplaceJob | null>(null)
  const navigate = useNavigate()
  const toast = useToast()

  const items = data?.items ?? []
  const shown = useMemo(() => (filter === 'all' ? items : items.filter((job) => job.status === filter)), [items, filter])
  const counts: Record<Filter, number> = {
    all: items.length,
    requested: items.filter((job) => job.status === 'requested').length,
    accepted: items.filter((job) => job.status === 'accepted').length,
    in_progress: items.filter((job) => job.status === 'in_progress').length,
    completed: items.filter((job) => job.status === 'completed').length,
    canceled: items.filter((job) => job.status === 'canceled').length,
  }

  const move = useApiMutation(
    (input: { id: string; status: JobStatus }) => api(`/marketplace/jobs/${input.id}`, { method: 'PATCH', json: { status: input.status } }),
    ['jobs', 'vendors', 'vendor'],
    { onSuccess: (_result, input) => toast(`Job marked ${statusLabel[input.status].toLowerCase()}`) },
  )

  const kpis = [
    { label: 'Waiting to accept', value: String(counts.requested), hint: 'Vendors have not replied yet' },
    { label: 'In progress', value: String(counts.in_progress), hint: `${counts.accepted} accepted and booked` },
    { label: 'Completed', value: String(counts.completed), hint: data ? `${money(data.summary.spend)} spent in total` : undefined },
    {
      label: 'Satisfaction',
      value: data?.summary.rating === null ? '—' : (data?.summary.rating ?? 0).toFixed(1),
      hint: data ? `${counts.completed} completed jobs rated` : undefined,
    },
  ]

  return (
    <div className="mx-auto max-w-[1100px] p-5 sm:p-8">
      <PageHeader
        title="Work orders"
        subtitle="Vendor jobs you booked from the marketplace, from request to score."
        actions={
          <Button variant="primary" onClick={() => navigate('/marketplace')}>
            <Store />
            Book a vendor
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
                  <p className="text-[22px] font-semibold tabular-nums tracking-[-0.02em]">{kpi.value}</p>
                  <p className="mt-0.5 truncate text-[12px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        {(['all', ...JOB_STATUSES.map((s) => s.key)] as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cx(
              'inline-flex h-8 items-center gap-2 rounded-control px-3 text-[13px] font-medium transition-colors',
              filter === key ? 'bg-fg text-white' : 'border border-line-strong bg-surface text-muted hover:text-fg',
            )}
          >
            {key === 'all' ? 'All' : statusLabel[key]}
            <span className={cx('tabular-nums', filter === key ? 'text-white/60' : 'text-faint')}>{counts[key]}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-card" />)}

        {!isLoading &&
          shown.map((job) => {
            const step = nextStep[job.status]
            const busy = move.isPending && move.variables?.id === job.id
            return (
              <Card key={job.id} className="p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <Avatar name={job.vendorName} hue={job.vendorHue} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13.5px] font-semibold">{job.service}</p>
                      <Badge tone={statusTone[job.status]} dot={job.status === 'in_progress'}>
                        {statusLabel[job.status]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[12.5px] text-muted">
                      {job.vendorName}
                      {job.vendorBusiness ? ` · ${job.vendorBusiness}` : ''}
                      {` · ${categoryLabel[job.vendorCategory] ?? job.vendorCategory}`}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-faint">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="size-3.5" />
                        {dayHeading(job.startsAt)} · {clockTime(job.startsAt)} · {Math.round(job.durationMin / 60)}h
                      </span>
                      <span className="truncate">{job.vehicleLabel ?? 'No vehicle'}</span>
                    </p>
                    {job.notes && <p className="mt-1 line-clamp-1 text-[12px] text-muted">{job.notes}</p>}
                    {job.feedback && (
                      <p className="mt-1.5 text-[12px] text-muted">
                        <Stars rating={job.rating ?? 0} size={12} className="mr-1.5 align-[-2px]" />“{job.feedback}”
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="text-[13.5px] font-semibold tabular-nums">{money(job.total)}</p>
                    <div className="flex items-center gap-1.5">
                      {job.status === 'completed' && job.rating === null && (
                        <Button variant="secondary" size="sm" onClick={() => setRating(job)}>
                          <Star />
                          Rate
                        </Button>
                      )}
                      {step && (
                        <Button
                          variant="primary"
                          size="sm"
                          loading={busy}
                          onClick={() => move.mutate({ id: job.id, status: step.next })}
                        >
                          {step.label}
                        </Button>
                      )}
                      {job.status !== 'completed' && job.status !== 'canceled' && (
                        <Menu
                          trigger={
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${job.service}`}>
                              <MoreHorizontal />
                            </Button>
                          }
                          items={[{ label: 'Cancel job', danger: true, onSelect: () => move.mutate({ id: job.id, status: 'canceled' }) }]}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}

        {!isLoading && shown.length === 0 && (
          <Card>
            <EmptyState
              icon={<ClipboardList />}
              title={filter === 'all' ? 'No work orders yet' : 'Nothing in this filter'}
              description="Book a vendor from the marketplace and the job shows up here."
              action={
                filter === 'all' ? (
                  <Button variant="primary" onClick={() => navigate('/marketplace')}>
                    <Store />
                    Book a vendor
                  </Button>
                ) : undefined
              }
            />
          </Card>
        )}
      </div>

      <RateDialog job={rating} onClose={() => setRating(null)} />
    </div>
  )
}

function RateDialog({ job, onClose }: { job: MarketplaceJob | null; onClose: () => void }) {
  const toast = useToast()
  const [score, setScore] = useState(0)
  const [feedback, setFeedback] = useState('')

  const save = useApiMutation(
    (input: { id: string; rating: number; feedback: string }) =>
      api(`/marketplace/jobs/${input.id}/rate`, { method: 'POST', json: { rating: input.rating, feedback: input.feedback } }),
    ['jobs', 'vendors', 'vendor'],
    {
      onSuccess: () => {
        toast('Score saved')
        setScore(0)
        setFeedback('')
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={Boolean(job)}
      onClose={onClose}
      title="Rate the job"
      description={job ? `${job.vendorName} · ${job.service}. This score shows on their profile.` : undefined}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={save.isPending}
            disabled={score === 0}
            onClick={() => job && save.mutate({ id: job.id, rating: score, feedback: feedback.trim() })}
          >
            Save score
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div>
          <p className="text-[13px] font-medium">Satisfaction</p>
          <div className="mt-2 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`${value} stars`}
                onClick={() => setScore(value)}
                className="grid size-9 place-items-center rounded-control hover:bg-surface-2"
              >
                <Star className={cx('size-6', value <= score ? 'fill-warning text-warning' : 'fill-transparent text-line-strong')} />
              </button>
            ))}
            <span className="ml-2 text-[12.5px] text-muted">{score ? `${score} of 5` : 'Tap a star'}</span>
          </div>
        </div>
        <Field label="Feedback" hint="Shown to your team and the vendor">
          <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="On time, clean work, fair price?" />
        </Field>
        {save.error && <p role="alert" className="text-[13px] text-danger">{save.error.message}</p>}
      </div>
    </Dialog>
  )
}
