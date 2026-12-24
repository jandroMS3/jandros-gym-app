import { Link } from 'react-router-dom'
import { api } from '../api'
import { formatDate, useAsync } from '../utils'

export default function Home() {
  const { data, error, loading } = useAsync(
    () => Promise.all([api.workouts(), api.sessions(1)]),
    [],
  )

  if (loading) return <p className="text-neutral-500">Cargando…</p>
  if (error || !data) return <p className="text-red-400">{error}</p>

  const [workouts, [lastSession]] = data

  return (
    <>
      <p className="eyebrow mb-2">Jandro's Gym</p>
      <h1 className="title mb-1 text-4xl">Entrenamiento</h1>
      <p className="mb-6 text-sm text-neutral-500">
        {lastSession
          ? `Último: ${lastSession.workout_name} · ${formatDate(lastSession.performed_at)}`
          : 'Aún no has registrado ninguna sesión'}
      </p>
      <ul className="flex flex-col gap-3">
        {workouts.map((workout) => (
          <li key={workout.id}>
            <Link
              to={`/workout/${workout.id}`}
              className="glass group flex items-center justify-between p-5 transition hover:border-emerald-400/40 hover:bg-white/[0.07] active:scale-[0.98]"
            >
              <div>
                <div className="text-xl font-semibold text-white">{workout.name}</div>
                <div className="text-sm text-neutral-500">{workout.exercises.length} ejercicios</div>
              </div>
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-emerald-300/60 transition group-hover:translate-x-1 group-hover:text-emerald-300" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
