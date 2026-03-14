import React, { useState } from 'react'
import { useWallet } from '../context/WalletContext'
import TransactionList from '../components/TransactionList'

const QUICK = [100, 500, 1000]

export default function WalletPage() {
  const { wallet, loading, simulateTopup, initiateTopup, refresh } = useWallet()
  const [amount, setAmount] = useState(500)
  const [custom, setCustom] = useState('')
  const [qr, setQr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const finalAmount = custom ? parseInt(custom) || 0 : amount

  const handleSimulate = async () => {
    if (!finalAmount) return
    setBusy(true); setMsg(null)
    try {
      await simulateTopup(finalAmount)
      setMsg({ ok: true, text: `₹${finalAmount} added to your wallet.` })
    } catch (e) { setMsg({ ok: false, text: e.message }) }
    finally { setBusy(false) }
  }

  const handleInitiate = async () => {
    if (!finalAmount) return
    setBusy(true); setMsg(null)
    try { const d = await initiateTopup(finalAmount); setQr(d) }
    catch (e) { setMsg({ ok: false, text: e.message }) }
    finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Topbar */}
      <div className="topbar justify-between">
        <div>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-1)' }}>Wallet</span>
          <span className="ml-2 text-xs" style={{ color: 'var(--text-3)' }}>Prepaid GPU credits</span>
        </div>
        <button id="refresh-wallet-btn" onClick={refresh}
          className="text-xs transition-colors"
          style={{ color: 'var(--text-3)' }}
          onMouseOver={e => e.currentTarget.style.color = 'var(--text-1)'}
          onMouseOut={e => e.currentTarget.style.color = 'var(--text-3)'}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 max-w-4xl w-full mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">

          {/* Balance */}
          <div className="card flex flex-col justify-between" style={{ minHeight: 160 }}>
            <div>
              <p className="text-xs mb-3" style={{ color: 'var(--text-3)' }}>Available Balance</p>
              <p className="text-4xl font-bold" style={{ color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>
                ₹{wallet.balance_inr?.toFixed(2) ?? '0.00'}
              </p>
            </div>
            <div>
              {/* progress bar */}
              <div className="mt-4 mb-1 h-1 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}>
                <div className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min((wallet.balance_paise / 100000) * 100, 100)}%`, background: 'var(--green)' }} />
              </div>
              <p className="text-xs" style={{ color: 'var(--text-3)' }}>
                {(wallet.balance_paise || 0).toLocaleString()} paise · ₹1000 cap shown
              </p>
            </div>
          </div>

          {/* Top-up panel */}
          <div className="card">
            <p className="text-xs font-semibold mb-3" style={{ color: 'var(--text-2)' }}>Add Credits</p>

            {!qr ? (
              <>
                {/* Quick amounts */}
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {QUICK.map(q => (
                    <button key={q} id={`amount-${q}`}
                      onClick={() => { setAmount(q); setCustom('') }}
                      className="py-2 rounded-lg text-sm font-semibold transition-all"
                      style={{
                        background: !custom && amount === q ? 'var(--green)' : 'var(--surface-2)',
                        color: !custom && amount === q ? '#000' : 'var(--text-2)',
                        border: '1px solid',
                        borderColor: !custom && amount === q ? 'var(--green)' : 'var(--border)',
                      }}
                    >
                      ₹{q}
                    </button>
                  ))}
                </div>

                <input
                  id="custom-amount"
                  className="input mb-3"
                  type="number"
                  placeholder="Custom amount (₹)"
                  value={custom}
                  onChange={e => setCustom(e.target.value)}
                  min="1"
                />

                {msg && (
                  <div className="mb-3 px-3 py-2 rounded-lg text-xs"
                    style={{
                      background: msg.ok ? 'var(--green-dim)' : 'rgba(239,68,68,0.1)',
                      color: msg.ok ? 'var(--green)' : 'var(--red)',
                      border: `1px solid ${msg.ok ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                    }}>
                    {msg.text}
                  </div>
                )}

                <button id="upi-btn" onClick={handleInitiate}
                  disabled={busy || !finalAmount}
                  className="btn-ghost w-full mb-2 text-sm justify-center">
                  Pay ₹{finalAmount || 0} via UPI
                </button>

                <button id="simulate-btn" onClick={handleSimulate}
                  disabled={busy || !finalAmount}
                  className="btn-primary w-full text-sm justify-center">
                  ⚡ Simulate ₹{finalAmount || 0} top-up
                </button>
                <p className="text-center text-xs mt-2" style={{ color: 'var(--text-3)' }}>
                  Simulate bypasses PineLabs — for demo use
                </p>
              </>
            ) : (
              <div className="text-center">
                <p className="text-sm mb-3" style={{ color: 'var(--text-2)' }}>
                  Scan to pay <strong style={{ color: 'var(--text-1)' }}>₹{finalAmount}</strong> via UPI
                </p>
                {qr.qr_code_base64 && (
                  <div className="inline-block bg-white rounded-xl p-4 mb-3">
                    <img src={qr.qr_code_base64} alt="UPI QR" className="w-36 h-36 object-contain" />
                  </div>
                )}
                <p className="text-xs mb-3" style={{ color: 'var(--text-3)' }}>
                  Ref: {qr.transaction_id?.slice(0,8).toUpperCase()}
                </p>
                <button onClick={() => setQr(null)} className="btn-ghost text-sm w-full justify-center">← Back</button>
              </div>
            )}
          </div>
        </div>

        {/* Transactions */}
        <div className="card">
          <p className="text-xs font-semibold mb-4" style={{ color: 'var(--text-2)' }}>Transaction History</p>
          {loading
            ? <p className="text-sm text-center py-8" style={{ color: 'var(--text-3)' }}>Loading...</p>
            : <TransactionList transactions={wallet.transactions} />
          }
        </div>
      </div>
    </div>
  )
}
