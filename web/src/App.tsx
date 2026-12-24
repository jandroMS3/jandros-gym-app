import { useEffect, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import { api, setUnauthorizedHandler } from './api'
import Background from './components/Background'
import Login from './pages/Login'
import Home from './pages/Home'
import WorkoutPage from './pages/WorkoutPage'
import History from './pages/History'
import SessionPage from './pages/SessionPage'
import Progress from './pages/Progress'

const tabs = [
  { to: '/', label: 'Entrenar', end: true },
  { to: '/history', label: 'Historial', end: false },
  { to: '/progress', label: 'Progreso', end: false },
]

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null)

  useEffect(() => {
    setUnauthorizedHandler(() => setAuthed(false))
    api
      .me()
      .then(() => setAuthed(true))
      .catch(() => setAuthed(false))
  }, [])

  if (authed === null) return <Background />
  if (!authed) return <Login onLogin={() => setAuthed(true)} />

  return (
    <BrowserRouter>
      <Background />
      <div className="animate-rise mx-auto min-h-dvh max-w-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-32">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/workout/:id" element={<WorkoutPage />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<SessionPage />} />
          <Route path="/progress" element={<Progress />} />
        </Routes>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="glass mx-auto flex max-w-xl gap-1 rounded-2xl bg-black/50 p-1.5">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex-1 rounded-xl py-3.5 text-center text-[13px] font-semibold transition min-[360px]:text-sm ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-400 to-lime-300 text-emerald-950 shadow-[0_6px_24px_-8px_rgba(52,211,153,0.8)]'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
          <button
            className="flex-1 rounded-xl py-3.5 text-center text-[13px] font-semibold text-neutral-500 min-[360px]:text-sm transition hover:text-neutral-200"
            onClick={() => api.logout().finally(() => setAuthed(false))}
          >
            Salir
          </button>
        </div>
      </nav>
    </BrowserRouter>
  )
}
