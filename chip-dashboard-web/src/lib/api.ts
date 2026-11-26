import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type {
  Action,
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
    headers: { Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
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
  createAction: (state: string, input: ActionInput) =>
    request<Action>(`/api/v1/states/${enc(state)}/actions`, { method: "POST", body: JSON.stringify(input) }),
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

export const useCreateAction = (state: string) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ActionInput) => api.createAction(state, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["actions", state] }),
  })
}
