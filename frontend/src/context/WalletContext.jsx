import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { api } from '../api'

const WalletContext = createContext(null)

export function WalletProvider({ children }) {
  const [wallet, setWallet] = useState({ balance_inr: 0, balance_paise: 0, transactions: [] })
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const data = await api.getWallet()
      setWallet(data)
    } catch (e) {
      console.error('Wallet fetch error:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    // Poll every 5s for wallet updates
    const interval = setInterval(refresh, 5000)
    return () => clearInterval(interval)
  }, [refresh])

  const simulateTopup = useCallback(async (amount_inr) => {
    const data = await api.simulateTopup(amount_inr)
    setWallet(prev => ({ ...prev, balance_inr: data.balance_inr, balance_paise: data.balance_paise }))
    await refresh()
    return data
  }, [refresh])

  const initiateTopup = useCallback(async (amount_inr) => {
    const data = await api.initiateTopup(amount_inr)
    // If backend is configured to auto-credit, refresh immediately so UI updates.
    await refresh()
    return data
  }, [refresh])

  return (
    <WalletContext.Provider value={{ wallet, loading, refresh, simulateTopup, initiateTopup }}>
      {children}
    </WalletContext.Provider>
  )
}

export function useWallet() {
  return useContext(WalletContext)
}
