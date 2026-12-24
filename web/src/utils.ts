import { useEffect, useRef, useState } from 'react'

export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)
  const loadRef = useRef(load)
  const key = JSON.stringify(deps)

  useEffect(() => {
    loadRef.current = load
  })

  useEffect(() => {
    let cancelled = false
    loadRef
      .current()
      .then((data) => !cancelled && setResult({ key, data, error: null }))
      .catch((e: Error) => !cancelled && setResult({ key, data: null, error: e.message }))
    return () => {
      cancelled = true
    }
  }, [key])

  const current = result?.key === key ? result : null
  return { data: current?.data ?? null, error: current?.error ?? null, loading: current === null }
}

export function todayISO(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatDate(iso: string, withYear = false): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  })
}

export function formatKg(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function percentChange(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null
}
