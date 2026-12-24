import { useEffect, useState } from 'react'
import { Gauge, RefreshCw, AlertCircle, CheckCircle2, Info } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import api, { getErrorMessage, fmtNum } from '../api'
import { KpiCard, EmptyState, PageSkeleton, useToast } from '../components/UI'

const TARGET_LABELS = {
  runtime_ms: 'Execution Time (ms)',
  memory_peak_mb: 'Peak Memory (MB)',
  candidate_itemsets: 'Candidate Itemsets',
  frequent_itemsets: 'Frequent Itemsets',
}

export default function ModelEvaluationPage() {
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [training, setTraining] = useState(false)
  const [activeTarget, setActiveTarget] = useState('runtime_ms')
  const [error, setError] = useState('')
  const notify = useToast()

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/models/performance')
      setMeta(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleRetrain = async () => {
    setTraining(true)
    try {
      const { data } = await api.post('/models/train')
      setMeta(data.metadata)
      notify(`Models retrained (${data.metadata.model_version}) on ${data.metadata.total_samples} real experiments!`, 'success')
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setTraining(false)
    }
  }

  if (loading) return <PageSkeleton />

  const evals = meta?.evaluations || []
  const targetEvals = evals.filter((e) => e.target_name === activeTarget)
  const chartData = targetEvals.map((e) => ({
    model: e.model_name.replace(' Regressor', ''),
    MAE: e.mae,
    RMSE: e.rmse,
    R2: e.r2_score,
  }))

  const rfEval = targetEvals.find((e) => e.model_name === 'Random Forest Regressor') || targetEvals[0]
  const featImp = (rfEval?.feature_importance || []).slice(0, 7)

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">ML Model Evaluation & Benchmarks</h1>
          <p className="page-subtitle">
            Genuine regression metrics (MAE, RMSE, R²) computed on held-out unseen datasets from real <span className="mono">mlxtend</span> Apriori executions. Zero synthetic accuracy values.
          </p>
        </div>
        <button className="btn btn-primary" onClick={handleRetrain} disabled={training} id="retrain-models-btn">
          <RefreshCw size={15} className={training ? 'spinner' : ''} />
          {training ? 'Retraining...' : 'Retrain All Models'}
        </button>
      </div>

      {error && (
        <div className="alert alert-warning">
          <AlertCircle size={17} />
          <div>{error} Click <strong>Retrain All Models</strong> to train from the real benchmark dataset.</div>
        </div>
      )}

      {!meta ? (
        <div className="card">
          <EmptyState
            icon={Gauge}
            title="No trained model metadata found"
            description="Train the three regression models using genuine benchmark Apriori executions."
            action={<button className="btn btn-primary" onClick={handleRetrain} disabled={training}>Train Models</button>}
          />
        </div>
      ) : (
        <>
          <div className="grid-4">
            <KpiCard label="Total Real Experiments" value={meta.total_samples} foot={`${meta.dataset_count} unique datasets`} icon={CheckCircle2} tone="teal" />
            <KpiCard label="Train / Test Split" value={`${meta.train_samples} / ${meta.test_samples}`} foot="Held-out evaluation rows" icon={Gauge} tone="blue" />
            <KpiCard label="Model Version" value={meta.model_version?.slice(1, 9) || 'v1.0'} foot={meta.model_version} icon={Info} tone="slate" />
            <KpiCard label="Target Transform" value="log1p" foot="Metrics evaluated on original units" icon={Gauge} tone="amber" />
          </div>

          <div className="alert alert-info">
            <Info size={16} />
            <span className="text-sm">
              <strong>Data-Leakage Protection:</strong> Split strategy used is <span className="mono">{meta.split_strategy}</span>.
              Negative R² scores (when a single Decision Tree overfits unseen dataset sizes) are displayed honestly rather than hidden or fabricated.
            </span>
          </div>

          {/* Target Selector Tabs */}
          <div className="row-between row-wrap">
            <div className="step-tabs">
              {Object.entries(TARGET_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  className={`step-tab ${activeTarget === key ? 'active' : ''}`}
                  onClick={() => setActiveTarget(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Charts for active target */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">R² Score — {TARGET_LABELS[activeTarget]}</div>
                  <div className="card-desc">Higher is better (1.0 = exact prediction on unseen test datasets)</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="R2" name="R² Score" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">MAE & RMSE — {TARGET_LABELS[activeTarget]}</div>
                  <div className="card-desc">Lower is better (measured in original target units)</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="MAE" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="RMSE" fill="#d97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Feature Importance */}
          {featImp.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Feature Importance — {rfEval.model_name} ({TARGET_LABELS[activeTarget]})</div>
                  <div className="card-desc">Relative contribution of each input feature ({featImp[0]?.method})</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={270}>
                <BarChart data={featImp} layout="vertical" margin={{ left: 40, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="feature" width={160} tick={{ fontSize: 11.5 }} />
                  <Tooltip formatter={(v) => `${(Number(v) * 100).toFixed(1)}%`} />
                  <Bar dataKey="importance" name="Importance" fill="#2563eb" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Full Evaluation Metrics Table */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Complete Regression Evaluation Matrix</div>
                <div className="card-desc">All 3 models × 4 targets evaluated on unseen test datasets</div>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Target</th>
                    <th>R² Score</th>
                    <th>MAE</th>
                    <th>RMSE</th>
                    <th>Train / Test</th>
                  </tr>
                </thead>
                <tbody>
                  {evals.map((e, idx) => (
                    <tr key={idx}>
                      <td className="font-semibold">{e.model_name}</td>
                      <td><span className="badge badge-neutral mono">{e.target_name}</span></td>
                      <td className="mono font-bold" style={{ color: e.r2_score >= 0.7 ? '#059669' : e.r2_score >= 0.3 ? '#d97706' : '#dc2626' }}>
                        {fmtNum(e.r2_score, 4)}
                      </td>
                      <td className="mono">{fmtNum(e.mae, 4)}</td>
                      <td className="mono">{fmtNum(e.rmse, 4)}</td>
                      <td className="mono">{e.train_samples} / {e.test_samples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
