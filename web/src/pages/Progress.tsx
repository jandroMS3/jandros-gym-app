import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { formatDate, formatKg, percentChange, useAsync } from '../utils'
import { DeltaBadge } from './History'

const metrics = [
  { key: 'max_weight', label: 'Peso máx.', unit: 'kg' },
  { key: 'est_1rm', label: '1RM est.', unit: 'kg' },
  { key: 'volume', label: 'Volumen', unit: 'kg' },
] as const

type MetricKey = (typeof metrics)[number]['key']

export default function Progress() {
  const { data: options, error: optionsError } = useAsync(() => api.exercises(), [])
  const [selected, setSelected] = useState<string | null>(null)
  const [metric, setMetric] = useState<MetricKey>('max_weight')

  const slug = selected ?? options?.[0]?.slug ?? null
  const { data: points, loading } = useAsync(
    () => (slug ? api.progress(slug) : Promise.resolve([])),
    [slug],
  )

  if (optionsError) return <p className="text-red-400">{optionsError}</p>
  if (!options) return <p className="text-neutral-500">Cargando…</p>

  const metricInfo = metrics.find((m) => m.key === metric)!
  const chartData = (points ?? []).map((p) => ({ ...p, label: formatDate(p.performed_at) }))
  const recordSessions = new Set<number>()
  let bestWeight = -Infinity
  let bestEst1rm = -Infinity
  for (const point of chartData) {
    if (point.max_weight > bestWeight || point.est_1rm > bestEst1rm) {
      recordSessions.add(point.session_id)
    }
    bestWeight = Math.max(bestWeight, point.max_weight)
    bestEst1rm = Math.max(bestEst1rm, point.est_1rm)
  }

  return (
    <>
      <p className="eyebrow mb-2">Jandro's Gym</p>
      <h1 className="title mb-5 text-4xl">Progreso</h1>
      <select
        value={slug ?? ''}
        onChange={(e) => setSelected(e.target.value)}
        className="field mb-3 w-full px-4 py-3.5"
      >
        {options.map((option) => (
          <option key={option.slug} value={option.slug}>
            {option.name}
          </option>
        ))}
      </select>

      <div className="mb-4 flex gap-2">
        {metrics.map((m) => (
          <button
            key={m.key}
            onClick={() => setMetric(m.key)}
            className={`flex-1 rounded-xl border py-2.5 text-sm font-medium transition ${
              metric === m.key
                ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-neutral-400 hover:bg-white/[0.07]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-neutral-500">Cargando…</p>}
      {!loading && chartData.length === 0 && (
        <p className="text-neutral-500">Aún no hay datos de este ejercicio.</p>
      )}
      {chartData.length > 0 && (
        <>
          <div className="glass h-72 w-full p-3 pr-4">
            <ResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="session_id"
                  stroke="#737373"
                  fontSize={11}
                  tickFormatter={(id) => chartData.find((p) => p.session_id === id)?.label ?? ''}
                />
                <YAxis stroke="#737373" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{ background: 'rgba(10,15,12,0.92)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12 }}
                  labelFormatter={(id) => chartData.find((p) => p.session_id === id)?.label ?? ''}
                  formatter={(value) => [`${formatKg(Number(value))} ${metricInfo.unit}`, metricInfo.label]}
                />
                <Line
                  type="monotone"
                  dataKey={metric}
                  stroke="#6ee7b7"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#6ee7b7', strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <table className="glass mt-4 w-full overflow-hidden text-sm">
            <thead className="text-left text-xs text-neutral-500">
              <tr>
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-4 py-3 text-right font-medium">{metricInfo.label}</th>
                <th className="px-4 py-3 text-right font-medium">Var.</th>
                <th className="px-4 py-3 text-right font-medium">Marca</th>
              </tr>
            </thead>
            <tbody>
              {[...chartData].reverse().map((point, index, reversed) => {
                const previous = reversed[index + 1]
                return (
                  <tr key={point.session_id} className="border-t border-white/10">
                    <td className="px-4 py-2.5">{formatDate(point.performed_at, true)}</td>
                    <td className="px-4 py-2.5 text-right">{formatKg(Math.round(point[metric] * 10) / 10)} kg</td>
                    <td className="px-4 py-2.5 text-right">
                      {previous && <DeltaBadge value={percentChange(point[metric], previous[metric])} />}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {recordSessions.has(point.session_id) && (
                        <span className="text-xs font-semibold text-amber-300">Récord</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
