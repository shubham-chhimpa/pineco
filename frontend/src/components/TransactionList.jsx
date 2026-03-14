import React from 'react'

export default function TransactionList({ transactions }) {
  if (!transactions?.length) {
    return (
      <div className="text-center py-10">
        <p className="text-sm" style={{ color: 'var(--text-3)' }}>No transactions yet</p>
      </div>
    )
  }

  return (
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr style={{ borderBottom: '1px solid var(--border)' }}>
          {['Date', 'Description', 'Type', 'Amount', 'Status'].map(h => (
            <th key={h} className="pb-2.5 text-left text-xs font-medium pr-4 last:pr-0 last:text-right"
              style={{ color: 'var(--text-3)' }}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {transactions.map(tx => (
          <tr key={tx.id} id={`tx-${tx.id}`}
            className="transition-colors"
            style={{ borderBottom: '1px solid var(--border)' }}
            onMouseOver={e => e.currentTarget.style.background = 'var(--surface-2)'}
            onMouseOut={e => e.currentTarget.style.background = 'transparent'}
          >
            <td className="py-3 pr-4 whitespace-nowrap text-xs" style={{ color: 'var(--text-3)' }}>
              {new Date(tx.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </td>
            <td className="py-3 pr-4 max-w-xs">
              <span className="text-xs truncate block" style={{ color: 'var(--text-2)' }} title={tx.description}>
                {tx.description}
              </span>
            </td>
            <td className="py-3 pr-4">
              <span className={`badge text-xs ${tx.type === 'TOPUP' ? 'badge-green' : 'badge-red'}`}>
                {tx.type === 'TOPUP' ? '↑' : '↓'} {tx.type}
              </span>
            </td>
            <td className="py-3 pr-4 font-semibold text-right whitespace-nowrap text-xs"
              style={{ color: tx.type === 'TOPUP' ? 'var(--green)' : 'var(--red)' }}>
              {tx.type === 'TOPUP' ? '+' : '-'}₹{tx.amount_inr.toFixed(2)}
            </td>
            <td className="py-3 text-right">
              <span className={`badge text-xs ${tx.status === 'SUCCESS' ? 'badge-green' : tx.status === 'PENDING' ? 'badge-amber' : 'badge-red'}`}>
                {tx.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
