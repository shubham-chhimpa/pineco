import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail]       = useState('demo@pineco.ai')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email || !password) { setError('Please enter email and password'); return }
    setLoading(true); setError('')
    try {
      await login(email, password)
      // AuthContext sets user → App re-renders to main layout
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = () => { setEmail('demo@pineco.ai'); setPassword('pineco123') }

  return (
    <div className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'var(--bg)' }}>

      <div style={{ width: '100%', maxWidth: 380 }}>
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-4xl mb-3">🌲</div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--text-1)' }}>Pineco</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-3)' }}>
            AI-powered GPU cloud · prepaid with UPI
          </p>
        </div>

        {/* Card */}
        <div className="card">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-2)' }}>
                Email
              </label>
              <input
                id="login-email"
                type="email"
                className="input"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="demo@pineco.ai"
                autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-2)' }}>
                Password
              </label>
              <input
                id="login-password"
                type="password"
                className="input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="text-xs px-3 py-2 rounded-lg"
                style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.2)' }}>
                {error}
              </div>
            )}

            <button
              id="login-btn"
              type="submit"
              disabled={loading}
              className="btn-primary w-full justify-center py-2.5"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <hr className="divider my-4" />

          {/* Demo credentials hint */}
          <div className="rounded-lg px-4 py-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold" style={{ color: 'var(--text-2)' }}>Demo Credentials</p>
              <button
                id="fill-demo-btn"
                type="button"
                onClick={fillDemo}
                className="text-xs transition-colors"
                style={{ color: 'var(--green)' }}
                onMouseOver={e => e.currentTarget.style.opacity = '0.7'}
                onMouseOut={e => e.currentTarget.style.opacity = '1'}
              >
                Fill in ↗
              </button>
            </div>
            <div className="space-y-1">
              {[['Email', 'demo@pineco.ai'], ['Password', 'pineco123']].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--text-3)' }}>{k}</span>
                  <code className="text-xs font-mono" style={{ color: 'var(--text-1)' }}>{v}</code>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="text-center text-xs mt-6" style={{ color: 'var(--text-3)' }}>
          Pineco · PineLabs Hackathon Demo
        </p>
      </div>
    </div>
  )
}
