import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useAsync } from '../utils'
import WorkoutForm from './WorkoutForm'

export default function WorkoutPage() {
  const workoutId = Number(useParams().id)
  const navigate = useNavigate()
  const { data, error, loading } = useAsync(
    () => Promise.all([api.workouts(), api.lastPerformance(workoutId)]),
    [workoutId],
  )

  if (loading) return <p className="text-neutral-500">Cargando…</p>
  if (error || !data) return <p className="text-red-400">{error}</p>

  const workout = data[0].find((w) => w.id === workoutId)
  if (!workout) return <p className="text-red-400">Entrenamiento no encontrado</p>

  return (
    <WorkoutForm
      workout={workout}
      last={data[1]}
      submitLabel="Guardar entrenamiento"
      onSubmit={async (payload) => {
        await api.createSession(payload)
        navigate('/history')
      }}
      onDelete={async () => navigate('/')}
    />
  )
}
