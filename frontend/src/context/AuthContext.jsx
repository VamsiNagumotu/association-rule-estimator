import { createContext, useContext, useState, useEffect } from 'react'
import api from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('apriori_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => localStorage.getItem('apriori_token'))
  const [loading, setLoading] = useState(!!token)

  useEffect(() => {
    let active = true
    async function verify() {
      if (!token) {
        setLoading(false)
        return
      }
      try {
        const { data } = await api.get('/auth/me')
        if (active) {
          setUser(data)
          localStorage.setItem('apriori_user', JSON.stringify(data))
        }
      } catch {
        if (active) {
          localStorage.removeItem('apriori_token')
          localStorage.removeItem('apriori_user')
          setToken(null)
          setUser(null)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    verify()
    return () => { active = false }
  }, [token])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('apriori_token', data.token)
    localStorage.setItem('apriori_user', JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  const register = async (fullName, email, password, institution) => {
    const { data } = await api.post('/auth/register', { fullName, email, password, institution })
    localStorage.setItem('apriori_token', data.token)
    localStorage.setItem('apriori_user', JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    localStorage.removeItem('apriori_token')
    localStorage.removeItem('apriori_user')
    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, isAuthenticated: !!token && !!user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
