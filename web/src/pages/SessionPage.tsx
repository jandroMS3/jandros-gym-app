import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAsync } from '../utils'
import WorkoutForm from './WorkoutForm'

export default function SessionPage() {
  const sessionId = Number(useParams().id)
  const navigate = useNavigate()
  const { data, error, loading } = useAsync(
    () => Promise.all([api.session(sessionId), api.workouts()]),
    [sessionId],
  )

  if (loading) return <p className="text-neutral-500">Cargando…</p>
  if (error || !data) return <p className="text-red-400">{error}</p>

  const [session, workouts] = data
  const workout = workouts.find((w) => w.id === session.workout_id)
  if (!workout) return <p className="text-red-400">Entrenamiento no encontrado</p>

  return (
    <WorkoutForm
      workout={workout}
      last={[]}
      initialSets={session.sets}
      initialDate={session.performed_at}
      initialNotes={session.notes}
      submitLabel="Guardar cambios"
      onSubmit={async (payload) => {
        await api.updateSession(sessionId, payload)
        navigate('/history')
      }}
      onDelete={async () => {
        await api.deleteSession(sessionId)
        navigate('/history')
      }}
    />
  )
}
