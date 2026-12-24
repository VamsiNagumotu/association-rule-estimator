import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  GitCompareArrows,
  FileDown,
  AlertCircle,
  PlayCircle,
  Cpu,
  CheckCircle2,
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
  LineChart,
  Line,
} from 'recharts'
import api, { getErrorMessage, downloadFile, fmtNum, fmtInt } from '../api'
import { ErrorBadge, EmptyState, PageSkeleton, useToast } from '../components/UI'

export default function ComparisonPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const notify = useToast()

  const [experiments, setExperiments] = useState([])
  const [selectedId, setSelectedId] = useState(id || '')
  const [evalData, setEvalData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/experiments')
      .then((res) => {
        const executed = res.data.filter((e) => e.status === 'EXECUTED')
        setExperiments(executed)
        if (!id && executed.length > 0) {
          setSelectedId(String(executed[0].id))
        }
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => { if (!id) setLoading(false) })
  }, [id])

  useEffect(() => {
    if (id) setSelectedId(id)
  }, [id])

  useEffect(() => {
    if (!selectedId) { setEvalData(null); return }
    let active = true
    setLoading(true)
    api.get(`/evaluation/${selectedId}`)
      .then((res) => { if (active) setEvalData(res.data) })
      .catch((err) => { if (active) notify(getErrorMessage(err), 'error') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [selectedId])

  if (loading && !experiments.length) return <PageSkeleton />

  if (!experiments.length && !evalData) {
    return (
      <div className="card">
        <EmptyState
          icon={GitCompareArrows}
          title="No completed experiments to compare"
          description="Run both ML Cost Estimation and Actual Apriori Execution on at least one dataset to see Estimated vs Actual validation."
          action={
            <div className="row">
              <Link to="/estimate" className="btn btn-primary"><Cpu size={15} /> Cost Estimation</Link>
              <Link to="/apriori" className="btn btn-teal"><PlayCircle size={15} /> Apriori Execution</Link>
            </div>
          }
        />
      </div>
    )
  }

  const exp = evalData?.experiment
  const pred = exp?.prediction
  const ar = exp?.aprioriResult
  const cmp = evalData?.comparison

  const runtimeChart = pred && ar ? [{ name: 'Runtime (ms)', Predicted: pred.predictedRuntimeMs, Actual: ar.actualRuntimeMs }] : []
  const memoryChart = pred && ar ? [{ name: 'Peak Memory (MB)', Predicted: pred.predictedMemoryMb, Actual: ar.actualMemoryPeakMb }] : []
  const errorChart = cmp
    ? [
        { metric: 'Runtime', errorPct: cmp.runtime?.error_pct ?? 0 },
        { metric: 'Memory', errorPct: cmp.memory?.error_pct ?? 0 },
        { metric: 'Candidates', errorPct: cmp.candidates?.error_pct ?? 0 },
        { metric: 'Frequent', errorPct: cmp.frequent_itemsets?.error_pct ?? 0 },
      ]
    : []

  const modelCompChart = pred?.allModelsPredictions && ar
    ? Object.entries(pred.allModelsPredictions).map(([model, vals]) => ({
        model: model.replace(' Regressor', ''),
        Predicted: vals.runtime_ms,
        Actual: ar.actualRuntimeMs,
      }))
    : []

  const sizeTrend = experiments
    .filter((e) => e.aprioriResult)
    .map((e) => ({
      name: `#${e.id}`,
      transactions: e.totalTransactions,
      actualMs: e.aprioriResult.actualRuntimeMs,
      predictedMs: e.prediction?.predictedRuntimeMs ?? null,
    }))
    .sort((a, b) => a.transactions - b.transactions)

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Estimated vs Actual Comparison</h1>
          <p className="page-subtitle">
            Core research validation comparing pre-execution ML estimates against genuine measured Apriori baseline results.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            style={{ minWidth: 250 }}
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value)
              navigate(`/comparison/${e.target.value}`, { replace: true })
            }}
            id="comparison-exp-select"
          >
            {experiments.map((e) => (
              <option key={e.id} value={e.id}>#{e.id} {e.name}</option>
            ))}
          </select>
          {exp && (
            <>
              <button
                className="btn btn-secondary"
                onClick={() => downloadFile(`/reports/${exp.id}/csv`, `experiment_${exp.id}.csv`).catch((e) => notify(getErrorMessage(e), 'error'))}
              >
                <FileDown size={15} /> CSV
              </button>
              <button
                className="btn btn-primary"
                onClick={() => downloadFile(`/reports/${exp.id}/pdf`, `experiment_${exp.id}.pdf`).catch((e) => notify(getErrorMessage(e), 'error'))}
              >
                <FileDown size={15} /> PDF Report
              </button>
            </>
          )}
        </div>
      </div>

      {loading || !exp ? (
        <PageSkeleton />
      ) : !pred || !ar ? (
        <div className="alert alert-warning">
          <AlertCircle size={17} />
          <span>This experiment is missing either a pre-execution prediction or an actual Apriori execution result.</span>
        </div>
      ) : (
        <>
          {/* Summary Banner */}
          <div className="card">
            <div className="row-between row-wrap">
              <div>
                <div className="row">
                  <CheckCircle2 size={18} color="#0d9488" />
                  <h2 style={{ fontSize: 17 }}>{exp.name}</h2>
                </div>
                <div className="text-sm text-muted mt-8">
                  Dataset: <strong>{exp.datasetName}</strong> (N={fmtInt(exp.totalTransactions)}, M={fmtInt(exp.uniqueItems)}, d={fmtNum(exp.density, 4)}) ·
                  min_support=<span className="mono">{exp.minSupport}</span> ·
                  min_confidence=<span className="mono">{exp.minConfidence}</span> ·
                  Model: <strong>{pred.modelName}</strong>
                </div>
              </div>
              <div className="row">
                <span className="badge badge-predicted">ML Predicted</span>
                <span className="badge badge-actual">Apriori Actual</span>
              </div>
            </div>
            {cmp?.interpretation && (
              <div className="alert alert-info mt-16">
                <GitCompareArrows size={16} />
                <span><strong>Performance Interpretation:</strong> {cmp.interpretation}</span>
              </div>
            )}
          </div>

          {/* 4 Side-by-Side Metric Cards */}
          <div className="grid-2">
            {[
              { title: 'Execution Time', unit: 'ms', p: pred.predictedRuntimeMs, a: ar.actualRuntimeMs, err: cmp?.runtime?.error_pct, dec: 3 },
              { title: 'Peak Memory Consumption', unit: 'MB', p: pred.predictedMemoryMb, a: ar.actualMemoryPeakMb, err: cmp?.memory?.error_pct, dec: 5 },
              { title: 'Candidate Itemsets', unit: 'itemsets', p: pred.predictedCandidates, a: ar.actualCandidates, err: cmp?.candidates?.error_pct, dec: 0 },
              { title: 'Frequent Itemsets', unit: 'itemsets', p: pred.predictedFrequentItemsets, a: ar.actualFrequentItemsets, err: cmp?.frequent_itemsets?.error_pct, dec: 0 },
            ].map((m) => (
              <div key={m.title} className="card">
                <div className="row-between mb-12">
                  <div className="card-title">{m.title}</div>
                  <ErrorBadge pct={m.err} />
                </div>
                <div className="compare-split">
                  <div className="compare-box predicted">
                    <div className="compare-box-label">Predicted (ML)</div>
                    <div className="compare-box-val">{fmtNum(m.p, m.dec)} <span className="text-xs text-muted">{m.unit}</span></div>
                  </div>
                  <div className="compare-box actual">
                    <div className="compare-box-label">Actual (Apriori)</div>
                    <div className="compare-box-val">{fmtNum(m.a, m.dec)} <span className="text-xs text-muted">{m.unit}</span></div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Formula note */}
          <div className="formula-box">
            <span className="text-xs text-muted">PERCENTAGE ERROR FORMULA (ZERO-SAFE)</span>
            <span>Error (%) = |Actual − Predicted| / Actual × 100 &nbsp;&nbsp;(if Actual = 0 and Predicted ≠ 0, reported as N/A to prevent division by zero)</span>
          </div>

          {/* Charts Row 1 */}
          <div className="grid-2">
            <div className="card">
              <div className="card-title mb-12">1. Predicted vs Actual Runtime (ms)</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={runtimeChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" />
                  <YAxis unit=" ms" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Predicted" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-title mb-12">2. Predicted vs Actual Memory (MB)</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={memoryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" />
                  <YAxis unit=" MB" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Predicted" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid-2">
            <div className="card">
              <div className="card-title mb-12">3. Prediction Error (%) by Metric</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={errorChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
                  <YAxis unit="%" tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => `${Number(v).toFixed(2)}%`} />
                  <Bar dataKey="errorPct" name="Percentage Error (%)" fill="#d97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-title mb-12">4. All 3 ML Models vs Actual Runtime</div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={modelCompChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                  <YAxis unit=" ms" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Predicted" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 5: Dataset Size vs Runtime across executed experiments */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">5. Dataset Size vs Execution Time (Across Executed Experiments)</div>
                <div className="card-desc">Scaling trend across all your stored Apriori runs</div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={sizeTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="transactions" tick={{ fontSize: 12 }} />
                <YAxis unit=" ms" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="actualMs" name="Actual Runtime (ms)" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="predictedMs" name="Predicted Runtime (ms)" stroke="#2563eb" strokeDasharray="5 5" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
