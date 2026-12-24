import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle, ArrowRight, ShieldCheck, BarChart3, GitCompareArrows } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../api'
import { useToast } from '../components/UI'

export function AuthAside() {
  return (
    <div className="auth-aside">
      <Link to="/" className="row" style={{ gap: 10 }}>
        <div className="brand-mark">AS</div>
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>AprioriSense</div>
          <div style={{ color: '#94a3b8', fontSize: 11.5 }}>Association-Rule Mining Cost Estimator</div>
        </div>
      </Link>

      <div style={{ maxWidth: 420 }}>
        <h2 style={{ color: '#fff', fontSize: 28, lineHeight: 1.2, marginBottom: 14 }}>
          Estimate computational cost before executing Apriori.
        </h2>
        <p style={{ color: '#cbd5e1', fontSize: 14.5, lineHeight: 1.6, marginBottom: 28 }}>
          Upload transactional CSV datasets, characterize density and item distributions,
          predict execution costs with ML regressors, and validate against actual baseline runs.
        </p>
        <div className="stack-16">
          {[
            { icon: BarChart3, text: 'Automatic format detection & feature extraction' },
            { icon: GitCompareArrows, text: 'Linear Regression, Decision Tree & Random Forest' },
            { icon: ShieldCheck, text: 'BCrypt-hashed accounts & isolated MySQL experiments' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.text} className="row" style={{ gap: 12, color: '#e2e8f0', fontSize: 13.5 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(59,130,246,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', flexShrink: 0 }}>
                  <Icon size={16} />
                </div>
                <span>{item.text}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div style={{ fontSize: 12, color: '#64748b' }}>
        B.Tech CSE Final-Year Capstone Project · Spring Boot + FastAPI + MySQL
      </div>
    </div>
  )
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const notify = useToast()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Please enter both email and password.')
      return
    }
    setBusy(true)
    try {
      await login(email.trim(), password)
      notify('Welcome back!', 'success')
      navigate('/dashboard')
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid email or password.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <AuthAside />
      <div className="auth-main">
        <div className="auth-card">
          <h1 style={{ fontSize: 23, marginBottom: 6 }}>Sign in to your workspace</h1>
          <p className="text-muted text-sm" style={{ margin: '0 0 22px' }}>
            Enter your account credentials to access datasets and experiments.
          </p>

          {error && (
            <div className="alert alert-danger mb-16">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="stack-16">
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                type="email"
                className="input"
                placeholder="you@university.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">Password</label>
              <div className="input-icon-wrap">
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  className="input"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPw(!showPw)}
                  aria-label="Toggle password visibility"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-full btn-lg" disabled={busy} id="login-submit-btn">
              {busy ? <span className="spinner" /> : null}
              {busy ? 'Signing in...' : 'Sign In'}
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>

          <p className="text-sm text-muted mt-20" style={{ textAlign: 'center', marginBottom: 0 }}>
            New here? <Link to="/register" className="font-semibold">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
