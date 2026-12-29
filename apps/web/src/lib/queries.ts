import { can } from '@sitecord/shared'
import type { ArchivedHouse, CodeSent, CreateHouseInput, HomeFeed, House, HouseSummary, Inspector, InspectorProfile, InviteInfo, Join, LoginInput, Money, NotificationList, RegisterInput, RequestDetail, RequestSummary, SignInOptions, UpdateHouseInput, User, Work } from '@sitecord/shared'
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from './api.ts'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Pages stay readable without a signal, so a failed refresh keeps what was there.
      gcTime: 7 * 86_400_000,
      networkMode: 'always',
      refetchOnReconnect: true,
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status < 500),
    },
    mutations: { networkMode: 'always' },
  },
})

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<User | null>('/auth/me'), staleTime: Infinity })
export const useDemoPeople = () => useQuery({ queryKey: ['demo'], queryFn: () => api<{ key: string; name: string; blurb: string }[]>('/auth/demo'), staleTime: Infinity })
export const useSignInOptions = () => useQuery({ queryKey: ['sign-in-options'], queryFn: () => api<SignInOptions>('/auth/options'), staleTime: Infinity })
export const useHouses = () => useQuery({ queryKey: ['houses'], queryFn: () => api<HouseSummary[]>('/houses') })
export const useHouse = (id: string) => useQuery({ queryKey: ['house', id], queryFn: () => api<House>(`/houses/${id}`) })
export const useNotifications = () => useQuery({ queryKey: ['notifications'], queryFn: () => api<NotificationList>('/notifications') })

type SignIn = { kind: 'login'; input: LoginInput } | { kind: 'register'; input: RegisterInput } | { kind: 'demo'; key: string } | { kind: 'code'; input: { token: string; code: string } } | { kind: 'reset'; input: { token: string; password: string } }

export function useSignIn() {
  const client = useQueryClient()
  return useMutation<User | CodeSent, ApiError, SignIn>({
    mutationFn: (s) => (s.kind === 'demo' ? api(`/auth/demo/${s.key}`, { method: 'POST' }) : api(`/auth/${s.kind}`, { body: s.input })),
    onSuccess: (user) => {
      if ('token' in user) return // Not signed in yet: a code is on its way.
      left = false
      client.setQueryData(['me'], user)
    },
  })
}

/** Asks for a password link by email. */
export const useForgot = () => useMutation<unknown, ApiError, string>({ mutationFn: (email) => api('/auth/forgot', { body: { email } }) })

let left = false
/** True after choosing to sign out, as opposed to a session that ran out. */
export const choseToLeave = () => left

export function useSignOut() {
  const client = useQueryClient()
  return useMutation<unknown, ApiError, void>({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      left = true
      client.setQueryData(['me'], null)
      client.removeQueries({ predicate: (q) => !['me', 'demo', 'sign-in-options'].includes(q.queryKey[0] as string) })
    },
  })
}

export function useMarkRead() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id?: string) => api('/notifications/read', { body: { id } }),
    onSettled: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export const useArchivedHouses = () => useQuery({ queryKey: ['houses', 'archived'], queryFn: () => api<ArchivedHouse[]>('/houses/archived') })

export function useCreateHouse() {
  const client = useQueryClient()
  return useMutation<{ id: string }, ApiError, CreateHouseInput>({
    mutationFn: (input) => api('/houses', { body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['houses'] }),
  })
}

export function useUpdateHouse(id: string) {
  const client = useQueryClient()
  return useMutation<House, ApiError, UpdateHouseInput>({
    mutationFn: (change) => api(`/houses/${id}`, { method: 'PATCH', body: change }),
    onSuccess: (house) => {
      client.setQueryData(['house', id], house)
      client.invalidateQueries({ queryKey: ['houses'] })
    },
  })
}

export function useArchiveHouse() {
  const client = useQueryClient()
  return useMutation<null, ApiError, { id: string; restore?: boolean }>({
    mutationFn: ({ id, restore }) => api(`/houses/${id}/${restore ? 'restore' : 'archive'}`, { method: 'POST' }),
    onSuccess: (_, { id, restore }) => {
      if (!restore) client.removeQueries({ queryKey: ['house', id] })
      return client.invalidateQueries({ queryKey: ['houses'] })
    },
  })
}

// Everything under a house shares its key, so one live message refreshes whatever is on screen.
const useOfHouse = <T,>(id: string, path: string, enabled = true) => useQuery({ queryKey: ['house', id, path], queryFn: () => api<T>(`/houses/${id}/${path}`), enabled })
export const useHome = (id: string) => useOfHouse<HomeFeed>(id, 'home')
export const useWork = (id: string) => useOfHouse<Work>(id, 'work')
export const useMoney = (id: string) => useOfHouse<Money>(id, 'money')
export const useRequests = (id: string) => useOfHouse<RequestSummary[]>(id, 'requests')
export const useRequest = (id: string, requestId: string) => useOfHouse<RequestDetail>(id, `requests/${requestId}`)
export const useHouseJoins = (id: string, enabled: boolean) => useOfHouse<Join[]>(id, 'joins', enabled)

export const useMyJoins = () => useQuery({ queryKey: ['joins'], queryFn: () => api<Join[]>('/joins') })
export const useInvite = (token: string) => useQuery({ queryKey: ['invite', token], queryFn: () => api<InviteInfo>(`/invites/${encodeURIComponent(token)}`) })
export const useInspectors = (city: string) => useQuery({ queryKey: ['inspectors', city], queryFn: () => api<Inspector[]>(`/inspectors?city=${encodeURIComponent(city)}`) })
export const useMyInspectorProfile = () => useQuery({ queryKey: ['my-inspector'], queryFn: () => api<InspectorProfile | null>('/me/inspector') })

/** Fetches the other places of a house in the background, so they open without a signal later. */
export function saveForLater(client: QueryClient, h: HouseSummary) {
  for (const path of ['home', 'work', 'requests', ...(can(h.role, 'viewMoney') ? ['money'] : [])])
    client.prefetchQuery({ queryKey: ['house', h.id, path], queryFn: () => api(`/houses/${h.id}/${path}`), staleTime: 60_000 })
}

/** Any change, followed by a refresh of what it could have touched. */
export function useSend<T = unknown>() {
  const client = useQueryClient()
  return useMutation<T, ApiError, { path: string; method?: string; body?: unknown }>({
    mutationFn: ({ path, method = 'POST', body }) => api<T>(path, { method, body }),
    onSuccess: () => {
      for (const key of ['house', 'houses', 'joins', 'my-inspector', 'inspectors']) client.invalidateQueries({ queryKey: [key] })
    },
  })
}
