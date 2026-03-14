import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useWallet } from '../context/WalletContext'
import LaunchCard from '../components/LaunchCard'
import WalletBar from '../components/WalletBar'

const SUGGESTIONS = [
  { icon: '⚡', label: 'Run Llama 2 7B for 1 hour' },
  { icon: '🧠', label: 'Launch Mistral 7B Instruct' },
  { icon: '🔬', label: 'Set up Llama 2 13B for 2 hours' },
  { icon: '🚀', label: 'Run Phi-2 on T4 GPU' },
]

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 fade-up">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs flex-shrink-0"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        🤖
      </div>
      <div className="flex items-center gap-1.5 py-2.5 px-3 rounded-xl"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </div>
    </div>
  )
}

function UserBubble({ msg }) {
  return (
    <div className="flex items-start gap-3 justify-end fade-up">
      <div className="max-w-xl px-4 py-2.5 rounded-xl text-sm leading-relaxed"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)', color: 'var(--text-1)' }}>
        {msg.content}
      </div>
      <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0"
        style={{ background: '#1a2a1a', border: '1px solid #2a3a2a', color: 'var(--green)' }}>
        U
      </div>
    </div>
  )
}

function AssistantBubble({ msg, onLaunched }) {
  return (
    <div className="flex items-start gap-3 fade-up">
      <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs flex-shrink-0"
        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        🤖
      </div>
      <div className="max-w-2xl flex-1">
        <div className="px-4 py-2.5 rounded-xl text-sm leading-relaxed"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-1)' }}>
          <p className="whitespace-pre-wrap">{msg.content}</p>
          {msg.parsed_intent && <LaunchCard intent={msg.parsed_intent} onLaunched={onLaunched} />}
        </div>
      </div>
    </div>
  )
}

export default function ChatPage() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const { refresh: refreshWallet, wallet } = useWallet()

  useEffect(() => {
    api.getChatHistory()
      .then(d => setMessages(d.messages || []))
      .catch(console.error)
      .finally(() => setLoadingHistory(false))
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const handleSend = async (text) => {
    const msg = (text ?? input).trim()
    if (!msg || sending) return
    setInput('')
    setSending(true)
    setMessages(prev => [...prev, { id: 'tmp-user', role: 'USER', content: msg }])
    try {
      await api.sendMessage(msg)
      const hist = await api.getChatHistory()
      setMessages(hist.messages || [])
    } catch (e) {
      setMessages(prev => [...prev, { id: 'err', role: 'ASSISTANT', content: `Error: ${e.message}` }])
    } finally {
      setSending(false)
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const handleLaunched = async () => {
    await refreshWallet()
    setTimeout(() => navigate('/dashboard'), 1200)
  }

  const isEmpty = !loadingHistory && messages.length === 0

  return (
    <div className="flex flex-col h-full">
      {/* Topbar */}
      <div className="topbar justify-between">
        <div>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-1)' }}>Chat</span>
          <span className="ml-2 text-xs" style={{ color: 'var(--text-3)' }}>
            Describe a model to provision
          </span>
        </div>
        <WalletBar />
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        {isEmpty ? (
          /* ── Empty state: Sarvam-style centered ── */
          <div className="flex flex-col items-center justify-center h-full px-6 pb-24">
            <h1 className="text-2xl font-semibold mb-1" style={{ color: 'var(--text-1)' }}>
              What GPU do you need today?
            </h1>
            <p className="text-sm mb-8" style={{ color: 'var(--text-3)' }}>
              Describe a model — I'll pick the right GPU and estimate the cost.
            </p>

            {/* Centered input */}
            <div className="w-full max-w-xl mb-6">
              <div className="flex items-end gap-2 rounded-xl p-2"
                style={{ background: 'var(--surface)', border: '1px solid var(--border-2)' }}>
                <textarea
                  ref={inputRef}
                  id="chat-input-empty"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKey}
                  placeholder="Run Llama 2 7B for 2 hours..."
                  rows={1}
                  style={{
                    resize: 'none', flex: 1, background: 'transparent',
                    border: 'none', outline: 'none', color: 'var(--text-1)',
                    fontSize: 14, padding: '6px 8px', fontFamily: 'inherit',
                    minHeight: 38, maxHeight: 120,
                  }}
                  onInput={e => {
                    e.target.style.height = 'auto'
                    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
                  }}
                />
                <button
                  id="send-btn-empty"
                  onClick={() => handleSend()}
                  disabled={!input.trim() || sending}
                  className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors flex-shrink-0"
                  style={{
                    background: input.trim() ? 'var(--green)' : 'var(--surface-2)',
                    color: input.trim() ? '#000' : 'var(--text-3)',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 19V5M5 12l7-7 7 7" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Suggestion chips — Sarvam style */}
            <div className="flex flex-wrap gap-2 justify-center max-w-lg">
              {SUGGESTIONS.map(s => (
                <button
                  key={s.label}
                  id={`suggestion-${s.label.slice(0,16).replace(/\s/g,'-')}`}
                  onClick={() => handleSend(s.label)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs transition-colors"
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-2)',
                  }}
                  onMouseOver={e => e.currentTarget.style.borderColor = 'var(--border-2)'}
                  onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border)'}
                >
                  <span>{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto w-full px-6 py-6 space-y-4">
            {messages.map(m =>
              m.role === 'USER'
                ? <UserBubble key={m.id} msg={m} />
                : <AssistantBubble key={m.id} msg={m} onLaunched={handleLaunched} />
            )}
            {sending && <TypingIndicator />}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Bottom input bar (when conversation exists) */}
      {!isEmpty && (
        <div className="px-6 py-4" style={{ borderTop: '1px solid var(--border)', background: 'var(--bg)' }}>
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 rounded-xl p-2"
              style={{ background: 'var(--surface)', border: '1px solid var(--border-2)' }}>
              <textarea
                ref={inputRef}
                id="chat-input"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Run Llama 2 7B for 2 hours..."
                rows={1}
                style={{
                  resize: 'none', flex: 1, background: 'transparent',
                  border: 'none', outline: 'none', color: 'var(--text-1)',
                  fontSize: 14, padding: '6px 8px', fontFamily: 'inherit',
                  minHeight: 38, maxHeight: 120,
                }}
                onInput={e => {
                  e.target.style.height = 'auto'
                  e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
                }}
              />
              <button
                id="send-btn"
                onClick={() => handleSend()}
                disabled={!input.trim() || sending}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors flex-shrink-0"
                style={{
                  background: input.trim() ? 'var(--green)' : 'var(--surface-2)',
                  color: input.trim() ? '#000' : 'var(--text-3)',
                }}
              >
                {sending
                  ? <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" opacity=".25"/><path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
                }
              </button>
            </div>
            <p className="text-center text-xs mt-2" style={{ color: 'var(--text-3)' }}>
              Enter to send · Shift+Enter for new line
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
