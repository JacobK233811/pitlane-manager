import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  Car,
  CheckSquare,
  FileText,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Sparkles,
  Star,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { AreaChart, StageBars } from '../components/charts'
import { Avatar, Badge, Card, Checkbox, PageHeader, Skeleton } from '../components/ui'
import { api, useApiMutation, useMe, useOverview } from '../lib/api'
import { cx } from '../lib/cx'
import { dueLabel, money, relativeTime } from '../lib/format'
import { DEAL_STAGES, type Activity, type AppointmentKind } from '../../shared/types'

const stageTone: Record<string, string> = {
  new: '#c6c6d2',
  contacted: '#9d99f0',
  appointment: '#5a55de',
  showed: '#2f77d1',
  negotiation: '#c27a12',
  sold: '#1d9a66',
  lost: '#d4462f',
}

export const activityIcon: Record<Activity['kind'], ReactNode> = {
  note: <MessageSquare />,
  call: <Phone />,
  email: <Mail />,
  sms: <MessageSquare />,
  meeting: <Calendar />,
  stage: <Sparkles />,
  file: <FileText />,
  created: <Plus />,
}

export const appointmentKind: Record<AppointmentKind, { label: string; icon: ReactNode }> = {
  test_drive: { label: 'Test drive', icon: <Car /> },
  service: { label: 'Service', icon: <CalendarClock /> },
  delivery: { label: 'Delivery', icon: <CheckSquare /> },
  call: { label: 'Call', icon: <Phone /> },
}

const clock = (ts: number) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export function Overview() {
  const { data, isLoading } = useOverview()
  const { data: me } = useMe()
  // The admin runs the platform, not a lot: use CRM words, not lot words.
  const crmOnly = me?.user.role === 'admin'
  const toggle = useApiMutation(
    (input: { id: string; done: boolean }) => api(`/tasks/${input.id}`, { method: 'PATCH', json: { done: input.done } }),
    ['overview', 'tasks'],
  )

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const first = me?.user.name?.split(' ')[0]

  const kpis = data
    ? [
        {
          label: 'New leads today',
          value: String(data.kpis.leadsToday),
          delta: data.kpis.leadsYesterday ? (data.kpis.leadsToday - data.kpis.leadsYesterday) / data.kpis.leadsYesterday : null,
          hint: `vs ${data.kpis.leadsYesterday} yesterday`,
        },
        {
          label: 'Appointments today',
          value: String(data.kpis.appointmentsToday),
          hint: data.kpis.unreadMessages ? `${data.kpis.unreadMessages} unread in the inbox` : 'Inbox is clear',
        },
        {
          label: 'Sold this month',
          value: money(data.kpis.soldThisMonth),
          delta: data.kpis.soldLastMonth ? (data.kpis.soldThisMonth - data.kpis.soldLastMonth) / data.kpis.soldLastMonth : null,
          hint: crmOnly ? `${data.kpis.soldUnits} deals closed` : `${data.kpis.soldUnits} vehicles delivered`,
        },
        {
          label: 'Speed to lead',
          value: data.kpis.avgResponseMin === null ? '—' : `${data.kpis.avgResponseMin}m`,
          hint: 'average time to first reply',
        },
      ]
    : []

  return (
    <div className="mx-auto max-w-[1200px] p-5 sm:p-8">
      <PageHeader title={`${greeting}${first ? `, ${first}` : ''}`} subtitle={crmOnly ? 'Your desk for today.' : 'Here is the lot today.'} />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-card" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="flex h-[104px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[24px] font-semibold tabular-nums tracking-[-0.02em]">{kpi.value}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-faint">
                    {kpi.delta !== undefined && kpi.delta !== null && (
                      <span className={cx('inline-flex items-center font-medium', kpi.delta >= 0 ? 'text-success' : 'text-danger')}>
                        {kpi.delta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                        {Math.abs(Math.round(kpi.delta * 100))}%
                      </span>
                    )}
                    {kpi.hint}
                  </p>
                </div>
              </Card>
            ))}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Sold revenue</h2>
            <span className="text-[12.5px] text-faint">Last 6 months</span>
          </div>
          <div className="mt-4">{data ? <AreaChart data={data.soldSeries} /> : <Skeleton className="h-[220px]" />}</div>
        </Card>
        <Card className="flex flex-col p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Pipeline</h2>
            <Link to="/deals" className="text-[12.5px] text-muted hover:text-fg">
              {data ? money(data.kpis.pipelineValue) : 'Open board'}
            </Link>
          </div>
          <div className="mt-5 flex-1">
            {data ? (
              <StageBars
                data={data.stageTotals
                  .filter((s) => s.stage !== 'sold' && s.stage !== 'lost')
                  .map((s) => ({
                    label: DEAL_STAGES.find((d) => d.key === s.stage)?.label ?? s.stage,
                    value: s.value,
                    count: s.count,
                    tone: stageTone[s.stage],
                  }))}
              />
            ) : (
              <Skeleton className="h-[200px]" />
            )}
          </div>
          {data && data.kpis.reviewRating !== null && (
            <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-3 text-[12.5px] text-muted">
              <Star className="size-3.5 fill-warning text-warning" />
              <span className="font-medium text-fg">{data.kpis.reviewRating.toFixed(1)}</span>
              from {data.kpis.reviewCount} reviews
            </div>
          )}
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">{crmOnly ? 'Today' : 'Today at the store'}</h2>
            <Link to="/appointments" className="text-[12.5px] text-muted hover:text-fg">
              Schedule
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {data?.todayAppointments.map((a) => (
              <li key={a.id} className="flex items-start gap-3 py-3">
                <span className="w-[54px] shrink-0 pt-0.5 text-[12.5px] font-medium tabular-nums text-muted">{clock(a.startsAt)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">
                    {a.contactId ? (
                      <Link to={`/contacts/${a.contactId}`} className="hover:underline">
                        {a.contactName}
                      </Link>
                    ) : (
                      'Walk-in'
                    )}
                  </p>
                  <p className="truncate text-[12.5px] text-faint">{[appointmentKind[a.kind].label, a.vehicleLabel ?? a.notes].filter(Boolean).join(' · ')}</p>
                </div>
                <span className="mt-0.5 text-muted [&_svg]:size-4">{appointmentKind[a.kind].icon}</span>
              </li>
            ))}
            {data && data.todayAppointments.length === 0 && (
              <li className="flex flex-col items-center py-8 text-center">
                <CalendarClock className="size-5 text-faint" />
                <p className="mt-2 text-[13px] text-muted">No appointments booked</p>
              </li>
            )}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Inbox</h2>
            <Link to="/inbox" className="text-[12.5px] text-muted hover:text-fg">
              Open
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {data?.recentConversations.map((c) => (
              <li key={c.id}>
                <Link to="/inbox" className="flex items-center gap-3 py-3">
                  <Avatar name={c.contactName} hue={c.contactHue} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{c.contactName}</p>
                    <p className="truncate text-[12.5px] text-faint">{c.lastMessage}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[11.5px] tabular-nums text-faint">{relativeTime(c.lastMessageAt)}</span>
                    {c.unread > 0 && <Badge tone="accent">{c.unread}</Badge>}
                  </div>
                </Link>
              </li>
            ))}
            {data && data.recentConversations.length === 0 && (
              <li className="flex flex-col items-center py-8 text-center">
                <MessageSquare className="size-5 text-faint" />
                <p className="mt-2 text-[13px] text-muted">No messages yet</p>
              </li>
            )}
          </ul>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">Up next</h2>
            <Link to="/tasks" className="text-[12.5px] text-muted hover:text-fg">
              All tasks
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {data?.upcomingTasks.map((t) => {
              const due = dueLabel(t.dueAt)
              return (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <Checkbox aria-label={`Complete ${t.title}`} checked={Boolean(t.doneAt)} onChange={(e) => toggle.mutate({ id: t.id, done: e.target.checked })} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px]">{t.title}</p>
                    {(t.contactName || t.dealTitle) && <p className="truncate text-[12.5px] text-faint">{t.contactName ?? t.dealTitle}</p>}
                  </div>
                  <Badge tone={due.tone === 'muted' ? 'neutral' : due.tone}>{due.label}</Badge>
                </li>
              )
            })}
            {data && data.upcomingTasks.length === 0 && (
              <li className="flex flex-col items-center py-8 text-center">
                <Users className="size-5 text-faint" />
                <p className="mt-2 text-[13px] text-muted">You are all caught up</p>
              </li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  )
}
