import React, { useState } from 'react'
import { useWallet } from '../context/WalletContext'

const AMOUNTS = [100, 500, 1000]

export default function WalletBar() {
  const { wallet, simulateTopup, initiateTopup } = useWallet()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(500)
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState(null)
  const [err, setErr] = useState('')

  const handleSimulate = async () => {
    setBusy(true); setErr('')
    try { await simulateTopup(amount); setOpen(false); setQr(null) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const handleInitiate = async () => {
    setBusy(true); setErr('')
    try { const d = await initiateTopup(amount); setQr(d) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <>
      {/* Pill */}
      <button
        id="wallet-bar-btn"
        onClick={() => { setOpen(true); setQr(null); setErr('') }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-2)' }}
        onMouseOver={e => e.currentTarget.style.borderColor = 'var(--border-2)'}
        onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border)'}
      >
        <span className="font-semibold" style={{ color: 'var(--green)' }}>
          ₹{wallet.balance_inr?.toFixed(2) ?? '0.00'}
        </span>
        <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--surface-2)', color: 'var(--text-3)' }}>
          + Add
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.7)' }}
          onClick={e => { if (e.target === e.currentTarget) { setOpen(false); setQr(null) } }}
        >
          <div className="card w-full max-w-xs fade-up" style={{ background: 'var(--surface)' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="font-semibold text-sm" style={{ color: 'var(--text-1)' }}>Top up Wallet</p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-3)' }}>
                  Balance: <span style={{ color: 'var(--green)' }}>₹{wallet.balance_inr?.toFixed(2)}</span>
                </p>
              </div>
              <button id="topup-close" onClick={() => { setOpen(false); setQr(null) }}
                className="text-lg leading-none transition-colors"
                style={{ color: 'var(--text-3)' }}
                onMouseOver={e => e.currentTarget.style.color = 'var(--text-1)'}
                onMouseOut={e => e.currentTarget.style.color = 'var(--text-3)'}
              >✕</button>
            </div>

            {!qr ? (
              <>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {AMOUNTS.map(a => (
                    <button key={a} id={`topup-amount-${a}`}
                      onClick={() => setAmount(a)}
                      className="py-2.5 rounded-lg text-sm font-semibold transition-all"
                      style={{
                        background: amount === a ? 'var(--green)' : 'var(--surface-2)',
                        color: amount === a ? '#000' : 'var(--text-2)',
                        border: '1px solid',
                        borderColor: amount === a ? 'var(--green)' : 'var(--border)',
                      }}
                    >₹{a}</button>
                  ))}
                </div>

                {err && <p className="text-xs mb-3 px-2 py-1.5 rounded" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)' }}>{err}</p>}

                <button id="upi-topup-btn" onClick={handleInitiate} disabled={busy}
                  className="btn-ghost w-full justify-center mb-2 text-sm">
                  {busy ? 'Generating...' : `Pay ₹${amount} via UPI`}
                </button>
                <button id="simulate-topup-btn" onClick={handleSimulate} disabled={busy}
                  className="btn-primary w-full justify-center text-sm">
                  ⚡ Simulate ₹{amount}
                </button>
              </>
            ) : (
              <div className="text-center">
                <p className="text-sm mb-3" style={{ color: 'var(--text-2)' }}>
                  Pay <strong style={{ color: 'var(--text-1)' }}>₹{amount}</strong> via UPI
                </p>
                {qr.qr_code_base64 && (
                  <div className="inline-block bg-white rounded-xl p-3 mb-3">
                    <img src={qr.qr_code_base64} alt="UPI QR" className="w-32 h-32" />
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
      )}
    </>
  )
}
