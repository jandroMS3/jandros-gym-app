import { useState } from 'react'
import type { LastPerformance, SessionPayload, SessionSet, SetInput, Workout } from '../api'
import { formatDate, formatKg, todayISO } from '../utils'

interface Cell {
  weight: string
  reps: string
}

type Side = 'L' | 'R' | null

const cellKey = (exerciseId: number, setNumber: number, side: Side) =>
  `${exerciseId}:${setNumber}:${side ?? ''}`

const inputClass =
  'field w-full px-3 py-2.5 text-center text-lg'

interface Props {
  workout: Workout
  last: LastPerformance[]
  initialSets?: SessionSet[]
  initialDate?: string
  initialNotes?: string | null
  submitLabel: string
  onSubmit: (payload: SessionPayload) => Promise<void>
  onDelete?: () => Promise<void>
}

export default function WorkoutForm({
  workout,
  last,
  initialSets = [],
  initialDate,
  initialNotes,
  submitLabel,
  onSubmit,
  onDelete,
}: Props) {
  const [cells, setCells] = useState<Record<string, Cell>>(() =>
    Object.fromEntries(
      initialSets.map((s) => [
        cellKey(s.exercise_id, s.set_number, s.side),
        { weight: String(s.weight_kg), reps: String(s.reps) },
      ]),
    ),
  )
  const [setCounts, setSetCounts] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      workout.exercises.map((ex) => {
        const logged = Math.max(0, ...initialSets.filter((s) => s.exercise_id === ex.id).map((s) => s.set_number))
        return [ex.id, logged || ex.sets]
      }),
    ),
  )
  const [date, setDate] = useState(initialDate ?? todayISO())
  const [notes, setNotes] = useState(initialNotes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lastFor = (exerciseId: number) => last.find((l) => l.exercise_id === exerciseId)

  function setCell(key: string, field: keyof Cell, value: string) {
    setCells((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? { weight: '', reps: '' }), [field]: value },
    }))
  }

  function removeLastSet(exerciseId: number, total: number, perSide: boolean) {
    setSetCounts((prev) => ({ ...prev, [exerciseId]: total - 1 }))
    setCells((prev) => {
      const next = { ...prev }
      for (const side of perSide ? (['L', 'R'] as const) : [null]) delete next[cellKey(exerciseId, total, side)]
      return next
    })
  }

  function copyLast(exerciseId: number) {
    const previous = lastFor(exerciseId)
    if (!previous) return
    setCells((prev) => {
      const next = { ...prev }
      for (const s of previous.sets) {
        next[cellKey(exerciseId, s.set_number, s.side)] = {
          weight: String(s.weight_kg),
          reps: String(s.reps),
        }
      }
      return next
    })
  }

  async function submit() {
    const sets: SetInput[] = []
    for (const exercise of workout.exercises) {
      const total = setCounts[exercise.id] ?? exercise.sets
      const sides: Side[] = exercise.per_side ? ['L', 'R'] : [null]
      for (let n = 1; n <= total; n++) {
        for (const side of sides) {
          const cell = cells[cellKey(exercise.id, n, side)]
          const weightText = cell?.weight.trim().replace(',', '.') ?? ''
          const repsText = cell?.reps.trim() ?? ''
          if (!weightText && !repsText) continue
          const weight = Number(weightText)
          const reps = Number(repsText)
          if (!weightText || !repsText || !Number.isFinite(weight) || !Number.isInteger(reps) || weight < 0 || reps < 0) {
            setError(`Revisa peso y reps de "${exercise.name}", serie ${n}`)
            return
          }
          sets.push({ exercise_id: exercise.id, set_number: n, side, weight_kg: weight, reps })
        }
      }
    }
    if (sets.length === 0) {
      setError('Anota al menos una serie')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ workout_id: workout.id, performed_at: date, notes: notes.trim() || null, sets })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-3">
        <div className="min-w-0 grow">
          <h1 className="title text-3xl">{workout.name}</h1>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="field px-2.5 py-2 text-sm"
        />
      </div>

      <div className="flex flex-col gap-4">
        {workout.exercises.map((exercise) => {
          const previous = lastFor(exercise.id)
          const total = setCounts[exercise.id] ?? exercise.sets
          const sides: Side[] = exercise.per_side ? ['L', 'R'] : [null]
          return (
            <section key={exercise.id} className="glass p-4">
              <div className="mb-1 flex items-start justify-between gap-2">
                <h2 className="font-semibold text-white">{exercise.name}</h2>
                <span className="shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                  {exercise.sets}×{exercise.rep_min}-{exercise.rep_max}
                  {exercise.per_side && ' /lado'}
                </span>
              </div>
              {previous && (
                <div className="mb-3 flex items-center justify-between gap-2 text-xs text-neutral-500">
                  <span>
                    Última ({formatDate(previous.performed_at)}):{' '}
                    {previous.sets
                      .map((s) => `${s.side ? s.side + ' ' : ''}${formatKg(s.weight_kg)}×${s.reps}`)
                      .join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyLast(exercise.id)}
                    className="btn-ghost shrink-0 px-3 py-1.5"
                  >
                    Copiar
                  </button>
                </div>
              )}
              <div className="mt-2 flex flex-col gap-2">
                {Array.from({ length: total }, (_, i) => i + 1).flatMap((n) =>
                  sides.map((side) => {
                    const key = cellKey(exercise.id, n, side)
                    const hint = previous?.sets.find((s) => s.set_number === n && s.side === side)
                    return (
                      <div key={key} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-2">
                        <span className="text-sm text-neutral-500">
                          {n}
                          {side}
                        </span>
                        <input
                          inputMode="decimal"
                          aria-label={`Peso serie ${n}${side ?? ''}`}
                          placeholder={hint ? `${formatKg(hint.weight_kg)} kg` : 'kg'}
                          value={cells[key]?.weight ?? ''}
                          onChange={(e) => setCell(key, 'weight', e.target.value)}
                          className={inputClass}
                        />
                        <input
                          inputMode="numeric"
                          aria-label={`Repeticiones serie ${n}${side ?? ''}`}
                          placeholder={hint ? `${hint.reps} reps` : 'reps'}
                          value={cells[key]?.reps ?? ''}
                          onChange={(e) => setCell(key, 'reps', e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    )
                  }),
                )}
              </div>
              <div className="mt-1 -mb-2 flex">
                <button
                  type="button"
                  onClick={() => setSetCounts((prev) => ({ ...prev, [exercise.id]: total + 1 }))}
                  className="-ml-3 min-h-11 px-3 text-sm font-medium text-emerald-300/70 transition hover:text-emerald-300"
                >
                  + serie
                </button>
                <button
                  type="button"
                  disabled={total <= 1}
                  onClick={() => removeLastSet(exercise.id, total, exercise.per_side)}
                  className="min-h-11 px-3 text-sm font-medium text-red-400 transition hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:text-red-400"
                >
                  − serie
                </button>
              </div>
            </section>
          )
        })}
      </div>

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notas de la sesión (opcional)"
        rows={2}
        className="field mt-4 w-full px-4 py-3"
      />

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="btn-primary mt-4 w-full py-3.5"
      >
        {submitLabel}
      </button>
      {onDelete && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const hasData = Object.values(cells).some((c) => c.weight.trim() || c.reps.trim())
            const message =
              initialSets.length > 0
                ? '¿Eliminar este entrenamiento? Se borrará del historial.'
                : hasData
                  ? '¿Eliminar este entrenamiento? Se perderá lo que has anotado.'
                  : null
            if (message && !confirm(message)) return
            setBusy(true)
            onDelete().catch((e: Error) => {
              setError(e.message)
              setBusy(false)
            })
          }}
          className="mt-3 w-full rounded-2xl border border-red-500/30 bg-red-500/10 py-3.5 font-semibold text-red-400 transition hover:bg-red-500/20 active:scale-[0.98] disabled:opacity-40"
        >
          Eliminar entrenamiento
        </button>
      )}
    </>
  )
}
