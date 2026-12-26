import { Link } from 'react-router-dom'
import { useState } from 'react'
import { api, type ExportData } from '../api'
import { formatDate, formatKg, percentChange, todayISO, useAsync } from '../utils'

function csvCell(value: string | number | null): string {
  if (value === null) return ''
  const text = String(value)
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

function exportCsv(data: ExportData): string {
  const rows: (string | number | null)[][] = [
    ['sesion_id', 'rutina', 'dia', 'fecha', 'notas', 'ejercicio_id', 'ejercicio', 'slug', 'serie', 'lado', 'peso_kg', 'repeticiones'],
  ]
  for (const session of data.sessions) {
    if (session.sets.length === 0) {
      rows.push([
        session.id,
        session.workout_name,
        session.day_number,
        session.performed_at,
        session.notes,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ])
      continue
    }
    for (const set of session.sets) {
      rows.push([
        session.id,
        session.workout_name,
        session.day_number,
        session.performed_at,
        session.notes,
        set.exercise_id,
        set.exercise_name,
        set.slug,
        set.set_number,
        set.side,
        set.weight_kg,
        set.reps,
      ])
    }
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
}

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
  const [exporting, setExporting] = useState<'CSV' | 'JSON' | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  if (loading) return <p className="text-neutral-500">Cargando…</p>
  if (error || !sessions) return <p className="text-red-400">{error}</p>

  async function downloadExport(format: 'CSV' | 'JSON') {
    setExporting(format)
    setExportError(null)
    try {
      const data = await api.exportData()
      const content =
        format === 'JSON'
          ? JSON.stringify(data, null, 2)
          : exportCsv(data)
      const blob = new Blob([content], {
        type: format === 'JSON' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `jandros-gym-historial-${todayISO()}.${format.toLowerCase()}`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : String(e))
    } finally {
      setExporting(null)
    }
  }

  return (
    <>
      <p className="eyebrow mb-2">Jandro's Gym</p>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="title text-4xl">Historial</h1>
        <div className="flex gap-2">
          {(['CSV', 'JSON'] as const).map((format) => (
            <button
              key={format}
              type="button"
              disabled={exporting !== null}
              onClick={() => downloadExport(format)}
              className="btn-ghost px-3 py-2 text-sm disabled:opacity-50"
            >
              {exporting === format ? 'Exportando…' : `Exportar ${format}`}
            </button>
          ))}
        </div>
      </div>
      {exportError && <p className="mb-3 text-sm text-red-400">{exportError}</p>}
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
