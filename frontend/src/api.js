/**
 * Pineco API client — uses relative URLs so Vite's proxy handles routing.
 * Proxy target: http://backend:8000 (Docker) | http://localhost:8001 (local dev)
 */

const TOKEN_KEY = 'pineco_token'

export function getToken() { return localStorage.getItem(TOKEN_KEY) }
export function setToken(t) { localStorage.setItem(TOKEN_KEY, t) }
export function clearToken() { localStorage.removeItem(TOKEN_KEY) }

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers['Authorization'] = `Bearer ${token}`

  const opts = { method, headers }
  if (body !== undefined) opts.body = JSON.stringify(body)

  let res
  try {
    res = await fetch(path, opts)
  } catch (networkErr) {
    throw new Error(`Network error: ${networkErr.message}`)
  }

  // Safely parse — proxy errors / Django debug pages may return HTML or empty
  let data = {}
  const ct = res.headers.get('content-type') || ''
  const text = await res.text()
  if (text) {
    try { data = JSON.parse(text) } catch { /* non-JSON body, keep {} */ }
  }

  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

export const api = {
  // Auth
  login:  (email, password) => request('POST', '/api/auth/login/', { email, password }),
  logout: ()                => request('POST', '/api/auth/logout/'),
  me:     ()                => request('GET',  '/api/auth/me/'),
  seed:   ()                => request('POST', '/api/auth/seed/'),

  // Chat
  sendMessage:    (message) => request('POST', '/api/chat/',         { message }),
  getChatHistory: ()        => request('GET',  '/api/chat/history/'),

  // Instances
  launchInstance: (model_name, gpu_type, duration_hours) =>
    request('POST', '/api/instances/launch/', { model_name, gpu_type, duration_hours }),
  getInstances: ()   => request('GET',  '/api/instances/'),
  stopInstance: (id) => request('POST', `/api/instances/${id}/stop/`),

  // Wallet
  getWallet:       ()            => request('GET',  '/api/wallet/'),
  initiateTopup:   (amount_inr) => request('POST', '/api/wallet/topup/initiate/', { amount_inr }),
  simulateTopup:   (amount_inr) => request('POST', '/api/wallet/topup/simulate/', { amount_inr }),
}
