import type { ArchivedHouse, CreateHouseInput, House, HouseSummary, LoginInput, NotificationList, RegisterInput, UpdateHouseInput, User } from '@sitecord/shared'
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from './api.ts'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
})

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<User | null>('/auth/me'), staleTime: Infinity })
export const useDemoPeople = () => useQuery({ queryKey: ['demo'], queryFn: () => api<{ key: string; name: string; blurb: string }[]>('/auth/demo'), staleTime: Infinity })
export const useHouses = () => useQuery({ queryKey: ['houses'], queryFn: () => api<HouseSummary[]>('/houses') })
export const useHouse = (id: string) => useQuery({ queryKey: ['house', id], queryFn: () => api<House>(`/houses/${id}`) })
export const useNotifications = () => useQuery({ queryKey: ['notifications'], queryFn: () => api<NotificationList>('/notifications') })

type SignIn = { kind: 'login'; input: LoginInput } | { kind: 'register'; input: RegisterInput } | { kind: 'demo'; key: string }

export function useSignIn() {
  const client = useQueryClient()
  return useMutation<User, ApiError, SignIn>({
    mutationFn: (s) => (s.kind === 'demo' ? api(`/auth/demo/${s.key}`, { method: 'POST' }) : api(`/auth/${s.kind}`, { body: s.input })),
    onSuccess: (user) => client.setQueryData(['me'], user),
  })
}

export function useSignOut() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      client.setQueryData(['me'], null)
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'demo' })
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
