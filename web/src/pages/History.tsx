import { Link } from 'react-router-dom'
import { api } from '../api'
import { formatDate, formatKg, percentChange, useAsync } from '../utils'

export function DeltaBadge({ value }: { value: number | null }) {
  if (value === null) return null
  const color = value > 0 ? 'text-emerald-300' : value < 0 ? 'text-red-400' : 'text-neutral-500'
  return (
    <span className={`text-xs font-medium ${color}`}>
      {value > 0 ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  )
}

export default function History() {
  const { data: sessions, error, loading } = useAsync(() => api.sessions(), [])

  if (loading) return <p className="text-neutral-500">Cargando…</p>
  if (error || !sessions) return <p className="text-red-400">{error}</p>

  return (
    <>
      <p className="eyebrow mb-2">Jandro's Gym</p>
      <h1 className="title mb-6 text-4xl">Historial</h1>
      {sessions.length === 0 && <p className="text-neutral-500">Todavía no hay sesiones.</p>}
      <ul className="flex flex-col gap-3">
        {sessions.map((session, index) => {
          // sessions are newest first: the previous one for this day is the next match
          const previous = sessions.slice(index + 1).find((s) => s.workout_id === session.workout_id)
          return (
            <li key={session.id}>
              <Link
                to={`/history/${session.id}`}
                className="glass block p-5 transition hover:border-emerald-400/40 hover:bg-white/[0.07] active:scale-[0.98]"
              >
                <div className="text-xl font-semibold text-white">{session.workout_name}</div>
                <div className="mb-1 text-xs text-neutral-500">{formatDate(session.performed_at, true)}</div>
                <div className="flex items-center gap-2 text-sm text-neutral-400">
                  <span>
                    {session.total_sets} series · {formatKg(Math.round(session.volume))} kg de volumen
                  </span>
                  {previous && <DeltaBadge value={percentChange(session.volume, previous.volume)} />}
                </div>
                {session.notes && <p className="mt-1 text-sm text-neutral-500">{session.notes}</p>}
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
