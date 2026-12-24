import { useState, type FormEvent } from 'react'
import { api, type ApiError } from '../api'
import Background from '../components/Background'

function Dumbbell({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="17" width="5" height="14" rx="2" fill="currentColor" />
      <rect x="9" y="12" width="6" height="24" rx="2.5" fill="currentColor" />
      <rect x="15" y="21" width="18" height="6" rx="3" fill="currentColor" opacity="0.7" />
      <rect x="33" y="12" width="6" height="24" rx="2.5" fill="currentColor" />
      <rect x="40" y="17" width="5" height="14" rx="2" fill="currentColor" />
    </svg>
  )
}

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [pin, setPin] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shakeKey, setShakeKey] = useState(0)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.login(pin)
      onLogin()
    } catch (e) {
      setError((e as ApiError).status === 401 ? 'PIN incorrecto' : (e as Error).message)
      setShakeKey((k) => k + 1)
      setBusy(false)
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-6 py-10">
      <Background />
      <div className="relative w-full max-w-sm">
        <div className="animate-rise mb-9 flex flex-col items-center text-center">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/[0.04] text-emerald-300 shadow-[0_0_60px_-10px_rgba(52,211,153,0.6)] backdrop-blur-xl">
            <Dumbbell className="h-11 w-11" />
          </div>
          <h1 className="animate-sheen bg-gradient-to-r from-white via-emerald-300 to-white bg-clip-text text-[2.6rem] leading-none font-extrabold tracking-tight text-transparent">
            Jandro's Gym
          </h1>
          <p className="mt-3 text-sm tracking-[0.25em] text-emerald-200/50 uppercase">
            Más fuerte cada día
          </p>
        </div>

        <form
          onSubmit={submit}
          className="animate-rise rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl shadow-black/50 backdrop-blur-xl"
          style={{ animationDelay: '0.12s' }}
        >
          <label htmlFor="pin" className="mb-2 block text-xs font-medium tracking-wider text-neutral-400 uppercase">
            Acceso
          </label>
          <div key={shakeKey} className={`relative ${shakeKey ? 'animate-shake' : ''}`}>
            <input
              id="pin"
              type={visible ? 'text' : 'password'}
              autoFocus
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Introduce tu PIN"
              className={`w-full rounded-2xl border bg-black/40 py-3.5 pr-14 pl-4 text-white outline-none transition placeholder:text-neutral-600 focus:border-emerald-400/70 focus:ring-4 focus:ring-emerald-400/10 ${
                error ? 'border-red-500/60' : 'border-white/10'
              }`}
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'Ocultar PIN' : 'Mostrar PIN'}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-neutral-500 transition hover:text-neutral-300"
            >
              {visible ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.9 9.9 0 0112 5c5 0 8.5 4 9.5 7a11.7 11.7 0 01-2.6 4M6.2 6.3C4.2 7.7 2.8 9.8 2.5 12c1 3 4.5 7 9.5 7 1.5 0 2.9-.4 4.1-1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 12C3.5 9 7 5 12 5s8.5 4 9.5 7c-1 3-4.5 7-9.5 7s-8.5-4-9.5-7z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>

          <p role="alert" className={`mt-3 min-h-5 text-sm text-red-400 transition-opacity ${error ? 'opacity-100' : 'opacity-0'}`}>
            {error}
          </p>

          <button
            disabled={busy || !pin}
            className="group relative mt-2 flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-400 to-lime-300 py-3.5 font-bold text-emerald-950 shadow-[0_10px_40px_-10px_rgba(52,211,153,0.7)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {busy ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-950/30 border-t-emerald-950" />
            ) : (
              <>
                Entrar
                <svg viewBox="0 0 24 24" className="h-5 w-5 transition group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  )
}
