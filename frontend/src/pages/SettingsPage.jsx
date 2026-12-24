import { useEffect, useState } from 'react'
import { Server, Database, Cpu, CheckCircle2, XCircle, RefreshCw, User } from 'lucide-react'
import api, { getErrorMessage } from '../api'
import { useAuth } from '../context/AuthContext'

export default function SettingsPage() {
  const { user } = useAuth()
  const [health, setHealth] = useState(null)
  const [checking, setChecking] = useState(true)
  const [err, setErr] = useState('')

  const checkHealth = async () => {
    setChecking(true)
    setErr('')
    try {
      const { data } = await api.get('/health')
      setHealth(data)
    } catch (e) {
      setErr(getErrorMessage(e))
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => { checkHealth() }, [])

  const mlUp = health?.mlService?.status === 'UP'

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings & System Status</h1>
          <p className="page-subtitle">
            Monitor live connectivity across the Spring Boot backend, Python FastAPI ML service, and MySQL database.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={checkHealth} disabled={checking}>
          <RefreshCw size={15} className={checking ? 'spinner' : ''} /> Refresh Status
        </button>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="row mb-16">
            <User size={18} color="#1d4ed8" />
            <div className="card-title">Researcher Profile</div>
          </div>
          <div className="stack-16" style={{ gap: 10 }}>
            <div className="formula-box"><span className="text-xs text-muted">FULL NAME</span><span>{user?.fullName}</span></div>
            <div className="formula-box"><span className="text-xs text-muted">EMAIL</span><span>{user?.email}</span></div>
            <div className="formula-box"><span className="text-xs text-muted">INSTITUTION</span><span>{user?.institution || 'Not specified'}</span></div>
          </div>
        </div>

        <div className="card">
          <div className="row mb-16">
            <Server size={18} color="#0d9488" />
            <div className="card-title">Live Service Diagnostics</div>
          </div>

          {err && <div className="alert alert-danger mb-12">{err}</div>}

          <div className="stack-16" style={{ gap: 10 }}>
            <div className="row-between" style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
              <div className="row"><Server size={16} /> <span className="font-semibold">Spring Boot API (:8080)</span></div>
              {health?.status === 'UP'
                ? <span className="badge badge-success"><CheckCircle2 size={12} /> Connected</span>
                : <span className="badge badge-danger"><XCircle size={12} /> Offline</span>}
            </div>

            <div className="row-between" style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
              <div className="row"><Cpu size={16} /> <span className="font-semibold">Python FastAPI ML (:8000)</span></div>
              {mlUp
                ? <span className="badge badge-success"><CheckCircle2 size={12} /> Connected</span>
                : <span className="badge badge-danger"><XCircle size={12} /> Offline</span>}
            </div>

            <div className="row-between" style={{ padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
              <div className="row"><Database size={16} /> <span className="font-semibold">ML Models Ready</span></div>
              {health?.mlService?.model_ready
                ? <span className="badge badge-success">{health.mlService.training_samples} runs · {health.mlService.model_version}</span>
                : <span className="badge badge-warning">Training Required</span>}
            </div>
          </div>

          {health?.mlService?.hardware && (
            <div className="formula-box mt-16" style={{ fontSize: 12 }}>
              <span className="text-xs text-muted">MEASUREMENT HOST HARDWARE</span>
              <span>CPU Cores: {health.mlService.hardware.cpu_cores_logical} logical ({health.mlService.hardware.cpu_cores_physical} physical)</span>
              <span>RAM: {health.mlService.hardware.total_ram_gb} GB · Python {health.mlService.hardware.python_version}</span>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title mb-12">Supported CSV Dataset Formats</div>
        <div className="grid-2" style={{ gap: 14 }}>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 1 — DELIMITED ITEMS</span>
            <span>TransactionID,Items</span>
            <span>T001,&quot;Milk,Bread,Butter&quot;</span>
            <span>T002,&quot;Bread,Eggs&quot;</span>
          </div>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 2A — WIDE ITEM COLUMNS</span>
            <span>Item1,Item2,Item3</span>
            <span>Milk,Bread,Butter</span>
            <span>Bread,Eggs,</span>
          </div>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 2B — BINARY ONE-HOT MATRIX</span>
            <span>TID,Milk,Bread,Butter</span>
            <span>T001,1,1,1</span>
            <span>T002,0,1,0</span>
          </div>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 2C — LONG TRANSACTIONAL LOG</span>
            <span>BasketID,ItemName</span>
            <span>B001,Milk</span>
            <span>B001,Bread</span>
          </div>
        </div>
      </div>
    </div>
  )
}
