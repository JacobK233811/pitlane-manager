import { ArrowLeft, Mail, MessageSquare, Plus, Search, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { Avatar, Button, Dialog, EmptyState, Field, Input, PageHeader, Select, Skeleton, Textarea, useToast } from '../components/ui'
import { api, useApiMutation, useContacts, useConversation, useInbox } from '../lib/api'
import { cx } from '../lib/cx'
import { relativeTime } from '../lib/format'
import type { Channel, Conversation, Message } from '../../shared/types'

// Shared inbox: every text and email thread in one place, in the layout
// dealership teams know from other growth platforms.

export function Inbox() {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [composing, setComposing] = useState(false)
  const { data, isLoading } = useInbox(query)
  const items = data?.items ?? []

  // Open the newest thread on wide screens so the pane is never empty there.
  useEffect(() => {
    if (selected || items.length === 0) return
    if (typeof window === 'undefined') return
    if (window.matchMedia('(min-width: 768px)').matches) setSelected(items[0].id)
  }, [items, selected])

  function open(id: string) {
    setSelected(id)
    setMobileOpen(true)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mx-auto w-full max-w-[1400px] px-5 pt-5 sm:px-8 sm:pt-8">
        <PageHeader
          title="Inbox"
          subtitle={data ? `${data.unread} unread ${data.unread === 1 ? 'message' : 'messages'}` : undefined}
          actions={
            <Button variant="primary" onClick={() => setComposing(true)}>
              <Plus />
              New message
            </Button>
          }
        />
      </div>

      <div className="mx-auto mt-4 flex min-h-0 w-full max-w-[1400px] flex-1 overflow-hidden px-5 pb-5 sm:px-8 sm:pb-8">
        <div className="flex min-h-0 w-full overflow-hidden rounded-card border border-line bg-surface">
          <div
            className={cx(
              'min-h-0 w-full flex-col border-line md:flex md:w-[320px] md:shrink-0 md:border-r',
              mobileOpen ? 'hidden' : 'flex',
            )}
          >
            <div className="flex h-14 shrink-0 items-center border-b border-line px-3">
              <span className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search conversations"
                  className="pl-9"
                  aria-label="Search conversations"
                />
              </span>
            </div>
            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
              {isLoading && (
                <div className="flex flex-col gap-2 p-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-14 rounded-control" />
                  ))}
                </div>
              )}
              {!isLoading && items.length === 0 && (
                <EmptyState
                  icon={<MessageSquare />}
                  title="No conversations"
                  description={query ? 'No thread matches that search.' : 'Texts and emails from your leads land here.'}
                  action={
                    <Button variant="primary" onClick={() => setComposing(true)}>
                      <Plus />
                      New message
                    </Button>
                  }
                />
              )}
              <ul className="flex flex-col p-1.5">
                {items.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => open(c.id)}
                      className={cx(
                        'flex w-full items-start gap-3 rounded-control px-2.5 py-2.5 text-left transition-colors',
                        selected === c.id ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                      )}
                    >
                      <Avatar name={c.contactName} hue={c.contactHue} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{c.contactName}</span>
                          <span className="shrink-0 text-[11.5px] tabular-nums text-faint">{relativeTime(c.lastMessageAt)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5">
                          {c.channel === 'email' ? <Mail className="size-3 shrink-0 text-faint" /> : <MessageSquare className="size-3 shrink-0 text-faint" />}
                          <span className={cx('min-w-0 flex-1 truncate text-[12.5px]', c.unread ? 'text-fg' : 'text-muted')}>{c.lastMessage}</span>
                          {c.unread > 0 && (
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-white">{c.unread}</span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className={cx('min-h-0 min-w-0 flex-1 flex-col md:flex', mobileOpen ? 'flex' : 'hidden')}>
            {selected ? (
              <Thread
                key={selected}
                id={selected}
                onBack={() => setMobileOpen(false)}
              />
            ) : (
              <div className="grid min-h-0 flex-1 place-items-center">
                <EmptyState icon={<MessageSquare />} title="Pick a conversation" description="Choose a thread on the left, or start a new message." />
              </div>
            )}
          </div>
        </div>
      </div>

      <NewMessageDialog open={composing} onClose={() => setComposing(false)} onSent={(id) => open(id)} />
    </div>
  )
}

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, isLoading } = useConversation(id)
  const [body, setBody] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const marked = useRef<string | null>(null)
  const markRead = useApiMutation((conversationId: string) => api(`/inbox/${conversationId}`, { method: 'PATCH' }), ['inbox'])

  useEffect(() => {
    if (marked.current === id) return
    marked.current = id
    markRead.mutate(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const messages = data?.messages ?? []

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, id])

  const send = useApiMutation(
    (text: string) => api<{ message: Message }>(`/inbox/${id}/messages`, { method: 'POST', json: { body: text } }),
    ['inbox', 'conversation', 'overview', 'contact', 'contacts'],
    { onSuccess: () => setBody('') },
  )

  function submit() {
    const text = body.trim()
    if (!text || send.isPending) return
    send.mutate(text)
  }

  const conversation = data?.conversation
  const channel = conversation?.channel ?? 'sms'

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-3 sm:px-4">
        <Button variant="ghost" size="icon-sm" aria-label="Back to conversations" onClick={onBack} className="md:hidden">
          <ArrowLeft />
        </Button>
        {conversation ? (
          <>
            <Avatar name={conversation.contactName} hue={conversation.contactHue} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold">{conversation.contactName}</p>
              <p className="flex items-center gap-1 text-[12px] text-faint">
                {channel === 'email' ? <Mail className="size-3" /> : <MessageSquare className="size-3" />}
                {channel === 'email' ? 'Email' : 'Text message'}
              </p>
            </div>
            <Link
              to={`/contacts/${conversation.contactId}`}
              className="inline-flex h-8 shrink-0 items-center rounded-tile border border-line-strong bg-surface px-3 text-[13px] font-medium transition-colors hover:bg-surface-2"
            >
              View lead
            </Link>
          </>
        ) : (
          <Skeleton className="h-8 w-48" />
        )}
      </header>

      <div ref={scroller} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {isLoading && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className={cx('h-12 rounded-[16px]', i % 2 === 0 ? 'w-2/3' : 'ml-auto w-1/2')} />
            ))}
          </div>
        )}

        {!isLoading && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-[13.5px] text-muted">No messages yet. Send the first one.</p>
          </div>
        )}

        <ol className="flex flex-col gap-2">
          {messages.map((m, i) => {
            const previous = messages[i - 1]
            const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(m.createdAt).toDateString()
            return (
              <li key={m.id} className="flex flex-col">
                {newDay && (
                  <div className="my-3 flex items-center gap-3">
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-[11.5px] font-medium text-faint">
                      {new Date(m.createdAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                )}
                <div className={cx('flex', m.direction === 'out' ? 'justify-end' : 'justify-start')}>
                  <div className={cx('max-w-[78%]', m.direction === 'out' ? 'items-end' : 'items-start')}>
                    <p
                      className={cx(
                        'whitespace-pre-wrap rounded-[16px] px-3.5 py-2 text-[13.5px] leading-relaxed',
                        m.direction === 'out' ? 'bg-fg text-white' : 'bg-surface-2 text-fg',
                      )}
                    >
                      {m.body}
                    </p>
                    <p className={cx('mt-1 text-[11px] tabular-nums text-faint', m.direction === 'out' ? 'text-right' : 'text-left')}>
                      {new Date(m.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {send.error && <p role="alert" className="mb-2 text-[12.5px] text-danger">{send.error.message}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="rounded-control border border-line-strong bg-surface p-1.5 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15"
        >
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                submit()
              }
            }}
            placeholder={channel === 'email' ? 'Write an email…' : 'Write a text…'}
            aria-label="Message"
            className="max-h-[132px] min-h-[56px] resize-none border-0 bg-transparent px-2 py-1 focus:ring-0"
          />
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
            <span className="text-[11.5px] text-faint">
              {channel === 'email' ? 'Send with Enter' : 'Texts go out from your dealership number'}
            </span>
            <Button variant="primary" size="sm" type="submit" loading={send.isPending} disabled={!body.trim()}>
              <Send />
              Send
            </Button>
          </div>
        </form>
      </div>
    </>
  )
}

function NewMessageDialog({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: (id: string) => void }) {
  const toast = useToast()
  const { data: contacts } = useContacts({ sort: 'name' })
  const [contactId, setContactId] = useState('')
  const [channel, setChannel] = useState<Channel>('sms')
  const [body, setBody] = useState('')

  useEffect(() => {
    if (open) {
      setContactId('')
      setChannel('sms')
      setBody('')
    }
  }, [open])

  const create = useApiMutation(
    () => api<{ conversation: Conversation }>('/inbox', { method: 'POST', json: { contactId, channel, body } }),
    ['inbox', 'overview', 'contact', 'contacts'],
    {
      onSuccess: (result) => {
        toast('Message sent')
        onSent(result.conversation.id)
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New message"
      description="Start a text or email with a lead."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="new-message-form" loading={create.isPending} disabled={!contactId || !body.trim()}>
            Send
          </Button>
        </>
      }
    >
      <form
        id="new-message-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (contactId && body.trim()) create.mutate()
        }}
        className="grid gap-4"
      >
        <Field label="Lead">
          <Select value={contactId} onChange={(e) => setContactId(e.target.value)} required>
            <option value="">Choose a lead</option>
            {contacts?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.firstName} {c.lastName}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Channel">
          <Select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
            <option value="sms">Text message</option>
            <option value="email">Email</option>
          </Select>
        </Field>
        <Field label="Message">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Hi, this is Alex at Pitlane Motors…" required />
        </Field>
        {create.error && <p role="alert" className="text-[13px] text-danger">{create.error.message}</p>}
      </form>
    </Dialog>
  )
}
