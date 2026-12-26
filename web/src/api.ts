export interface Exercise {
  id: number
  workout_id: number
  position: number
  name: string
  slug: string
  sets: number
  rep_min: number
  rep_max: number
  per_side: boolean
}

export interface Workout {
  id: number
  day_number: number
  name: string
  exercises: Exercise[]
}

export interface SetEntry {
  set_number: number
  side: 'L' | 'R' | null
  weight_kg: number
  reps: number
}

export interface LastPerformance {
  exercise_id: number
  performed_at: string
  best_weight: number
  sets: SetEntry[]
}

export interface SetInput extends SetEntry {
  exercise_id: number
}

export interface SessionSummary {
  id: number
  workout_id: number
  workout_name: string
  day_number: number
  performed_at: string
  notes: string | null
  total_sets: number
  volume: number
}

export interface SessionSet extends SetEntry {
  exercise_id: number
  exercise_name: string
  slug: string
}

export interface SessionDetail extends SessionSummary {
  sets: SessionSet[]
}

export interface SessionPayload {
  workout_id: number
  performed_at: string
  notes: string | null
  sets: SetInput[]
}

export interface ExerciseOption {
  slug: string
  name: string
}

export interface ProgressPoint {
  session_id: number
  performed_at: string
  max_weight: number
  est_1rm: number
  volume: number
  total_reps: number
}

export interface ExportData {
  workouts: Pick<Workout, 'id' | 'day_number' | 'name'>[]
  exercises: Exercise[]
  sessions: (Pick<SessionSummary, 'id' | 'workout_id' | 'workout_name' | 'day_number' | 'performed_at' | 'notes'> & {
    sets: SessionSet[]
  })[]
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    credentials: 'same-origin',
  })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') onUnauthorized()
    throw new ApiError(response.status, data.error ?? 'Error de red')
  }
  return data as T
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  me: () => request<{ authenticated: boolean }>('/me'),
  login: (pin: string) => request<{ ok: true }>('/login', { method: 'POST', body: json({ pin }) }),
  logout: () => request<{ ok: true }>('/logout', { method: 'POST' }),
  workouts: () => request<Workout[]>('/workouts'),
  lastPerformance: (workoutId: number) => request<LastPerformance[]>(`/workouts/${workoutId}/last`),
  sessions: (limit = 100) => request<SessionSummary[]>(`/sessions?limit=${limit}`),
  session: (id: number) => request<SessionDetail>(`/sessions/${id}`),
  createSession: (payload: SessionPayload) =>
    request<{ id: number }>('/sessions', { method: 'POST', body: json(payload) }),
  updateSession: (id: number, payload: SessionPayload) =>
    request<{ id: number }>(`/sessions/${id}`, { method: 'PUT', body: json(payload) }),
  deleteSession: (id: number) => request<void>(`/sessions/${id}`, { method: 'DELETE' }),
  exercises: () => request<ExerciseOption[]>('/exercises'),
  progress: (slug: string) => request<ProgressPoint[]>(`/exercises/${slug}/progress`),
  exportData: () => request<ExportData>('/export'),
}
