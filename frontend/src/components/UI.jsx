import { createContext, useContext, useState, useCallback } from 'react'
import { X, AlertTriangle, CheckCircle2, Info, AlertCircle } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const notify = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' && <CheckCircle2 size={16} />}
            {t.type === 'error' && <AlertCircle size={16} />}
            {t.type === 'info' && <Info size={16} />}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 2 }}
              aria-label="Close notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}

export function StatusBadge({ status }) {
  const map = {
    ANALYZED: { cls: 'badge-success', label: 'Analyzed' },
    UPLOADED: { cls: 'badge-blue', label: 'Uploaded' },
    CREATED: { cls: 'badge-neutral', label: 'Created' },
    PREDICTED: { cls: 'badge-predicted', label: 'Predicted' },
    EXECUTED: { cls: 'badge-actual', label: 'Executed' },
    FAILED: { cls: 'badge-danger', label: 'Failed' },
  }
  const item = map[status] || { cls: 'badge-neutral', label: status || 'Unknown' }
  return <span className={`badge ${item.cls}`}>{item.label}</span>
}

export function ErrorBadge({ pct }) {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return <span className="badge badge-neutral">N/A (Actual = 0)</span>
  }
  const v = Number(pct)
  const cls = v <= 20 ? 'badge-success' : v <= 45 ? 'badge-warning' : 'badge-danger'
  return <span className={`badge ${cls} mono`}>{v.toFixed(1)}% err</span>
}

export function KpiCard({ label, value, foot, icon: Icon, tone = 'blue' }) {
  return (
    <div className="kpi-card">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {Icon && (
          <div className={`kpi-icon ${tone}`}>
            <Icon size={17} />
          </div>
        )}
      </div>
      <div className="kpi-value">{value}</div>
      {foot && <div className="kpi-foot">{foot}</div>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div className="empty-icon">
          <Icon size={22} />
        </div>
      )}
      <div className="empty-title">{title}</div>
      {description && <div className="empty-desc">{description}</div>}
      {action && <div className="mt-8">{action}</div>}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="stack-20">
      <div className="skeleton" style={{ height: 32, width: 260 }} />
      <div className="grid-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton" style={{ height: 112 }} />
        ))}
      </div>
      <div className="grid-2">
        <div className="skeleton" style={{ height: 280 }} />
        <div className="skeleton" style={{ height: 280 }} />
      </div>
    </div>
  )
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Delete', onConfirm, onCancel, busy = false }) {
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="row">
            <AlertTriangle size={18} color="#dc2626" />
            <h3>{title}</h3>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onCancel} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <p className="text-secondary" style={{ margin: 0, lineHeight: 1.55 }}>{message}</p>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
