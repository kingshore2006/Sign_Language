import { createContext, useContext, useEffect, useState } from 'react'
import { getMe } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sign_user')) } catch { return null }
  })
  const [loading, setLoading] = useState(true)
  const [autoSpeak, setAutoSpeakState] = useState(() => localStorage.getItem('sign_auto_speak') !== 'false')

  useEffect(() => {
    const token = localStorage.getItem('sign_token')
    if (!token) { setLoading(false); return }
    getMe().then(({ data }) => setUser(data)).catch(() => {
      localStorage.removeItem('sign_token')
      localStorage.removeItem('sign_user')
      setUser(null)
    }).finally(() => setLoading(false))
  }, [])

  const setAutoSpeak = (enabled) => {
    setAutoSpeakState(enabled)
    localStorage.setItem('sign_auto_speak', enabled ? 'true' : 'false')
  }

  const loginSession = (token, profile) => {
    localStorage.setItem('sign_token', token)
    localStorage.setItem('sign_user', JSON.stringify(profile))
    setUser(profile)
  }

  const logoutSession = () => {
    localStorage.removeItem('sign_token')
    localStorage.removeItem('sign_user')
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, setUser, loading, autoSpeak, setAutoSpeak, loginSession, logoutSession }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
