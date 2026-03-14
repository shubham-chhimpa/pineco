import React from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom'
import { WalletProvider } from './context/WalletContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import WalletBar from './components/WalletBar'
import ChatPage from './pages/ChatPage'
import DashboardPage from './pages/DashboardPage'
import WalletPage from './pages/WalletPage'
import LoginPage from './pages/LoginPage'

/* ── Icons ───────────────────────────────────── */
const Icon = ({ d, size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)
const IconChat      = () => <Icon d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
const IconDashboard = () => <Icon d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />
const IconWallet    = () => <Icon d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M16 12a2 2 0 0 0 0 4h5v-4h-5z" />
const IconDocs      = () => <Icon d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6" />
const IconLogout    = () => <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />

/* ── Protected route wrapper ─────────────────── */
function RequireAuth({ children }) {
  const { user, ready } = useAuth()
  if (!ready) {
    return (
      <div className="flex items-center justify-center h-screen" style={{ background: 'var(--bg)' }}>
        <div className="text-sm" style={{ color: 'var(--text-3)' }}>Loading…</div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return children
}

/* ── Sidebar ─────────────────────────────────── */
function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <nav className="sidebar">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
        <span style={{ fontSize: 20 }}>🌲</span>
        <span className="font-bold tracking-tight" style={{ color: 'var(--text-1)', fontSize: 15 }}>Pineco</span>
      </div>

      {/* Nav */}
      <div className="flex-1 py-2">
        <div className="nav-section-label">Platform</div>

        <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <IconChat /><span>Chat</span>
        </NavLink>

        <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <IconDashboard /><span>Instances</span>
        </NavLink>

        <NavLink to="/wallet" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <IconWallet /><span>Wallet</span>
        </NavLink>

        <div className="nav-section-label" style={{ marginTop: 8 }}>Resources</div>

        <a href="https://skypilot.readthedocs.io" target="_blank" rel="noopener noreferrer" className="nav-item">
          <IconDocs /><span>SkyPilot Docs</span>
        </a>
      </div>

      {/* User footer */}
      <div className="px-3 py-4 border-t" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
            style={{ background: '#1a2a1a', color: 'var(--green)', border: '1px solid rgba(34,197,94,0.2)' }}>
            {user?.name?.[0] ?? 'D'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium truncate" style={{ color: 'var(--text-1)' }}>{user?.name}</p>
            <p className="text-xs truncate" style={{ color: 'var(--text-3)' }}>{user?.email}</p>
          </div>
        </div>
        <button
          id="logout-btn"
          onClick={handleLogout}
          className="nav-item w-full text-xs mx-0 px-2"
          style={{ color: 'var(--text-3)' }}
        >
          <IconLogout /><span>Sign out</span>
        </button>
      </div>
    </nav>
  )
}

/* ── Authenticated shell ──────────────────────── */
function AppShell() {
  return (
    <WalletProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
          <Routes>
            <Route path="/" element={<ChatPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>
    </WalletProvider>
  )
}

/* ── Root ─────────────────────────────────────── */
export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/*" element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          } />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
