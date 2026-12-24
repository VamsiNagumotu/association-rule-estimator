import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  History,
  Trash2,
  GitCompareArrows,
  PlayCircle,
  Search,
  Eye,
  X,
} from 'lucide-react'
import api, { getErrorMessage, fmtNum, fmtInt } from '../api'
import { StatusBadge, ErrorBadge, EmptyState, ConfirmModal, PageSkeleton, useToast } from '../components/UI'

export default function ExperimentsPage() {
  const [experiments, setExperiments] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selectedIds, setSelectedIds] = useState([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const notify = useToast()

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/experiments')
      setExperiments(data)
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const toggleSelect = (id) => {
    setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/experiments/${deleteTarget.id}`)
      setSelectedIds((p) => p.filter((x) => x !== deleteTarget.id))
      setDeleteTarget(null)
      notify('Experiment deleted.', 'success')
      await load()
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const filtered = experiments.filter((e) => {
    if (statusFilter !== 'ALL' && e.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (q && !e.name.toLowerCase().includes(q) && !e.datasetName.toLowerCase().includes(q)) return false
    return true
  })

  const selectedExperiments = experiments.filter((e) => selectedIds.includes(e.id))

  if (loading) return <PageSkeleton />

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Experiment History</h1>
          <p className="page-subtitle">
            Browse, compare side-by-side, inspect details, or manage all your saved ML estimation and Apriori execution experiments.
          </p>
        </div>
        <div className="page-actions">
          {selectedIds.length >= 2 && (
            <button className="btn btn-secondary" onClick={() => setCompareOpen(true)}>
              <GitCompareArrows size={15} /> Compare Selected ({selectedIds.length})
            </button>
          )}
          <Link to="/estimate" className="btn btn-primary">New Experiment</Link>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="row row-wrap">
            <div className="input-icon-wrap" style={{ width: 260 }}>
              <input className="input" placeholder="Search experiments or datasets..." value={search} onChange={(e) => setSearch(e.target.value)} />
              <Search size={15} style={{ position: 'absolute', right: 10, color: '#94a3b8' }} />
            </div>
            <select className="select" style={{ width: 160 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="EXECUTED">Executed</option>
              <option value="PREDICTED">Predicted</option>
              <option value="CREATED">Created</option>
            </select>
          </div>
          <span className="text-sm text-muted">{filtered.length} experiment(s)</span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title="No experiments found"
            description="Start by estimating cost for an uploaded dataset."
            action={<Link to="/estimate" className="btn btn-primary">Create Cost Estimate</Link>}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}></th>
                  <th>Experiment</th>
                  <th>Thresholds</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th>Predicted (ms)</th>
                  <th>Actual (ms)</th>
                  <th>Error</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((exp) => (
                  <tr key={exp.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(exp.id)}
                        onChange={() => toggleSelect(exp.id)}
                        aria-label={`Select experiment ${exp.id}`}
                      />
                    </td>
                    <td>
                      <div className="font-semibold">#{exp.id} {exp.name}</div>
                      <div className="text-xs text-muted">{exp.datasetName} (N={fmtInt(exp.totalTransactions)})</div>
                    </td>
                    <td className="mono text-xs">sup={exp.minSupport}<br />conf={exp.minConfidence}</td>
                    <td className="text-sm">{exp.selectedModel.replace(' Regressor', '')}</td>
                    <td><StatusBadge status={exp.status} /></td>
                    <td className="mono">{exp.prediction ? fmtNum(exp.prediction.predictedRuntimeMs, 2) : '—'}</td>
                    <td className="mono">{exp.aprioriResult ? fmtNum(exp.aprioriResult.actualRuntimeMs, 2) : '—'}</td>
                    <td>{exp.aprioriResult ? <ErrorBadge pct={exp.aprioriResult.runtimeErrorPct} /> : '—'}</td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        {exp.status === 'EXECUTED' ? (
                          <Link to={`/comparison/${exp.id}`} className="btn btn-secondary btn-sm"><Eye size={13} /> Compare</Link>
                        ) : (
                          <Link to={`/apriori?exp=${exp.id}`} className="btn btn-teal btn-sm"><PlayCircle size={13} /> Run</Link>
                        )}
                        <button className="btn btn-danger-outline btn-sm" onClick={() => setDeleteTarget(exp)} title="Delete experiment">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Multi-Experiment Comparison Modal */}
      {compareOpen && (
        <div className="modal-backdrop" onClick={() => setCompareOpen(false)}>
          <div className="modal-panel wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Compare Selected Experiments ({selectedExperiments.length})</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setCompareOpen(false)}><X size={16} /></button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Experiment</th>
                    <th>Support</th>
                    <th>Model</th>
                    <th>Pred Runtime</th>
                    <th>Actual Runtime</th>
                    <th>Actual Memory</th>
                    <th>Rules</th>
                    <th>Error %</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedExperiments.map((e) => (
                    <tr key={e.id}>
                      <td className="font-semibold">#{e.id} {e.name}</td>
                      <td className="mono">{e.minSupport}</td>
                      <td>{e.selectedModel.replace(' Regressor', '')}</td>
                      <td className="mono">{e.prediction ? `${fmtNum(e.prediction.predictedRuntimeMs, 2)} ms` : '—'}</td>
                      <td className="mono">{e.aprioriResult ? `${fmtNum(e.aprioriResult.actualRuntimeMs, 2)} ms` : '—'}</td>
                      <td className="mono">{e.aprioriResult ? `${fmtNum(e.aprioriResult.actualMemoryPeakMb, 4)} MB` : '—'}</td>
                      <td className="mono">{e.aprioriResult ? fmtInt(e.aprioriResult.totalRules) : '—'}</td>
                      <td>{e.aprioriResult ? <ErrorBadge pct={e.aprioriResult.runtimeErrorPct} /> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setCompareOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Experiment"
        message={`Remove experiment "#${deleteTarget?.id} ${deleteTarget?.name}" along with its prediction, Apriori metrics, and association rules?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </div>
  )
}
