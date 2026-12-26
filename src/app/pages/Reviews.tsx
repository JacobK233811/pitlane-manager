import { MessageSquare, Send, Star } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Avatar, Badge, Button, Card, Dialog, EmptyState, Field, PageHeader, Select, Skeleton, Textarea, useToast } from '../components/ui'
import { api, useApiMutation, useContacts, useReviews } from '../lib/api'
import { cx } from '../lib/cx'
import { relativeTime } from '../lib/format'
import type { Review, ReviewSource } from '../../shared/types'

type Filter = 'all' | 'needs_reply' | 'requested' | 'replied'

const filters: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'needs_reply', label: 'Needs reply' },
  { key: 'requested', label: 'Requests sent' },
  { key: 'replied', label: 'Replied' },
]

const sourceLabel: Record<ReviewSource, string> = { google: 'Google', facebook: 'Facebook', yelp: 'Yelp' }
const sourceTone: Record<ReviewSource, 'info' | 'accent' | 'warning'> = { google: 'info', facebook: 'accent', yelp: 'warning' }

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          style={{ width: size, height: size }}
          className={cx('shrink-0', star <= rating ? 'fill-warning text-warning' : 'fill-transparent text-line-strong')}
        />
      ))}
    </span>
  )
}

export function Reviews() {
  const { data, isLoading } = useReviews()
  const { data: contacts } = useContacts({ sort: 'name' })
  const toast = useToast()
  const [filter, setFilter] = useState<Filter>('all')
  const [replying, setReplying] = useState<Review | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [requestContact, setRequestContact] = useState('')

  const items = data?.items ?? []
  const shown = items.filter((review) => {
    if (filter === 'needs_reply') return review.status === 'received'
    if (filter === 'requested') return review.status === 'requested'
    if (filter === 'replied') return review.status === 'replied'
    return true
  })

  const counts: Record<Filter, number> = {
    all: items.length,
    needs_reply: data?.summary.needsReply ?? 0,
    requested: data?.summary.requested ?? 0,
    replied: items.filter((review) => review.status === 'replied').length,
  }

  const reply = useApiMutation(
    (input: { id: string; reply: string }) => api(`/reviews/${input.id}/reply`, { method: 'POST', json: { reply: input.reply } }),
    ['reviews', 'overview', 'contact'],
    {
      onSuccess: () => {
        toast('Reply posted')
        setReplying(null)
        setReplyBody('')
      },
    },
  )

  const request = useApiMutation(
    (contactId: string) => api('/reviews/request', { method: 'POST', json: { contactId } }),
    ['reviews', 'overview'],
    {
      onSuccess: () => {
        toast('Review request sent')
        setRequesting(false)
        setRequestContact('')
      },
    },
  )

  const distributionMax = Math.max(1, ...(data?.summary.distribution.map((row) => row.count) ?? [1]))

  return (
    <div className="mx-auto max-w-[1100px] p-5 sm:p-8">
      <PageHeader
        title="Reviews"
        subtitle="Reputation across Google, Facebook and Yelp."
        actions={
          <Button variant="primary" onClick={() => setRequesting(true)}>
            <Send />
            Request review
          </Button>
        }
      />

      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start gap-6">
            <div>
              <p className="text-[13px] text-muted">Average rating</p>
              <p className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                {isLoading ? '—' : (data?.summary.average ?? 0).toFixed(1)}
              </p>
              <div className="mt-2">
                <Stars rating={Math.round(data?.summary.average ?? 0)} size={15} />
              </div>
              <p className="mt-2 text-[12.5px] text-faint">{data?.summary.count ?? 0} reviews received</p>
            </div>
            <div className="min-w-[220px] flex-1">
              <ul className="flex flex-col gap-2">
                {(data?.summary.distribution ?? []).map((row) => (
                  <li key={row.stars} className="grid grid-cols-[44px_1fr_32px] items-center gap-2.5 text-[12.5px]">
                    <span className="flex items-center gap-1 text-muted">
                      {row.stars}
                      <Star className="size-3 fill-warning text-warning" />
                    </span>
                    <span className="h-2 overflow-hidden rounded-[4px] bg-surface-2">
                      <span className="block h-full rounded-[4px] bg-accent transition-[width]" style={{ width: `${(row.count / distributionMax) * 100}%` }} />
                    </span>
                    <span className="text-right tabular-nums text-faint">{row.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <Card className="flex flex-col justify-between p-5">
            <p className="text-[13px] text-muted">Awaiting reply</p>
            <p className="mt-2 text-[26px] font-semibold tracking-[-0.02em] tabular-nums">{data?.summary.needsReply ?? 0}</p>
            <p className="mt-1 text-[12px] text-faint">Buyers are waiting for an answer.</p>
          </Card>
          <Card className="flex flex-col justify-between p-5">
            <p className="text-[13px] text-muted">Requests sent</p>
            <p className="mt-2 text-[26px] font-semibold tracking-[-0.02em] tabular-nums">{data?.summary.requested ?? 0}</p>
            <p className="mt-1 text-[12px] text-faint">No review has come back yet.</p>
          </Card>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-1.5">
        {filters.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={cx(
              'inline-flex h-8 items-center gap-2 rounded-control px-3 text-[13px] font-medium transition-colors',
              filter === tab.key ? 'bg-fg text-white' : 'border border-line-strong bg-surface text-muted hover:text-fg',
            )}
          >
            {tab.label}
            <span className={cx('tabular-nums', filter === tab.key ? 'text-white/60' : 'text-faint')}>{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-2.5">
        {isLoading &&
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-card" />)}

        {!isLoading &&
          shown.map((review) => (
            <Card key={review.id} className="p-5">
              <div className="flex flex-wrap items-start gap-3">
                {review.contactName ? (
                  review.contactId ? (
                    <Link to={`/contacts/${review.contactId}`} className="shrink-0">
                      <Avatar name={review.contactName} hue={review.contactHue ?? 220} size={34} />
                    </Link>
                  ) : (
                    <Avatar name={review.contactName} hue={review.contactHue ?? 220} size={34} />
                  )
                ) : (
                  <Avatar name="Buyer" hue={220} size={34} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {review.contactName ? (
                      review.contactId ? (
                        <Link to={`/contacts/${review.contactId}`} className="text-[13.5px] font-medium hover:underline">
                          {review.contactName}
                        </Link>
                      ) : (
                        <span className="text-[13.5px] font-medium">{review.contactName}</span>
                      )
                    ) : (
                      <span className="text-[13.5px] font-medium text-muted">Buyer</span>
                    )}
                    <Badge tone={sourceTone[review.source]}>{sourceLabel[review.source]}</Badge>
                    {review.status === 'requested' && <Badge tone="neutral">Awaiting response</Badge>}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[12px] text-faint">
                    <Stars rating={review.rating} size={13} />
                    <span className="tabular-nums">{relativeTime(review.createdAt)}</span>
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-fg/90">
                    {review.body ?? 'Review request sent. The buyer has not written a review yet.'}
                  </p>
                  {review.reply ? (
                    <div className="mt-3 rounded-control border border-line bg-bg px-3 py-2.5">
                      <p className="text-[12px] font-medium text-muted">Your reply</p>
                      <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">{review.reply}</p>
                    </div>
                  ) : (
                    review.status !== 'requested' && (
                      <Button
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setReplying(review)
                          setReplyBody('')
                        }}
                      >
                        <MessageSquare />
                        Reply
                      </Button>
                    )
                  )}
                </div>
              </div>
            </Card>
          ))}

        {!isLoading && shown.length === 0 && (
          <Card>
            <EmptyState
              icon={<Star />}
              title={filter === 'all' ? 'No reviews yet' : 'Nothing in this filter'}
              description={
                filter === 'requested'
                  ? 'Send a review request from a delivered deal and it shows here.'
                  : 'Reviews from Google, Facebook and Yelp arrive here after a request.'
              }
              action={
                filter === 'all' ? (
                  <Button onClick={() => setRequesting(true)}>
                    <Send />
                    Request review
                  </Button>
                ) : undefined
              }
            />
          </Card>
        )}
      </div>

      <Dialog
        open={Boolean(replying)}
        onClose={() => setReplying(null)}
        title="Reply to review"
        description={replying?.contactName ? `Your reply is public under the ${sourceLabel[replying.source]} review.` : undefined}
        footer={
          <>
            <Button onClick={() => setReplying(null)}>Cancel</Button>
            <Button
              variant="primary"
              loading={reply.isPending}
              disabled={!replyBody.trim()}
              onClick={() => replying && reply.mutate({ id: replying.id, reply: replyBody.trim() })}
            >
              Post reply
            </Button>
          </>
        }
      >
        <Field label="Reply">
          <Textarea value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder="Thank you for the feedback. We would like to make this right." />
        </Field>
        {reply.error && <p role="alert" className="mt-2 text-[13px] text-danger">{reply.error.message}</p>}
      </Dialog>

      <Dialog
        open={requesting}
        onClose={() => setRequesting(false)}
        title="Request a review"
        description="We email the buyer a short thank-you note with a link to your Google page."
        footer={
          <>
            <Button onClick={() => setRequesting(false)}>Cancel</Button>
            <Button variant="primary" loading={request.isPending} disabled={!requestContact} onClick={() => request.mutate(requestContact)}>
              Send request
            </Button>
          </>
        }
      >
        <Field label="Buyer">
          <Select value={requestContact} onChange={(e) => setRequestContact(e.target.value)}>
            <option value="">Choose a lead</option>
            {contacts?.items.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.firstName} {contact.lastName}
              </option>
            ))}
          </Select>
        </Field>
        {request.error && <p role="alert" className="mt-2 text-[13px] text-danger">{request.error.message}</p>}
      </Dialog>
    </div>
  )
}
