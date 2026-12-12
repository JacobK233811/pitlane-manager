import { KeyRound, MoreHorizontal, Plus, RotateCcw, Shield, Trash2, UserCheck, UserX } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Field,
  Input,
  Menu,
  PageHeader,
  Select,
  Skeleton,
  useToast,
} from '../components/ui'
import { api, useAdminUsers, useApiMutation, useAuthStatus, useMe } from '../lib/api'
import { DEMO_EMAIL, DEMO_PASSWORD, type AdminUser, type UserRole } from '../../shared/auth'

const day = (ms: number | null) =>
  ms ? new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'

const roleTone: Record<UserRole, 'accent' | 'neutral' | 'info'> = { admin: 'accent', owner: 'info', demo: 'neutral' }
const roleLabel: Record<UserRole, string> = { admin: 'Admin', owner: 'Dealer', demo: 'Demo' }

export function Admin() {
  const { data: me } = useMe()
  const { data: status } = useAuthStatus()
  const { data, isLoading } = useAdminUsers(me?.user.role === 'admin')
  const toast = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [deleting, setDeleting] = useState<AdminUser | null>(null)
  const [form, setForm] = useState({ name: '', dealership: '', email: '', password: '', role: 'owner' as UserRole })

  const items = data?.items ?? []
  const dealers = items.filter((user) => user.role === 'owner').length
  const admins = items.filter((user) => user.role === 'admin').length

  const create = useApiMutation(
    (input: typeof form) => api('/admin/users', { method: 'POST', json: input }),
    ['admin-users'],
    {
      onSuccess: () => {
        setCreateOpen(false)
        setForm({ name: '', dealership: '', email: '', password: '', role: 'owner' })
        toast('Account created')
      },
    },
  )

  const patch = useApiMutation(
    (input: { id: string; disabled?: boolean; role?: UserRole }) => api(`/admin/users/${input.id}`, { method: 'PATCH', json: input }),
    ['admin-users'],
    { onSuccess: () => toast('Account updated') },
  )

  const setPassword = useApiMutation(
    (input: { id: string; password: string }) => api(`/admin/users/${input.id}/password`, { method: 'POST', json: { password: input.password } }),
    [],
    {
      onSuccess: () => {
        setResetTarget(null)
        setNewPassword('')
        toast('Password changed. Old sessions are signed out.')
      },
    },
  )

  const remove = useApiMutation((id: string) => api(`/admin/users/${id}`, { method: 'DELETE' }), ['admin-users'], {
    onSuccess: () => {
      setDeleting(null)
      toast('Account deleted')
    },
  })

  const resetDemo = useApiMutation(() => api('/admin/demo/reset', { method: 'POST' }), ['admin-users'], {
    onSuccess: () => toast('Demo data restored'),
  })

  function onCreate(e: FormEvent) {
    e.preventDefault()
    create.mutate(form)
  }

  return (
    <div className="mx-auto max-w-[1000px] p-5 sm:p-8">
      <PageHeader
        title="Admin"
        subtitle="Accounts, roles and the shared demo."
        actions={
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus />
            New account
          </Button>
        }
      />

      <div className="mt-6 grid grid-cols-3 gap-3">
        {isLoading
          ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[84px] rounded-card" />)
          : [
              { label: 'Accounts', value: items.length, hint: 'every login' },
              { label: 'Dealers', value: dealers, hint: 'customer workspaces' },
              { label: 'Admins', value: admins, hint: 'can manage this page' },
            ].map((kpi) => (
              <Card key={kpi.label} className="flex h-[84px] flex-col justify-between p-4">
                <p className="text-[13px] text-muted">{kpi.label}</p>
                <div>
                  <p className="text-[20px] font-semibold tracking-[-0.02em] tabular-nums">{kpi.value}</p>
                  <p className="text-[11.5px] text-faint">{kpi.hint}</p>
                </div>
              </Card>
            ))}
      </div>

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">Accounts</h2>
          <Badge tone="neutral" dot>
            Sign-ups {status?.signups ? 'open' : 'closed'}
          </Badge>
        </div>
        <p className="mt-1 text-[12.5px] text-muted">
          {status?.signups
            ? 'Anyone can create a dealer account from the sign-in page. Set PITLANE_SIGNUPS=closed to stop that.'
            : 'New sign-ups are off. Set PITLANE_SIGNUPS=open, or remove the variable, to allow them again.'}
        </p>

        <Card className="mt-3 overflow-hidden">
          {isLoading ? (
            <div className="flex flex-col gap-2 p-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((user) => {
                const self = user.id === me?.user.sub
                return (
                  <li key={user.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13.5px] font-medium">{user.name}</p>
                        {self && <span className="text-[11.5px] text-faint">you</span>}
                        {user.disabledAt !== null && <Badge tone="danger">Disabled</Badge>}
                      </div>
                      <p className="truncate text-[12.5px] text-muted">{user.email}</p>
                    </div>
                    <div className="hidden min-w-0 flex-1 sm:block">
                      <p className="truncate text-[12.5px]">{user.workspaceName ?? 'No workspace'}</p>
                      <p className="text-[11.5px] text-faint">Joined {day(user.createdAt)}</p>
                    </div>
                    <Badge tone={roleTone[user.role]}>{roleLabel[user.role]}</Badge>
                    <Menu
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
                          <MoreHorizontal />
                        </Button>
                      }
                      items={[
                        { label: 'Reset password', icon: <KeyRound />, onSelect: () => setResetTarget(user) },
                        {
                          label: user.disabledAt === null ? 'Disable account' : 'Enable account',
                          icon: user.disabledAt === null ? <UserX /> : <UserCheck />,
                          onSelect: () => patch.mutate({ id: user.id, disabled: user.disabledAt === null }),
                        },
                        ...(user.role === 'demo'
                          ? []
                          : [
                              {
                                label: user.role === 'admin' ? 'Make dealer' : 'Make admin',
                                icon: <Shield />,
                                onSelect: () => patch.mutate({ id: user.id, role: user.role === 'admin' ? 'owner' : 'admin' }),
                              },
                            ]),
                        { label: 'Delete account', icon: <Trash2 />, danger: true, onSelect: () => setDeleting(user) },
                      ]}
                    />
                  </li>
                )
              })}
              {items.length === 0 && <li className="px-4 py-10 text-center text-[13.5px] text-muted">No accounts yet.</li>}
            </ul>
          )}
        </Card>
      </section>

      <section className="mt-8">
        <h2 className="text-[14px] font-semibold">Demo workspace</h2>
        <Card className="mt-3 flex flex-wrap items-center gap-4 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium">Shared test login</p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {DEMO_EMAIL} / {DEMO_PASSWORD}. Anyone with the link can open it, so use Reset before a customer call.
            </p>
          </div>
          <Button onClick={() => resetDemo.mutate(undefined)} loading={resetDemo.isPending}>
            <RotateCcw />
            Reset demo data
          </Button>
        </Card>
      </section>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New account"
        description="Creates a login and an empty workspace. The demo stays separate."
        footer={
          <>
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="create-account" loading={create.isPending} disabled={!form.name || !form.email || form.password.length < 8}>
              Create
            </Button>
          </>
        }
      >
        <form id="create-account" onSubmit={onCreate} className="flex flex-col gap-3.5">
          <Field label="Name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} />
          </Field>
          <Field label="Dealership">
            <Input value={form.dealership} onChange={(e) => setForm({ ...form, dealership: e.target.value })} maxLength={60} placeholder="Northgate Auto" />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Temporary password" hint="At least 8 characters. Share it, then let them change it.">
            <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete="new-password" />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
              <option value="owner">Dealer</option>
              <option value="admin">Admin</option>
            </Select>
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        title="Reset password"
        description={resetTarget ? `${resetTarget.name} (${resetTarget.email}) is signed out everywhere.` : undefined}
        footer={
          <>
            <Button onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button
              variant="primary"
              loading={setPassword.isPending}
              disabled={newPassword.length < 8}
              onClick={() => resetTarget && setPassword.mutate({ id: resetTarget.id, password: newPassword })}
            >
              Set password
            </Button>
          </>
        }
      >
        <Field label="New password" hint="At least 8 characters.">
          <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
        </Field>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this account?"
        description={
          deleting
            ? `${deleting.name}'s login and every contact, deal, vehicle and message in that workspace are deleted. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete everything"
      />
    </div>
  )
}
