import { useQuery, useSuspenseQuery } from '@tanstack/react-query'

import { meQuery, sourcesQuery, type ActionType, type Role } from './api'

const RANK: Record<Role, number> = { viewer: 0, operator: 1, admin: 2 }

export function useMe() {
  return useSuspenseQuery(meQuery).data
}

export function useHasRole(role: Role) {
  const { user } = useMe()
  return user !== null && RANK[user.role] >= RANK[role]
}

export function useSource(name: string) {
  return useQuery(sourcesQuery).data?.find((source) => source.name === name)
}

export function useCan(sourceName: string) {
  const me = useMe()
  const operator = useHasRole('operator')
  const source = useSource(sourceName)
  return (action: ActionType) => me.actions && operator && (source?.actions.includes(action) ?? false)
}
