import React, { useState, useEffect, useCallback } from 'react'
import { api } from '../api'
import InstanceCard from '../components/InstanceCard'
import TransactionList from '../components/TransactionList'
import WalletBar from '../components/WalletBar'
import { useWallet } from '../context/WalletContext'
import { useNavigate } from 'react-router-dom'

export default function DashboardPage() {
  const [instances, setInstances] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('instances')
  const { wallet, refresh: refreshWallet } = useWallet()
  const navigate = useNavigate()

  const fetchInstances = useCallback(async () => {
    try {
      const d = await api.getInstances()
      setInstances(d.instances || [])
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    fetchInstances()
    const iv = setInterval(fetchInstances, 3000)
    return () => clearInterval(iv)
  }, [fetchInstances])

  const running = instances.filter(i => ['RUNNING','PROVISIONING'].includes(i.status))
  const stopped = instances.filter(i => ['STOPPED','FAILED'].includes(i.status))

  const totalSpent = (wallet.transactions || [])
    .filter(t => t.type === 'DEDUCTION' && t.status === 'SUCCESS')
    .reduce((s, t) => s + t.amount_inr, 0)

  return (
    <div className="flex flex-col h-full">
      {/* Topbar */}
      <div className="topbar justify-between">
        <div>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-1)' }}>Instances</span>
          <span className="ml-2 text-xs" style={{ color: 'var(--text-3)' }}>
            {running.length} running · {instances.length} total
          </span>
        </div>
        <div className="flex items-center gap-3">
          <WalletBar />
          <button
            id="new-instance-btn"
            onClick={() => navigate('/')}
            className="btn-primary text-xs px-3 py-1.5"
          >
            + New Instance
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5">

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-3 mb-5">
          {[
            { label: 'Balance', value: `₹${wallet.balance_inr?.toFixed(2) ?? '0.00'}`, color: 'var(--green)' },
            { label: 'Running', value: running.length, color: 'var(--text-1)' },
            { label: 'Total Instances', value: instances.length, color: 'var(--text-1)' },
            { label: 'Total Spent', value: `₹${totalSpent.toFixed(2)}`, color: 'var(--red)' },
          ].map(s => (
            <div key={s.label} className="card">
              <p className="text-xs mb-2" style={{ color: 'var(--text-3)' }}>{s.label}</p>
              <p className="text-xl font-semibold" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 mb-4"
          style={{ borderBottom: '1px solid var(--border)', paddingBottom: 0 }}>
          {[['instances', `Instances (${instances.length})`], ['history', `Transactions (${wallet.transactions?.length ?? 0})`]].map(([key, label]) => (
            <button
              key={key}
              id={`tab-${key}`}
              onClick={() => setTab(key)}
              className="px-4 py-2 text-sm font-medium transition-colors relative"
              style={{
                color: tab === key ? 'var(--text-1)' : 'var(--text-3)',
                borderBottom: tab === key ? '2px solid var(--green)' : '2px solid transparent',
                marginBottom: -1,
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        {tab === 'instances' && (
          loading ? (
            <div className="text-center py-20 text-sm" style={{ color: 'var(--text-3)' }}>Loading...</div>
          ) : instances.length === 0 ? (
            <div className="text-center py-24">
              <p className="text-3xl mb-3">🖥️</p>
              <p className="text-sm mb-4" style={{ color: 'var(--text-3)' }}>No instances yet</p>
              <button onClick={() => navigate('/')} className="btn-ghost text-xs">
                Start from Chat →
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {running.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest mb-3"
                    style={{ color: 'var(--text-3)' }}>
                    Active
                  </p>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {running.map(i => <InstanceCard key={i.id} instance={i} onStop={async () => { await fetchInstances(); await refreshWallet() }} />)}
                  </div>
                </div>
              )}
              {stopped.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest mb-3"
                    style={{ color: 'var(--text-3)' }}>
                    Past
                  </p>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {stopped.map(i => <InstanceCard key={i.id} instance={i} onStop={async () => { await fetchInstances(); await refreshWallet() }} />)}
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {tab === 'history' && (
          <div className="card">
            <TransactionList transactions={wallet.transactions} />
          </div>
        )}
      </div>
    </div>
  )
}
