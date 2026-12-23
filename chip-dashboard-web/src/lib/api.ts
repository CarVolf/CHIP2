import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type {
  Action,
  ActionStatus,
  AuthOptions,
  Registration,
  User,
  UserStatus,
  Boundaries,
  ActionInput,
  ActionOptions,
  CascadeBreakdown,
  Geo,
  IndicatorData,
  Meta,
  MetricKey,
  Notifications,
  Overview,
  Program,
  TrendData,
  TrendGeo,
  TrendRange,
} from "./types"

// Same-origin in development (Vite proxies /api to the Go API). Set
// VITE_API_BASE when the API is served from another origin.
const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? ""

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit & { signal?: AbortSignal }): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      // Required by the API on state-changing requests (CSRF protection).
      "X-CHIP-Request": "1",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  })
  const text = await res.text()
  let body: unknown = undefined
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    // fall through with undefined body
  }
  if (!res.ok) {
    const b = body as { error?: { code?: string; message?: string }; fields?: Record<string, string> } | undefined
    throw new ApiError(res.status, b?.error?.code ?? "http_error", b?.error?.message ?? `Request failed (${res.status})`, b?.fields)
  }
  return body as T
}

const enc = encodeURIComponent
const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ""
}

export const api = {
  meta: (signal?: AbortSignal) => request<Meta>("/api/v1/meta", { signal }),
  notifications: (signal?: AbortSignal) => request<Notifications>("/api/v1/notifications", { signal }),
  actionOptions: (signal?: AbortSignal) => request<ActionOptions>("/api/v1/action-options", { signal }),
  overview: (state: string, metric: MetricKey, signal?: AbortSignal) =>
    request<Overview>(`/api/v1/states/${enc(state)}/overview${qs({ metric })}`, { signal }),
  geo: (state: string, signal?: AbortSignal) => request<Geo>(`/api/v1/states/${enc(state)}/geo`, { signal }),
  boundaries: (state: string, signal?: AbortSignal) => request<Boundaries>(`/api/v1/states/${enc(state)}/boundaries`, { signal }),
  program: (state: string, program: string, signal?: AbortSignal) =>
    request<Program>(`/api/v1/states/${enc(state)}/programs/${enc(program)}`, { signal }),
  indicator: (state: string, program: string, index: number, signal?: AbortSignal) =>
    request<IndicatorData>(`/api/v1/states/${enc(state)}/programs/${enc(program)}/indicators/${index}`, { signal }),
  cascade: (state: string, program: string, index: number, stage: number, period: number, signal?: AbortSignal) =>
    request<CascadeBreakdown>(`/api/v1/states/${enc(state)}/programs/${enc(program)}/cascades/${index}${qs({ stage, period })}`, { signal }),
  trend: (state: string, program: string, range: TrendRange, geo: TrendGeo, custom?: { from: string; to: string }, signal?: AbortSignal) =>
    request<TrendData>(
      `/api/v1/states/${enc(state)}/programs/${enc(program)}/trend${qs({ range, ...geo, ...(range === "custom" ? custom : {}) })}`,
      { signal },
    ),
  actions: (state: string, signal?: AbortSignal) => request<{ actions: Action[] }>(`/api/v1/states/${enc(state)}/actions`, { signal }),
  createAction: (state: string, input: ActionInput) =>
    request<Action>(`/api/v1/states/${enc(state)}/actions`, { method: "POST", body: JSON.stringify(input) }),

  setActionStatus: (state: string, id: string, status: ActionStatus) =>
    request<Action>(`/api/v1/states/${enc(state)}/actions/${enc(id)}/status`, { method: "POST", body: JSON.stringify({ status }) }),

  // Auth
  me: async (signal?: AbortSignal): Promise<User | null> => {
    try {
      return (await request<{ user: User }>("/api/v1/auth/me", { signal })).user
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null
      throw e
    }
  },
  authOptions: (signal?: AbortSignal) => request<AuthOptions>("/api/v1/auth/options", { signal }),
  login: (email: string, password: string) =>
    request<{ user: User }>("/api/v1/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (r: Registration) => request<{ status: string; message: string }>("/api/v1/auth/register", { method: "POST", body: JSON.stringify(r) }),
  logout: () => request<void>("/api/v1/auth/logout", { method: "POST" }),
  adminUsers: (status: UserStatus | "", signal?: AbortSignal) =>
    request<{ users: User[] }>(`/api/v1/admin/users${qs({ status })}`, { signal }),
  reviewUser: (id: number, status: UserStatus, role?: string) =>
    request<{ user: User }>(`/api/v1/admin/users/${id}/review`, { method: "POST", body: JSON.stringify({ status, role: role ?? "" }) }),
}

// ---------------------------------------------------------------------------
// Query hooks
// ---------------------------------------------------------------------------

const STATIC = { staleTime: 5 * 60_000 }

export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: ({ signal }) => api.meta(signal), ...STATIC })
export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: ({ signal }) => api.notifications(signal), ...STATIC })
export const useActionOptions = () =>
  useQuery({ queryKey: ["action-options"], queryFn: ({ signal }) => api.actionOptions(signal), ...STATIC })

export const useOverview = (state: string, metric: MetricKey) =>
  useQuery({
    queryKey: ["overview", state, metric],
    queryFn: ({ signal }) => api.overview(state, metric, signal),
    placeholderData: keepPreviousData,
  })

export const useGeo = (state: string) =>
  useQuery({ queryKey: ["geo", state], queryFn: ({ signal }) => api.geo(state, signal), ...STATIC })

export const useBoundaries = (state: string) =>
  useQuery({ queryKey: ["boundaries", state], queryFn: ({ signal }) => api.boundaries(state, signal), staleTime: Infinity, gcTime: 30 * 60_000 })

export const useProgram = (state: string, program: string) =>
  useQuery({ queryKey: ["program", state, program], queryFn: ({ signal }) => api.program(state, program, signal), ...STATIC })

export const useIndicator = (state: string, program: string, index: number) =>
  useQuery({
    queryKey: ["indicator", state, program, index],
    queryFn: ({ signal }) => api.indicator(state, program, index, signal),
    placeholderData: keepPreviousData,
  })

export const useCascade = (state: string, program: string, index: number, stage: number, period: number) =>
  useQuery({
    queryKey: ["cascade", state, program, index, stage, period],
    queryFn: ({ signal }) => api.cascade(state, program, index, stage, period, signal),
    placeholderData: keepPreviousData,
  })

export const useTrend = (state: string, program: string, range: TrendRange, geo: TrendGeo, custom?: { from: string; to: string }) =>
  useQuery({
    queryKey: ["trend", state, program, range, geo, range === "custom" ? custom : null],
    queryFn: ({ signal }) => api.trend(state, program, range, geo, custom, signal),
    placeholderData: keepPreviousData,
  })

/** The API returns at most this many actions, open ones first (store.MaxListed). */
export const MAX_ACTIONS = 500

export const useActions = (state: string, opts?: { refetchOnMount?: "always" }) =>
  useQuery({ queryKey: ["actions", state], queryFn: async ({ signal }) => (await api.actions(state, signal)).actions, ...opts })

/** Open actions for badges and tiles ("500+" at the API's limit); undefined until loaded. */
export const useOpenActionCount = (state: string): string | undefined => {
  const { data } = useActions(state)
  if (!data) return undefined
  const open = data.filter((a) => a.status === "open").length
  return open >= MAX_ACTIONS ? `${open}+` : String(open)
}

export const useSetActionStatus = (state: string) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ActionStatus }) => api.setActionStatus(state, id, status),
    onSettled: () => qc.invalidateQueries({ queryKey: ["actions", state] }),
  })
}

export const useCreateAction = (state: string) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ActionInput) => api.createAction(state, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["actions", state] }),
  })
}

// ---------------------------------------------------------------------------
// Auth hooks
// ---------------------------------------------------------------------------

/** The signed-in user, or null when signed out. */
export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: ({ signal }) => api.me(signal), staleTime: 5 * 60_000, retry: 1 })

export const useAuthOptions = () =>
  useQuery({ queryKey: ["auth-options"], queryFn: ({ signal }) => api.authOptions(signal), staleTime: Infinity })

export const useLogin = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.login(email, password),
    onSuccess: ({ user }) => {
      // Start from a clean cache so nothing from a previous session leaks.
      qc.clear()
      qc.setQueryData(["me"], user)
    },
  })
}

export const useRegister = () => useMutation({ mutationFn: (r: Registration) => api.register(r) })

export const useLogout = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => {
      qc.clear()
      qc.setQueryData(["me"], null)
    },
  })
}

// New registrations arrive from other people, so this list must not sit on
// a stale cache: refetch on open, on tab focus and every 30 seconds.
export const useAdminUsers = (status: UserStatus | "", enabled = true) =>
  useQuery({
    enabled,
    queryKey: ["admin-users", status],
    queryFn: ({ signal }) => api.adminUsers(status, signal),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  })

export const useReviewUser = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status, role }: { id: number; status: UserStatus; role?: string }) => api.reviewUser(id, status, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }),
  })
}
