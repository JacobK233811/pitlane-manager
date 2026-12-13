import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { AdminUser, AuthStatus } from '../../shared/auth'
import type {
  Activity,
  AiAgent,
  BookingPage,
  AiMessage,
  AiSession,
  AiSetup,
  Appointment,
  AuctionPurchase,
  Automation,
  Company,
  Contact,
  Conversation,
  Deal,
  Me,
  MarketplaceJob,
  Message,
  Overview,
  Review,
  StoredFile,
  Task,
  Vehicle,
  Vendor,
  VendorSlot,
} from '../../shared/types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: {
      accept: 'application/json',
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!response.ok) {
    let message = response.statusText
    let code: string | undefined
    try {
      const body = (await response.json()) as { error?: string; message?: string }
      message = body.message ?? body.error ?? message
      code = body.error
    } catch {
      /* no body */
    }
    throw new ApiError(response.status, message, code)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// Queries

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), retry: false, staleTime: 60_000 })

export const useAuthStatus = () =>
  useQuery({
    queryKey: ['auth-status'],
    queryFn: () => api<AuthStatus>('/auth/status'),
    retry: false,
    staleTime: 30_000,
  })

export const useAdminUsers = (enabled: boolean) =>
  useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api<{ items: AdminUser[] }>('/admin/users'),
    enabled,
  })
export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: () => api<Overview>('/overview') })

export interface ContactsQuery {
  q?: string
  status?: string
  companyId?: string
  sort?: 'activity' | 'name'
  page?: number
}
export const useContacts = (query: ContactsQuery) =>
  useQuery({
    queryKey: ['contacts', query],
    queryFn: () => {
      const params = new URLSearchParams()
      if (query.q) params.set('q', query.q)
      if (query.status) params.set('status', query.status)
      if (query.companyId) params.set('companyId', query.companyId)
      if (query.sort) params.set('sort', query.sort)
      if (query.page) params.set('page', String(query.page))
      return api<{ items: Contact[]; total: number; page: number; pageSize: number }>(`/contacts?${params}`)
    },
    placeholderData: (previous) => previous,
  })

export const useContact = (id: string | undefined) =>
  useQuery({
    queryKey: ['contact', id],
    queryFn: () => api<{ contact: Contact; activities: Activity[]; deals: Deal[]; files: StoredFile[] }>(`/contacts/${id}`),
    enabled: Boolean(id),
  })

export const useCompanies = (q = '') =>
  useQuery({
    queryKey: ['companies', q],
    queryFn: () => api<{ items: Company[] }>(`/companies?q=${encodeURIComponent(q)}`),
    placeholderData: (previous) => previous,
  })

export const useCompany = (id: string | undefined) =>
  useQuery({
    queryKey: ['company', id],
    queryFn: () => api<{ company: Company; contacts: Contact[]; deals: Deal[]; activities: Activity[] }>(`/companies/${id}`),
    enabled: Boolean(id),
  })

export const useDeals = () => useQuery({ queryKey: ['deals'], queryFn: () => api<{ items: Deal[] }>('/deals') })
export const useDeal = (id: string | null) =>
  useQuery({
    queryKey: ['deal', id],
    queryFn: () => api<{ deal: Deal; activities: Activity[]; files: StoredFile[] }>(`/deals/${id}`),
    enabled: Boolean(id),
  })
export const useTasks = () => useQuery({ queryKey: ['tasks'], queryFn: () => api<{ items: Task[] }>('/tasks') })

// Dealership surfaces

export const useInbox = (q = '') =>
  useQuery({
    queryKey: ['inbox', q],
    queryFn: () => api<{ items: Conversation[]; unread: number }>(`/inbox${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: (previous) => previous,
  })

export const useConversation = (id: string | null) =>
  useQuery({
    queryKey: ['conversation', id],
    queryFn: () => api<{ conversation: Conversation; messages: Message[] }>(`/inbox/${id}`),
    enabled: Boolean(id),
  })

export const useVehicles = (query: { q?: string; status?: string } = {}) =>
  useQuery({
    queryKey: ['vehicles', query],
    queryFn: () => {
      const params = new URLSearchParams()
      if (query.q) params.set('q', query.q)
      if (query.status) params.set('status', query.status)
      return api<{ items: Vehicle[] }>(`/vehicles?${params}`)
    },
    placeholderData: (previous) => previous,
  })

export const useAppointments = () => useQuery({ queryKey: ['appointments'], queryFn: () => api<{ items: Appointment[] }>('/appointments') })

export const useAutomations = () => useQuery({ queryKey: ['automations'], queryFn: () => api<{ items: Automation[] }>('/automations') })

export const useBookingPage = (enabled = true) =>
  useQuery({
    queryKey: ['booking-page'],
    queryFn: () => api<{ booking: BookingPage | null }>('/booking'),
    enabled,
  })

// AI receptionist

export const useAiSetup = () => useQuery({ queryKey: ['ai-setup'], queryFn: () => api<AiSetup>('/ai/agent') })

export const useAiSessions = () =>
  useQuery({
    queryKey: ['ai-sessions'],
    queryFn: () => api<{ items: AiSession[]; status: boolean }>('/ai/sessions'),
    placeholderData: (previous) => previous,
  })

export const useAiSession = (id: string | null) =>
  useQuery({
    queryKey: ['ai-session', id],
    queryFn: () => api<{ session: AiSession; messages: AiMessage[]; agent: AiAgent | null }>(`/ai/sessions/${id}`),
    enabled: Boolean(id),
  })

export interface ReviewsResponse {
  items: Review[]
  summary: {
    average: number
    count: number
    distribution: { stars: number; count: number }[]
    requested: number
    needsReply: number
  }
}
export const useReviews = () => useQuery({ queryKey: ['reviews'], queryFn: () => api<ReviewsResponse>('/reviews') })

export const useAuctionPurchases = (financed?: boolean) =>
  useQuery({
    queryKey: ['auctions', financed ?? 'all'],
    queryFn: () => api<{ items: AuctionPurchase[] }>(`/auction-purchases${financed === undefined ? '' : `?financed=${financed ? 1 : 0}`}`),
    placeholderData: (previous) => previous,
  })

export interface JobsResponse {
  items: MarketplaceJob[]
  summary: { open: number; inProgress: number; completed: number; rating: number | null; spend: number }
}

export const useVendors = (query: { q?: string; category?: string; available?: boolean } = {}) =>
  useQuery({
    queryKey: ['vendors', query],
    queryFn: () => {
      const params = new URLSearchParams()
      if (query.q) params.set('q', query.q)
      if (query.category) params.set('category', query.category)
      if (query.available) params.set('available', '1')
      return api<{ items: Vendor[] }>(`/marketplace/vendors?${params}`)
    },
    placeholderData: (previous) => previous,
  })

export const useVendor = (id: string | null) =>
  useQuery({
    queryKey: ['vendor', id],
    queryFn: () => api<{ vendor: Vendor; slots: VendorSlot[]; jobs: MarketplaceJob[] }>(`/marketplace/vendors/${id}`),
    enabled: Boolean(id),
  })

export const useJobs = (status?: string) =>
  useQuery({
    queryKey: ['jobs', status ?? 'all'],
    queryFn: () => api<JobsResponse>(`/marketplace/jobs${status ? `?status=${status}` : ''}`),
    placeholderData: (previous) => previous,
  })

export const useSearch = (q: string) =>
  useQuery({
    queryKey: ['search', q],
    queryFn: () =>
      api<{
        contacts: { id: string; name: string; email: string | null; phone: string | null; hue: number }[]
        companies: { id: string; name: string; domain: string | null; hue: number }[]
        deals: { id: string; title: string; stage: string; value: number }[]
        vehicles: { id: string; label: string; stockNo: string }[]
        vendors: { id: string; name: string; business: string; category: string; hue: number }[]
      }>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length > 0,
    staleTime: 10_000,
  })

// Mutations. Each invalidates the lists it can affect; detail pages refetch
// through their own keys.

export function useInvalidate() {
  const client = useQueryClient()
  return (...keys: string[]) => Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [key] })))
}

export function useApiMutation<TInput, TResult>(
  run: (input: TInput) => Promise<TResult>,
  invalidates: string[],
  options?: { onSuccess?: (result: TResult, input: TInput) => void },
) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: run,
    onSuccess: async (result, input) => {
      await invalidate(...invalidates)
      options?.onSuccess?.(result, input)
    },
  })
}

export async function uploadFile(
  file: File,
  target: { contactId?: string; dealId?: string; companyId?: string },
): Promise<StoredFile> {
  const form = new FormData()
  form.set('file', file)
  if (target.contactId) form.set('contactId', target.contactId)
  if (target.dealId) form.set('dealId', target.dealId)
  if (target.companyId) form.set('companyId', target.companyId)
  const result = await api<{ file: StoredFile }>('/files', { method: 'POST', body: form })
  return result.file
}

export async function uploadAvatar(contactId: string, file: File): Promise<string> {
  const form = new FormData()
  form.set('file', file)
  const result = await api<{ avatarKey: string }>(`/files/avatar/${contactId}`, { method: 'PUT', body: form })
  return result.avatarKey
}
