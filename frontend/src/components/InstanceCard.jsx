import React, { useState } from 'react'
import { useWallet } from '../context/WalletContext'
import { api } from '../api'

function Copy({ text, id }) {
  const [done, setDone] = useState(false)
  return (
    <button id={id} onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) }}
      className="text-xs ml-1.5 transition-colors"
      style={{ color: done ? 'var(--green)' : 'var(--text-3)' }}
      onMouseOver={e => !done && (e.currentTarget.style.color = 'var(--text-2)')}
      onMouseOut={e => !done && (e.currentTarget.style.color = 'var(--text-3)')}
    >
      {done ? '✓' : 'copy'}
    </button>
  )
}

function StatusBadge({ status }) {
  const map = {
    RUNNING:      'badge-green',
    PROVISIONING: 'badge-amber',
    STOPPED:      'badge-gray',
    FAILED:       'badge-red',
  }
  const dot = {
    RUNNING: { background: 'var(--green)' },
    PROVISIONING: { background: 'var(--amber)', animation: 'pulse-dot 1.5s infinite' },
    STOPPED: { background: 'var(--text-3)' },
    FAILED: { background: 'var(--red)' },
  }
  return (
    <span className={`badge ${map[status] || 'badge-gray'}`}>
      <span className="dot-pulse w-1.5 h-1.5" style={dot[status]} />
      {status}
    </span>
  )
}

export default function InstanceCard({ instance: i, onStop }) {
  const { refresh: refreshWallet } = useWallet()
  const [stopping, setStopping] = useState(false)
  const [err, setErr] = useState('')

  const handleStop = async () => {
    if (!confirm(`Stop ${i.cluster_name}? Unused balance will be refunded.`)) return
    setStopping(true); setErr('')
    try { await api.stopInstance(i.id); await refreshWallet(); onStop?.() }
    catch (e) { setErr(e.message) }
    finally { setStopping(false) }
  }

  const canStop = ['RUNNING', 'PROVISIONING'].includes(i.status)

  return (
    <div id={`instance-${i.id}`} className="card"
      style={{ borderColor: i.status === 'RUNNING' ? 'rgba(34,197,94,0.2)' : 'var(--border)' }}>

      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <StatusBadge status={i.status} />
            <span className="text-xs font-mono" style={{ color: 'var(--text-3)' }}>{i.cluster_name}</span>
          </div>
          <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-1)' }} title={i.model_name}>
            {i.model_name.split('/').pop()}
          </p>
          <p className="text-xs truncate" style={{ color: 'var(--text-3)' }}>{i.model_name}</p>
        </div>
        <div className="flex-shrink-0 ml-3 text-right">
          <span className="badge badge-blue font-mono font-bold">{i.gpu_type}</span>
          <p className="text-xs mt-1" style={{ color: 'var(--text-3)' }}>₹{i.cost_per_hr_inr}/hr</p>
        </div>
      </div>

      <hr className="divider mb-3" />

      {/* Details */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="card-sm">
          <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>IP Address</p>
          <div className="flex items-center">
            <code className="text-xs font-mono" style={{ color: '#a8f0a8' }}>{i.mock_ip}</code>
            <Copy id={`copy-ip-${i.id}`} text={i.mock_ip} />
          </div>
        </div>
        <div className="card-sm">
          <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>Duration</p>
          <p className="text-xs font-medium" style={{ color: 'var(--text-1)' }}>{i.duration_hours}h</p>
        </div>
        <div className="card-sm col-span-2">
          <p className="text-xs mb-1" style={{ color: 'var(--text-3)' }}>Endpoint</p>
          <div className="flex items-center">
            <code className="text-xs font-mono truncate flex-1" style={{ color: 'var(--blue)' }}>{i.endpoint_url}</code>
            <Copy id={`copy-ep-${i.id}`} text={i.endpoint_url} />
          </div>
        </div>
      </div>

      {/* Cost & sky command */}
      <div className="flex items-center justify-between mb-3 px-3 py-2 rounded-lg"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        <span className="text-xs" style={{ color: 'var(--text-3)' }}>
          {i.status === 'STOPPED' ? 'Total cost' : 'Est. cost'}
        </span>
        <span className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>₹{i.total_cost_inr?.toFixed(2)}</span>
      </div>

      <details className="mb-3">
        <summary className="text-xs cursor-pointer transition-colors select-none"
          style={{ color: 'var(--text-3)' }}
          onMouseOver={e => e.currentTarget.style.color = 'var(--text-2)'}
          onMouseOut={e => e.currentTarget.style.color = 'var(--text-3)'}>
          SkyPilot command
        </summary>
        <div className="mt-2 code-block text-xs">{i.sky_command}</div>
      </details>

      {err && <p className="text-xs mb-2 px-2 py-1.5 rounded" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>{err}</p>}

      {canStop && (
        <button id={`stop-${i.id}`} onClick={handleStop} disabled={stopping}
          className="btn-danger w-full justify-center">
          {stopping ? 'Stopping...' : '⏹ Stop Instance'}
        </button>
      )}

      {i.stopped_at && (
        <p className="text-xs text-center mt-2" style={{ color: 'var(--text-3)' }}>
          Stopped {new Date(i.stopped_at).toLocaleString()}
        </p>
      )}
    </div>
  )
}
