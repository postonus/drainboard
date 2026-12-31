import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import createClient from 'openapi-fetch'

import { fetchExact } from './exact-json'
import type { components, paths } from './schema.gen'

type Schemas = components['schemas']
export type State = Schemas['State']
export type ActionType = Schemas['ActionType']
export type Action = Schemas['Action']
export type ActionResult = Schemas['ActionResult']
export type Role = Schemas['Role']
export type Me = Schemas['Me']
export type Source = Schemas['Source']
export type Queue = Schemas['Queue']
export type Diagnosis = Schemas['Diagnosis']
export type Counts = Schemas['Counts']
export type Job = Schemas['Job']
export type JobPage = Schemas['JobPage']
export type Metrics = Schemas['Metrics']
export type ErrorGroup = Schemas['ErrorGroup']
export type ErrorDetail = Schemas['ErrorDetail']
export type ErrorStatus = Schemas['ErrorStatus']
export type Schedule = Schemas['Schedule']
export type User = Schemas['User']
export type Token = Schemas['Token']
export type AuditEntry = Schemas['AuditEntry']
type Problem = Schemas['Problem']

export const RANGES = ['1h', '6h', '24h', '7d', '30d'] as const
export type Range = (typeof RANGES)[number]

export const api = createClient<paths>({
  baseUrl: new URL('/api/v1', window.location.origin).href,
  fetch: fetchExact,
})

export class ApiError extends Error {
  readonly code: Problem['code']
  constructor(problem: Problem) {
    super(problem.message)
    this.code = problem.code
  }
}

type Reply<T> = { data?: T; error?: unknown; response: Response }

function toProblem(error: unknown, status: number): Problem {
  if (typeof error === 'object' && error !== null && 'code' in error && 'message' in error) {
    return error as Problem
  }
  return { code: 'internal', message: `Drainboard answered with status ${status}.` }
}

async function send<T>(call: Promise<Reply<T>>): Promise<Reply<T>> {
  const reply = await call.catch(() => {
    throw new ApiError({
      code: 'unreachable',
      message: 'Drainboard is not answering. Check that it is still running.',
    })
  })
  if (!reply.response.ok) throw new ApiError(toProblem(reply.error, reply.response.status))
  return reply
}

export async function unwrap<T>(call: Promise<Reply<T>>): Promise<T> {
  const { data } = await send(call)
  if (data === undefined)
    throw new ApiError({ code: 'internal', message: 'Drainboard sent an empty answer.' })
  return data
}

export async function done(call: Promise<Reply<unknown>>): Promise<void> {
  await send(call)
}

const LIVE = 3_000
const SLOW = 15_000

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => unwrap(api.GET('/me', { signal })),
  staleTime: Infinity,
})

export const sourcesQuery = queryOptions({
  queryKey: ['sources'],
  queryFn: ({ signal }) => unwrap(api.GET('/sources', { signal })),
  refetchInterval: LIVE,
})

export const queuesQuery = queryOptions({
  queryKey: ['queues'],
  queryFn: ({ signal }) => unwrap(api.GET('/queues', { signal })),
  refetchInterval: LIVE,
})

export const problemsQuery = queryOptions({
  queryKey: ['problems'],
  queryFn: ({ signal }) => unwrap(api.GET('/problems', { signal })),
  refetchInterval: LIVE,
})

export type JobsInput = { source: string; queue: string; state: State; search: string; offset: number }
export const PAGE_SIZE = 50

export const jobsQuery = ({ source, queue, state, search, offset }: JobsInput) =>
  queryOptions({
    queryKey: ['jobs', source, queue, state, search, offset],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/queues/{source}/{queue}/jobs', {
          params: {
            path: { source, queue },
            query: { state, search: search || undefined, offset, limit: PAGE_SIZE },
          },
          signal,
        }),
      ),
    refetchInterval: search ? SLOW : LIVE,
    placeholderData: (previous, query) => {
      const [, ...from] = query?.queryKey ?? []
      return from[0] === source && from[1] === queue && from[2] === state ? previous : undefined
    },
  })

export const jobQuery = (source: string, queue: string, id: string) =>
  queryOptions({
    queryKey: ['job', source, queue, id],
    queryFn: ({ signal }) =>
      unwrap(api.GET('/jobs/{source}/{queue}/{id}', { params: { path: { source, queue, id } }, signal })),
    refetchInterval: LIVE,
  })

export const findJobQuery = (id: string) =>
  queryOptions({
    queryKey: ['search', id],
    queryFn: ({ signal }) => unwrap(api.GET('/search', { params: { query: { id } }, signal })),
    enabled: id.length > 0,
  })

export const metricsQuery = (range: Range, source?: string, queue?: string) =>
  queryOptions({
    queryKey: ['metrics', source, queue, range],
    queryFn: ({ signal }) =>
      unwrap(api.GET('/metrics', { params: { query: { source, queue, range } }, signal })),
    refetchInterval: SLOW,
    placeholderData: keepPreviousData,
  })

export type ErrorsInput = { status: ErrorStatus; source?: string; queue?: string; search?: string }

export const errorsQuery = ({ status, source, queue, search }: ErrorsInput) =>
  queryOptions({
    queryKey: ['errors', status, source, queue, search],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/errors', {
          params: {
            query: {
              status,
              source: source || undefined,
              queue: queue || undefined,
              search: search || undefined,
            },
          },
          signal,
        }),
      ),
    refetchInterval: SLOW,
    placeholderData: keepPreviousData,
  })

export const errorQuery = (id: number) =>
  queryOptions({
    queryKey: ['error', id],
    queryFn: ({ signal }) => unwrap(api.GET('/errors/{id}', { params: { path: { id } }, signal })),
    refetchInterval: SLOW,
  })

export const schedulesQuery = queryOptions({
  queryKey: ['schedules'],
  queryFn: ({ signal }) => unwrap(api.GET('/schedules', { signal })),
  refetchInterval: SLOW,
})

export const usersQuery = queryOptions({
  queryKey: ['users'],
  queryFn: ({ signal }) => unwrap(api.GET('/users', { signal })),
})

export const tokensQuery = queryOptions({
  queryKey: ['tokens'],
  queryFn: ({ signal }) => unwrap(api.GET('/tokens', { signal })),
})

export const auditQuery = infiniteQueryOptions({
  queryKey: ['audit'],
  queryFn: ({ signal, pageParam }) =>
    unwrap(api.GET('/audit', { params: { query: { before: pageParam ?? undefined } }, signal })),
  initialPageParam: null as number | null,
  getNextPageParam: (last) => last.at(-1)?.id,
})
