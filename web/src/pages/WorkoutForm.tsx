import { useEffect, useRef, useState } from 'react'
import type { LastPerformance, SessionPayload, SessionSet, SetInput, Workout } from '../api'
import { formatDate, formatKg, todayISO } from '../utils'

interface Cell {
  weight: string
  reps: string
}

interface WorkoutDraft {
  cells: Record<string, Cell>
  setCounts: Record<number, number>
  date: string
  notes: string
  completedSets: string[]
}

type Side = 'L' | 'R' | null

const DRAFT_VERSION = 1
const INITIAL_REST_SECONDS = 90
const REST_DURATION_KEY = 'jandros-gym:rest-duration:v1'

const cellKey = (exerciseId: number, setNumber: number, side: Side) =>
  `${exerciseId}:${setNumber}:${side ?? ''}`

const setKey = (exerciseId: number, setNumber: number) => `${exerciseId}:${setNumber}`

const inputClass = 'field w-full px-3 py-2.5 text-center text-lg'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isWorkoutDraft(value: unknown): value is WorkoutDraft {
  if (!isRecord(value) || value.version !== DRAFT_VERSION) return false
  if (!isRecord(value.cells) || !isRecord(value.setCounts)) return false
  if (typeof value.date !== 'string' || typeof value.notes !== 'string') return false
  if (!Array.isArray(value.completedSets) || !value.completedSets.every((key) => typeof key === 'string')) {
    return false
  }
  return (
    Object.values(value.cells).every(
      (cell) => isRecord(cell) && typeof cell.weight === 'string' && typeof cell.reps === 'string',
    ) &&
    Object.values(value.setCounts).every(
      (count) => typeof count === 'number' && Number.isInteger(count) && count >= 1 && count <= 100,
    )
  )
}

function readWorkoutDraft(key: string): { draft: WorkoutDraft | null; error: string | null; failed: boolean } {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { draft: null, error: null, failed: false }
    const draft: unknown = JSON.parse(raw)
    if (!isWorkoutDraft(draft)) throw new Error('El borrador tiene un formato no válido')
    return { draft, error: null, failed: false }
  } catch (e) {
    return { draft: null, error: `No se pudo recuperar el borrador: ${(e as Error).message}`, failed: true }
  }
}

function readRestDuration(): { seconds: number; error: string | null } {
  try {
    const stored = localStorage.getItem(REST_DURATION_KEY)
    if (stored === null) return { seconds: INITIAL_REST_SECONDS, error: null }
    const seconds = Number(stored)
    if (!Number.isInteger(seconds) || seconds < 15 || seconds > 600) {
      throw new Error('La duración guardada debe estar entre 15 y 600 segundos')
    }
    return { seconds, error: null }
  } catch (e) {
    return { seconds: INITIAL_REST_SECONDS, error: `No se pudo leer la preferencia del descanso: ${(e as Error).message}` }
  }
}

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
  const isEditing = initialDate !== undefined
  const draftKey = `jandros-gym:workout-draft:v${DRAFT_VERSION}:${workout.id}`
  const [initialDraft] = useState(() =>
    isEditing ? { draft: null, error: null, failed: false } : readWorkoutDraft(draftKey),
  )
  const [initialRestDuration] = useState(readRestDuration)
  const [cells, setCells] = useState<Record<string, Cell>>(() =>
    initialDraft.draft?.cells ??
    Object.fromEntries(
      initialSets.map((s) => [
        cellKey(s.exercise_id, s.set_number, s.side),
        { weight: String(s.weight_kg), reps: String(s.reps) },
      ]),
    ),
  )
  const [setCounts, setSetCounts] = useState<Record<number, number>>(() =>
    initialDraft.draft?.setCounts ??
    Object.fromEntries(
      workout.exercises.map((ex) => {
        const logged = Math.max(
          0,
          ...initialSets.filter((s) => s.exercise_id === ex.id).map((s) => s.set_number),
        )
        return [ex.id, logged || ex.sets]
      }),
    )
  )
  const [date, setDate] = useState(initialDraft.draft?.date ?? initialDate ?? todayISO())
  const [notes, setNotes] = useState(initialDraft.draft?.notes ?? initialNotes ?? '')
  const [completedSets, setCompletedSets] = useState<string[]>(initialDraft.draft?.completedSets ?? [])
  const [restSeconds, setRestSeconds] = useState(initialRestDuration.seconds)
  const [restRemaining, setRestRemaining] = useState(0)
  const restRemainingRef = useRef(0)
  const [draftLoadFailed, setDraftLoadFailed] = useState(initialDraft.failed)
  const [draftRestored, setDraftRestored] = useState(initialDraft.draft !== null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(initialDraft.error ?? initialRestDuration.error)

  useEffect(() => {
    try {
      localStorage.setItem(REST_DURATION_KEY, String(restSeconds))
    } catch (e) {
      setError(`No se pudo guardar la duración del descanso: ${(e as Error).message}`)
    }
  }, [restSeconds])

  useEffect(() => {
    if (isEditing || draftLoadFailed) return
    const hasContent =
      notes.trim() !== '' ||
      completedSets.length > 0 ||
      Object.values(cells).some((cell) => cell.weight.trim() || cell.reps.trim())
    try {
      if (!hasContent) {
        localStorage.removeItem(draftKey)
        return
      }
      const draft: WorkoutDraft & { version: number } = {
        version: DRAFT_VERSION,
        cells,
        setCounts,
        date,
        notes,
        completedSets,
      }
      localStorage.setItem(draftKey, JSON.stringify(draft))
    } catch (e) {
      setError(`No se pudo guardar el borrador: ${(e as Error).message}`)
    }
  }, [cells, completedSets, date, draftKey, draftLoadFailed, isEditing, notes, setCounts])

  useEffect(() => {
    const interval = window.setInterval(() => {
      const remaining = restRemainingRef.current
      if (remaining <= 0) return
      const next = Math.max(0, remaining - 1)
      restRemainingRef.current = next
      setRestRemaining(next)
    }, 1000)
    return () => window.clearInterval(interval)
  }, [])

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
      for (const side of perSide ? (['L', 'R'] as const) : [null]) {
        delete next[cellKey(exerciseId, total, side)]
      }
      return next
    })
    setCompletedSets((prev) => prev.filter((key) => key !== setKey(exerciseId, total)))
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

  function isSetFilled(exerciseId: number, setNumber: number, sides: Side[]) {
    return sides.every((side) => {
      const cell = cells[cellKey(exerciseId, setNumber, side)]
      const weightText = cell?.weight.trim().replace(',', '.') ?? ''
      const repsText = cell?.reps.trim() ?? ''
      const weight = Number(weightText)
      const reps = Number(repsText)
      return (
        weightText !== '' &&
        repsText !== '' &&
        Number.isFinite(weight) &&
        Number.isInteger(reps) &&
        weight >= 0 &&
        weight <= 1000 &&
        reps >= 0 &&
        reps <= 1000
      )
    })
  }

  function markSetComplete(exerciseId: number, setNumber: number, sides: Side[]) {
    if (!isSetFilled(exerciseId, setNumber, sides)) return
    const key = setKey(exerciseId, setNumber)
    setCompletedSets((prev) => (prev.includes(key) ? prev : [...prev, key]))
    restRemainingRef.current = restSeconds
    setRestRemaining(restSeconds)
  }

  function discardDraft() {
    if (!confirm('¿Descartar el borrador de este entrenamiento?')) return
    try {
      localStorage.removeItem(draftKey)
      setCells({})
      setSetCounts(Object.fromEntries(workout.exercises.map((exercise) => [exercise.id, exercise.sets])))
      setDate(todayISO())
      setNotes('')
      setCompletedSets([])
      restRemainingRef.current = 0
      setRestRemaining(0)
      setDraftRestored(false)
      setDraftLoadFailed(false)
      setError(null)
    } catch (e) {
      setError(`No se pudo descartar el borrador: ${(e as Error).message}`)
    }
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
          if (
            !weightText ||
            !repsText ||
            !Number.isFinite(weight) ||
            !Number.isInteger(reps) ||
            weight < 0 ||
            weight > 1000 ||
            reps < 0 ||
            reps > 1000
          ) {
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
      if (!isEditing) localStorage.removeItem(draftKey)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const restLabel = `${String(Math.floor(restRemaining / 60)).padStart(2, '0')}:${String(
    restRemaining % 60,
  ).padStart(2, '0')}`
  const hasDraftContent =
    notes.trim() !== '' ||
    completedSets.length > 0 ||
    Object.values(cells).some((cell) => cell.weight.trim() || cell.reps.trim())

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-3">
        <div className="min-w-0 grow">
          <h1 className="title text-3xl">{workout.name}</h1>
          {!isEditing && !draftLoadFailed && (
            <p className="mt-1 text-xs text-neutral-500">Borrador guardado automáticamente en este dispositivo</p>
          )}
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="field px-2.5 py-2 text-sm"
        />
      </div>

      <section className="glass mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-semibold text-white">Descanso</p>
          <label className="mt-1 flex items-center gap-2 text-xs text-neutral-400">
            Duración
            <input
              type="number"
              min={15}
              max={600}
              step={15}
              value={restSeconds}
              aria-label="Duración del descanso en segundos"
              onChange={(e) => {
                const value = Number(e.target.value)
                if (Number.isInteger(value) && value >= 15 && value <= 600) setRestSeconds(value)
              }}
              className="field w-20 px-2 py-1 text-center"
            />
            s
          </label>
        </div>
        <div className="flex items-center gap-3">
          <span role="timer" className="font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {restLabel}
          </span>
          {restRemaining > 0 && (
            <button
              type="button"
              onClick={() => {
                restRemainingRef.current = 0
                setRestRemaining(0)
              }}
              className="btn-ghost px-3 py-2 text-sm"
            >
              Parar
            </button>
          )}
        </div>
      </section>

      {workout.exercises.map((exercise) => {
        const previous = lastFor(exercise.id)
        const total = setCounts[exercise.id] ?? exercise.sets
        const sides: Side[] = exercise.per_side ? ['L', 'R'] : [null]
        const enteredWeights = Array.from({ length: total }, (_, index) => index + 1)
          .filter((setNumber) => completedSets.includes(setKey(exercise.id, setNumber)))
          .flatMap((setNumber) => sides.map((side) => cells[cellKey(exercise.id, setNumber, side)]?.weight ?? ''))
          .map((weight) => Number(weight.trim().replace(',', '.')))
          .filter((weight) => Number.isFinite(weight) && weight > 0)
        const currentMaxWeight = Math.max(0, ...enteredWeights)
        const isNewRecord =
          currentMaxWeight > 0 && (!previous || currentMaxWeight > previous.best_weight)
        const reachedTarget = !isEditing &&
          Array.from({ length: exercise.sets }, (_, index) => index + 1).every(
            (setNumber) =>
              completedSets.includes(setKey(exercise.id, setNumber)) &&
              sides.every((side) => {
                const cell = cells[cellKey(exercise.id, setNumber, side)]
                const reps = Number(cell?.reps.trim())
                return cell?.weight.trim() !== '' && Number.isInteger(reps) && reps >= exercise.rep_max
              }),
          )

        return (
          <section key={exercise.id} className="glass mb-4 p-4">
            <div className="mb-1 flex items-start justify-between gap-2">
              <h2 className="font-semibold text-white">{exercise.name}</h2>
              <span className="shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                {exercise.sets}×{exercise.rep_min}-{exercise.rep_max}
                {exercise.per_side && ' /lado'}
              </span>
            </div>
            {isNewRecord && (
              <p className="mb-2 text-xs font-semibold text-amber-300">Nuevo récord personal de peso</p>
            )}
            {reachedTarget && (
              <p className="mb-2 rounded-xl bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
                Has completado el rango en todas las series previstas. Puedes valorar subir el peso la próxima vez.
              </p>
            )}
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
            <div className="mt-2 flex flex-col gap-3">
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                const completed = completedSets.includes(setKey(exercise.id, n))
                const filled = isSetFilled(exercise.id, n, sides)
                return (
                  <div key={setKey(exercise.id, n)} className="rounded-xl bg-black/20 p-2">
                    <div className="flex flex-col gap-2">
                      {sides.map((side) => {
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
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={!filled}
                      onClick={() => markSetComplete(exercise.id, n, sides)}
                      aria-label={`${completed ? 'Reiniciar descanso de' : 'Marcar como completada'} ${exercise.name}, serie ${n}`}
                      className="mt-1 min-h-10 px-2 text-sm font-medium text-emerald-300 disabled:cursor-not-allowed disabled:text-neutral-600"
                    >
                      {completed ? 'Serie completada · reiniciar descanso' : 'Marcar serie completada'}
                    </button>
                  </div>
                )
              })}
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

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notas de la sesión (opcional)"
        rows={2}
        className="field mt-1 w-full px-4 py-3"
      />

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {draftLoadFailed && !isEditing && (
        <button type="button" onClick={discardDraft} className="btn-ghost mt-3 w-full py-3 text-sm">
          Descartar borrador no recuperable
        </button>
      )}
      {(draftRestored || hasDraftContent) && !isEditing && !draftLoadFailed && (
        <button type="button" onClick={discardDraft} className="btn-ghost mt-3 w-full py-3 text-sm">
          Descartar borrador
        </button>
      )}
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
