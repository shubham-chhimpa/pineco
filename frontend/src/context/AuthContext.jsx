import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { api, getToken, setToken, clearToken } from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [ready, setReady]     = useState(false)  // true once we've checked localStorage
  const [loading, setLoading] = useState(true)

  // On mount: verify stored token with /api/auth/me/
  useEffect(() => {
    const token = getToken()
    if (!token) { setReady(true); setLoading(false); return }

    api.me()
      .then(data => { setUser(data); setReady(true) })
      .catch(() => { clearToken(); setReady(true) })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await api.login(email, password)
    setToken(data.token)
    setUser(data.user)
    // Seed dummy data (idempotent)
    try { await api.seed() } catch (_) {}
    return data
  }, [])

  const logout = useCallback(async () => {
    try { await api.logout() } catch (_) {}
    clearToken()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, ready, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() { return useContext(AuthContext) }
