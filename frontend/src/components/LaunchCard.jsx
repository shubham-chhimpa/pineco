import React, { useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { api } from '../api'

const GPU_META = {
  T4:   { color: 'var(--blue)', vram: '16 GB', price: 15 },
  L4:   { color: '#a855f7',    vram: '24 GB', price: 40 },
  A100: { color: 'var(--amber)', vram: '40 GB', price: 120 },
  H100: { color: 'var(--red)',   vram: '80 GB', price: 280 },
}

export default function LaunchCard({ intent, onLaunched }) {
  const { wallet, refresh } = useWallet()
  const [launching, setLaunching] = useState(false)
  const [launched, setLaunched] = useState(false)
  const [err, setErr] = useState('')

  if (!intent?.ready_to_launch) return null

  const gpu = GPU_META[intent.gpu_type] || GPU_META.T4
  const totalInr = intent.total_cost_inr ?? (intent.cost_per_hr_inr * (intent.duration_hours ?? 1))
  const totalPaise = intent.total_cost_paise ?? totalInr * 100
  const canAfford = wallet.balance_paise >= totalPaise

  const handleLaunch = async () => {
    setLaunching(true); setErr('')
    try {
      await api.launchInstance(intent.model_name, intent.gpu_type, intent.duration_hours ?? 1)
      await refresh()
      setLaunched(true)
      onLaunched?.()
    } catch (e) { setErr(e.message) }
    finally { setLaunching(false) }
  }

  return (
    <div id="launch-card" className="mt-3 rounded-xl overflow-hidden"
      style={{ border: '1px solid var(--border-2)', background: 'var(--surface-2)' }}>

      {/* Header strip */}
      <div className="flex items-center gap-2 px-4 py-2.5"
        style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-3)' }}>
          Launch Configuration
        </span>
      </div>

      <div className="p-4 space-y-3">
        {/* Model + GPU */}
        <div className="grid grid-cols-2 gap-3">
          <div className="card-sm">
            <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>Model</p>
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-1)' }}
              title={intent.model_name}>
              {intent.model_name?.split('/').pop()}
            </p>
            <p className="text-xs truncate" style={{ color: 'var(--text-3)' }}>{intent.model_name}</p>
          </div>
          <div className="card-sm" style={{ border: `1px solid ${gpu.color}22` }}>
            <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>GPU</p>
            <p className="text-sm font-bold" style={{ color: gpu.color }}>{intent.gpu_type}</p>
            <p className="text-xs" style={{ color: 'var(--text-3)' }}>{gpu.vram} · ₹{gpu.price}/hr</p>
          </div>
        </div>

        {/* Duration + Cost */}
        <div className="grid grid-cols-2 gap-3">
          <div className="card-sm">
            <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>Duration</p>
            <p className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>
              {intent.duration_hours ?? 1} hour(s)
            </p>
          </div>
          <div className="card-sm" style={{ border: '1px solid rgba(34,197,94,0.15)' }}>
            <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>Est. Cost</p>
            <p className="text-sm font-bold" style={{ color: 'var(--green)' }}>₹{totalInr.toFixed(2)}</p>
          </div>
        </div>

        {/* Sky command */}
        {intent.sky_command && (
          <div>
            <p className="text-xs mb-1.5" style={{ color: 'var(--text-3)' }}>SkyPilot Command</p>
            <div className="code-block">{intent.sky_command}</div>
          </div>
        )}

        {err && (
          <p className="text-xs px-3 py-2 rounded-lg" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.2)' }}>
            {err}
          </p>
        )}

        {!launched ? (
          canAfford ? (
            <button id="confirm-launch-btn" onClick={handleLaunch} disabled={launching}
              className="btn-primary w-full justify-center">
              {launching ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <circle cx="12" cy="12" r="10" opacity=".25"/><path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round"/>
                  </svg>
                  Launching...
                </span>
              ) : `Confirm & Launch — ₹${totalInr.toFixed(2)}`}
            </button>
          ) : (
            <div className="text-xs px-3 py-2.5 rounded-lg text-center"
              style={{ background: 'rgba(245,158,11,0.1)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.2)' }}>
              Insufficient balance · need ₹{totalInr.toFixed(2)}, have ₹{wallet.balance_inr} · add credits first
            </div>
          )
        ) : (
          <p className="text-sm text-center font-medium" style={{ color: 'var(--green)' }}>
            ✓ Launched — redirecting to dashboard…
          </p>
        )}
      </div>
    </div>
  )
}
