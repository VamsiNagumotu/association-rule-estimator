import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Cpu,
  PlayCircle,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Database,
  ShieldCheck,
} from 'lucide-react'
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
import api, { getErrorMessage, fmtNum, fmtInt } from '../api'
import { EmptyState, PageSkeleton, useToast } from '../components/UI'

const MODELS = [
  { name: 'Random Forest Regressor', desc: 'Ensemble of decision trees; robust on nonlinear density/support scaling.' },
  { name: 'Linear Regression', desc: 'Standardized log-linear baseline; fast and interpretable across transaction counts.' },
  { name: 'Decision Tree Regressor', desc: 'Single regression tree; interpretable split rules, may vary on unseen datasets.' },
]

export default function CostEstimationPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const notify = useToast()

  const [datasets, setDatasets] = useState([])
  const [loading, setLoading] = useState(true)
  const [datasetId, setDatasetId] = useState(searchParams.get('datasetId') || '')
  const [expName, setExpName] = useState('')
  const [minSupport, setMinSupport] = useState(0.10)
  const [minConfidence, setMinConfidence] = useState(0.60)
  const [selectedModel, setSelectedModel] = useState('Random Forest Regressor')
  const [predicting, setPredicting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    api.get('/datasets')
      .then((res) => {
        setDatasets(res.data)
        const paramId = searchParams.get('datasetId')
        if (paramId && res.data.some((d) => String(d.id) === paramId)) {
          setDatasetId(paramId)
        } else if (res.data.length > 0) {
          setDatasetId(String(res.data[0].id))
        }
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [])

  const selectedDataset = datasets.find((d) => String(d.id) === String(datasetId))

  const handlePredict = async (e) => {
    e.preventDefault()
    setError('')
    const sup = Number(minSupport)
    const conf = Number(minConfidence)
    if (!datasetId) {
      setError('Please select a dataset.')
      return
    }
    if (Number.isNaN(sup) || sup < 0.001 || sup > 1) {
      setError('Minimum Support must be between 0.001 and 1.0.')
      return
    }
    if (Number.isNaN(conf) || conf < 0.01 || conf > 1) {
      setError('Minimum Confidence must be between 0.01 and 1.0.')
      return
    }
    setPredicting(true)
    try {
      const { data } = await api.post('/predictions', {
        datasetId: Number(datasetId),
        name: expName.trim() || undefined,
        minSupport: sup,
        minConfidence: conf,
        selectedModel,
      })
      setResult(data)
      notify('ML cost prediction generated (Apriori was NOT executed)!', 'success')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPredicting(false)
    }
  }

  if (loading) return <PageSkeleton />

  if (!datasets.length) {
    return (
      <div className="card">
        <EmptyState
          icon={Database}
          title="Upload a dataset first"
          description="You need at least one characterized dataset before running ML cost estimation."
          action={<Link to="/datasets" className="btn btn-primary">Go to Datasets</Link>}
        />
      </div>
    )
  }

  const pred = result?.prediction
  const allModelsData = pred?.allModelsPredictions
    ? Object.entries(pred.allModelsPredictions).map(([model, vals]) => ({
        model: model.replace(' Regressor', ''),
        runtime_ms: vals.runtime_ms,
        candidates: vals.candidate_itemsets,
        frequent: vals.frequent_itemsets,
        memory: vals.memory_peak_mb,
      }))
    : []

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">ML Cost Estimation (Pre-Execution)</h1>
          <p className="page-subtitle">
            Configure Apriori thresholds and choose a trained regression model to estimate computational cost <strong>before</strong> running the Apriori algorithm.
          </p>
        </div>
        <span className="badge badge-predicted">Prediction Stage Only · Apriori NOT Executed</span>
      </div>

      <div className="grid-asymmetric">
        {/* Config Form */}
        <form onSubmit={handlePredict} className="card stack-16">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <div className="card-title">Experiment Configuration</div>
              <div className="card-desc">All 7 features are fed directly to the saved ML regression pipelines.</div>
            </div>
          </div>

          {error && (
            <div className="alert alert-danger">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="est-dataset">Transactional Dataset</label>
            <select
              id="est-dataset"
              className="select"
              value={datasetId}
              onChange={(e) => { setDatasetId(e.target.value); setResult(null) }}
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} (N={d.totalTransactions}, M={d.uniqueItems}, d={Number(d.density || 0).toFixed(3)})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="est-name">Experiment Name <span className="text-xs text-muted">(optional)</span></label>
            <input
              id="est-name"
              className="input"
              placeholder="e.g., Supermarket Low-Support Test"
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
            />
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="est-sup">
                Minimum Support
                <span className="mono text-xs" style={{ color: 'var(--primary)' }}>{(minSupport * 100).toFixed(1)}%</span>
              </label>
              <input
                id="est-sup"
                type="number"
                step="any"
                min="0.001"
                max="1"
                className="input mono"
                value={minSupport}
                onChange={(e) => setMinSupport(Number(e.target.value))}
              />
              <input
                type="range"
                min="0.005"
                max="0.5"
                step="0.005"
                value={Math.min(0.5, Math.max(0.005, minSupport))}
                onChange={(e) => setMinSupport(Number(e.target.value))}
              />
              <span className="form-hint">Lower support → more frequent itemsets & higher cost</span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="est-conf">
                Minimum Confidence
                <span className="mono text-xs" style={{ color: 'var(--primary)' }}>{(minConfidence * 100).toFixed(0)}%</span>
              </label>
              <input
                id="est-conf"
                type="number"
                step="any"
                min="0.01"
                max="1"
                className="input mono"
                value={minConfidence}
                onChange={(e) => setMinConfidence(Number(e.target.value))}
              />
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={Math.min(1, Math.max(0.1, minConfidence))}
                onChange={(e) => setMinConfidence(Number(e.target.value))}
              />
              <span className="form-hint">Controls association rule pruning strength</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Select Machine Learning Model</label>
            <div className="stack-16" style={{ gap: 8 }}>
              {MODELS.map((m) => (
                <label
                  key={m.name}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '11px 13px',
                    borderRadius: 10,
                    border: `1.5px solid ${selectedModel === m.name ? 'var(--primary)' : 'var(--border)'}`,
                    background: selectedModel === m.name ? 'var(--primary-soft)' : 'var(--bg-surface)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="ml-model"
                    checked={selectedModel === m.name}
                    onChange={() => setSelectedModel(m.name)}
                    style={{ marginTop: 3 }}
                  />
                  <div>
                    <div className="font-semibold" style={{ fontSize: 13.5 }}>{m.name}</div>
                    <div className="text-xs text-secondary">{m.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={predicting} id="generate-prediction-btn">
            {predicting ? <span className="spinner" /> : <Cpu size={17} />}
            {predicting ? 'Running ML Inference...' : 'Predict Computational Cost'}
          </button>
        </form>

        {/* Dataset Feature Snapshot */}
        <div className="stack-16">
          <div className="card">
            <div className="card-title mb-12">Selected Dataset Feature Snapshot</div>
            {selectedDataset ? (
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="formula-box"><span className="text-xs text-muted">TRANSACTIONS (N)</span><span>{fmtInt(selectedDataset.totalTransactions)}</span></div>
                <div className="formula-box"><span className="text-xs text-muted">UNIQUE ITEMS (M)</span><span>{fmtInt(selectedDataset.uniqueItems)}</span></div>
                <div className="formula-box"><span className="text-xs text-muted">AVG LENGTH</span><span>{fmtNum(selectedDataset.avgTransactionLength, 2)}</span></div>
                <div className="formula-box"><span className="text-xs text-muted">DENSITY</span><span>{fmtNum(selectedDataset.density, 5)}</span></div>
              </div>
            ) : (
              <p className="text-muted text-sm">Select a dataset to view extracted features.</p>
            )}
          </div>

          <div className="alert alert-info">
            <ShieldCheck size={17} />
            <div>
              <strong>Academic Integrity Guarantee:</strong> Clicking <em>Predict Computational Cost</em> runs only the saved scikit-learn regression models. Apriori is <strong>never</strong> executed silently during this step.
            </div>
          </div>

          {pred && (
            <div className="card" style={{ borderColor: 'var(--predicted-border)', borderStyle: 'dashed', borderWidth: 1.5 }}>
              <div className="row-between mb-12">
                <div className="row">
                  <CheckCircle2 size={18} color="#2563eb" />
                  <div className="card-title">Estimated Cost Ready</div>
                </div>
                <span className="badge badge-predicted">{pred.modelName}</span>
              </div>

              {pred.warningMessage && (
                <div className="alert alert-warning mb-12">
                  <AlertTriangle size={15} />
                  <span className="text-xs">{pred.warningMessage}</span>
                </div>
              )}

              <div className="grid-2" style={{ gap: 10 }}>
                <div className="compare-box predicted">
                  <div className="compare-box-label">Predicted Runtime</div>
                  <div className="compare-box-val">{fmtNum(pred.predictedRuntimeMs, 2)} ms</div>
                </div>
                <div className="compare-box predicted">
                  <div className="compare-box-label">Predicted Memory</div>
                  <div className="compare-box-val">{fmtNum(pred.predictedMemoryMb, 4)} MB</div>
                </div>
                <div className="compare-box predicted">
                  <div className="compare-box-label">Candidate Itemsets</div>
                  <div className="compare-box-val">{fmtInt(pred.predictedCandidates)}</div>
                </div>
                <div className="compare-box predicted">
                  <div className="compare-box-label">Frequent Itemsets</div>
                  <div className="compare-box-val">{fmtInt(pred.predictedFrequentItemsets)}</div>
                </div>
              </div>

              <div className="text-xs text-muted mt-12">
                Model version: <span className="mono">{pred.modelVersion}</span> · Trained on {pred.trainingSamplesUsed} real Apriori benchmark runs.
              </div>

              <button
                className="btn btn-teal btn-lg w-full mt-16"
                onClick={() => navigate(`/apriori?exp=${result.id}`)}
                id="proceed-to-apriori-btn"
              >
                <PlayCircle size={17} /> Proceed to Actual Apriori Execution
              </button>
            </div>
          )}
        </div>
      </div>

      {/* All 3 Models Side-by-Side Comparison */}
      {allModelsData.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Multi-Model Pre-Execution Forecast Comparison</div>
              <div className="card-desc">Comparing what each regression model predicts for this exact dataset & threshold configuration</div>
            </div>
          </div>
          <div className="grid-2">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={allModelsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" ms" />
                <Tooltip />
                <Legend />
                <Bar dataKey="runtime_ms" name="Predicted Runtime (ms)" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={allModelsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="candidates" name="Predicted Candidates" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="frequent" name="Predicted Frequent" fill="#60a5fa" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
