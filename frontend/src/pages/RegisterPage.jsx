import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getErrorMessage } from '../api'
import { useToast } from '../components/UI'
import { AuthAside } from './LoginPage'

export default function RegisterPage() {
  const [form, setForm] = useState({ fullName: '', email: '', institution: '', password: '', confirmPassword: '' })
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()
  const notify = useToast()

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.fullName.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    if (!/\S+@\S+\.\S+/.test(form.email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await register(form.fullName.trim(), form.email.trim(), form.password, form.institution.trim())
      notify('Account created successfully!', 'success')
      navigate('/dashboard')
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <AuthAside />
      <div className="auth-main">
        <div className="auth-card">
          <h1 style={{ fontSize: 23, marginBottom: 6 }}>Create researcher account</h1>
          <p className="text-muted text-sm" style={{ margin: '0 0 20px' }}>
            Passwords are securely hashed with BCrypt before storage in MySQL.
          </p>

          {error && (
            <div className="alert alert-danger mb-16">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="stack-16">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">Full Name</label>
              <input id="reg-name" className="input" placeholder="e.g., Ananya Sharma" value={form.fullName} onChange={update('fullName')} required />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">Email Address</label>
              <input id="reg-email" type="email" className="input" placeholder="you@university.edu" value={form.email} onChange={update('email')} required />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-inst">Institution / Department <span className="text-muted text-xs">(optional)</span></label>
              <input id="reg-inst" className="input" placeholder="e.g., Dept. of CSE" value={form.institution} onChange={update('institution')} />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">Password</label>
              <div className="input-icon-wrap">
                <input
                  id="reg-password"
                  type={showPw ? 'text' : 'password'}
                  className="input"
                  placeholder="At least 6 characters"
                  value={form.password}
                  onChange={update('password')}
                  required
                />
                <button type="button" className="input-icon-btn" onClick={() => setShowPw(!showPw)} aria-label="Toggle password visibility">
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
              <input
                id="reg-confirm"
                type={showPw ? 'text' : 'password'}
                className="input"
                placeholder="Re-enter your password"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary w-full btn-lg" disabled={busy} id="register-submit-btn">
              {busy ? <span className="spinner" /> : null}
              {busy ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-sm text-muted mt-20" style={{ textAlign: 'center', marginBottom: 0 }}>
            Already have an account? <Link to="/login" className="font-semibold">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
