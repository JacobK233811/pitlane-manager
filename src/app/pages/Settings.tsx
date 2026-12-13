import { useState, type FormEvent } from 'react'

import { Avatar, Badge, Button, ConfirmDialog, Field, Input, PageHeader, useToast } from '../components/ui'
import { api, useApiMutation, useMe } from '../lib/api'

export function Settings() {
  const { data: me } = useMe()
  const toast = useToast()
  const [name, setName] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'reset' | 'clear' | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [passwords, setPasswords] = useState({ current: '', next: '' })
  const [changing, setChanging] = useState(false)

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    setChanging(true)
    try {
      await api('/auth/password', { method: 'POST', json: { current: passwords.current, password: passwords.next } })
      setPasswords({ current: '', next: '' })
      toast('Password changed. Other sessions are signed out.')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not change the password.', 'danger')
    } finally {
      setChanging(false)
    }
  }

  async function signOut() {
    setSigningOut(true)
    try {
      await api('/auth/logout', { method: 'POST' })
    } finally {
      window.location.assign('/')
    }
  }

  const rename = useApiMutation((value: string) => api('/workspace', { method: 'PATCH', json: { name: value } }), ['me'], {
    onSuccess: () => toast('Workspace renamed'),
  })
  const reset = useApiMutation(() => api('/workspace/reset', { method: 'POST' }), ['me', 'overview', 'contacts', 'companies', 'deals', 'tasks', 'vehicles', 'inbox', 'appointments', 'automations', 'reviews'], {
    onSuccess: () => {
      setConfirm(null)
      toast('Sample data loaded')
    },
  })
  const clear = useApiMutation(() => api('/workspace/data', { method: 'DELETE' }), ['me', 'overview', 'contacts', 'companies', 'deals', 'tasks', 'vehicles', 'inbox', 'appointments', 'automations', 'reviews'], {
    onSuccess: () => {
      setConfirm(null)
      toast('Workspace cleared')
    },
  })

  if (!me) return null
  const value = name ?? me.workspace.name

  return (
    <div className="mx-auto max-w-[720px] p-5 sm:p-8">
      <PageHeader title="Settings" />

      <section className="mt-8">
        <h2 className="text-[14px] font-semibold">Account</h2>
        <div className="mt-3 flex items-center gap-4 rounded-card border border-line p-4">
          <Avatar name={me.user.name ?? me.user.email ?? 'You'} hue={210} src={me.user.picture} size={48} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">{me.user.name ?? 'Signed in'}</p>
            {me.user.email && <p className="truncate text-[13px] text-muted">{me.user.email}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={me.user.role === 'admin' ? 'accent' : me.user.role === 'demo' ? 'neutral' : 'info'}>
              {me.user.role === 'admin' ? 'Admin' : me.user.role === 'demo' ? 'Demo' : 'Dealer'}
            </Badge>
            {me.capabilities.auth === 'freebuff' ? (
              <form method="post" action="/auth/freebuff/signout">
                <input type="hidden" name="returnTo" value="/" />
                <Button type="submit">Sign out</Button>
              </form>
            ) : (
              <Button onClick={signOut} loading={signingOut}>
                Sign out
              </Button>
            )}
          </div>
        </div>
        {me.user.role === 'demo' && (
          <p className="mt-2 text-[12.5px] text-faint">
            This is the shared demo workspace. Everyone who opens the demo sees the same data, and an admin can reset it.
          </p>
        )}
        {me.user.role === 'admin' && (
          <p className="mt-2 text-[12.5px] text-faint">
            You can create customer accounts, change roles and reset the demo from the Admin page.
          </p>
        )}
      </section>

      {me.capabilities.auth === 'password' && (
        <section className="mt-8">
          <h2 className="text-[14px] font-semibold">Password</h2>
          <form onSubmit={changePassword} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Current password">
              <Input
                type="password"
                value={passwords.current}
                onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label="New password" hint="At least 8 characters. Other sessions are signed out.">
              <Input
                type="password"
                value={passwords.next}
                onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" loading={changing} disabled={!passwords.current || passwords.next.length < 8}>
                Change password
              </Button>
            </div>
          </form>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-[14px] font-semibold">Workspace</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (value.trim() && value !== me.workspace.name) rename.mutate(value.trim())
          }}
          className="mt-3 flex items-end gap-2"
        >
          <Field label="Name" className="flex-1">
            <Input value={value} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </Field>
          <Button variant="primary" type="submit" loading={rename.isPending} disabled={!value.trim() || value === me.workspace.name}>
            Save
          </Button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="text-[14px] font-semibold">Connections</h2>
        <ul className="mt-3 divide-y divide-line rounded-card border border-line">
          {[
            ['Database', me.capabilities.database, 'PostgreSQL on AWS Amplify'],
            ['File storage', me.capabilities.files, 'Not part of this preview'],
            ['Sign-in', true, me.capabilities.auth === 'freebuff' ? 'Sign in with Freebuff' : 'Email and password'],
          ].map(([label, ok, detail]) => (
            <li key={label as string} className="flex h-13 items-center gap-3 px-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium">{label}</span>
                <span className="block truncate text-[12px] text-faint">{detail}</span>
              </span>
              <Badge tone={ok ? 'success' : 'neutral'} dot>
                {ok ? 'Connected' : 'Not connected'}
              </Badge>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-[14px] font-semibold">Data</h2>
        <div className="mt-3 divide-y divide-line rounded-card border border-line">
          <div className="flex items-center gap-3 p-4">
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-medium">Load sample data</span>
              <span className="block text-[12.5px] text-muted">Adds the sample dealership: leads, deals, cars, appointments, tasks and messages. Everything else is replaced.</span>
            </span>
            <Button onClick={() => setConfirm('reset')}>Load</Button>
          </div>
          <div className="flex items-center gap-3 p-4">
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-medium">Clear workspace</span>
              <span className="block text-[12.5px] text-muted">Deletes every record and file. This cannot be undone.</span>
            </span>
            <Button variant="danger" onClick={() => setConfirm('clear')}>
              Clear
            </Button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirm === 'reset'}
        onClose={() => setConfirm(null)}
        onConfirm={() => reset.mutate(undefined)}
        loading={reset.isPending}
        title="Load sample data?"
        description="Everything in the workspace is replaced with the sample leads, deals, cars, appointments, tasks and messages."
        confirmLabel="Load sample data"
      />
      <ConfirmDialog
        open={confirm === 'clear'}
        onClose={() => setConfirm(null)}
        onConfirm={() => clear.mutate(undefined)}
        loading={clear.isPending}
        title="Clear the workspace?"
        description="Every contact, company, deal, task, note and file is deleted."
        confirmLabel="Clear everything"
      />
    </div>
  )
}
