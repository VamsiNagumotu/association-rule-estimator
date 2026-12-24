import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Database,
  FlaskConical,
  Target,
  Clock,
  Upload,
  Cpu,
  GitCompareArrows,
  ArrowRight,
  AlertCircle,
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
import api, { getErrorMessage, fmtNum } from '../api'
import { KpiCard, StatusBadge, ErrorBadge, EmptyState, PageSkeleton } from '../components/UI'

export default function DashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/dashboard')
      .then((res) => { if (active) setData(res.data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  if (loading) return <PageSkeleton />

  if (error) {
    return (
      <div className="alert alert-danger">
        <AlertCircle size={17} />
        <span>{error}</span>
      </div>
    )
  }

  const summary = data?.summary || {}
  const modelPerf = data?.modelPerformance
  const runtimeEvals = (modelPerf?.evaluations || [])
    .filter((e) => e.target_name === 'runtime_ms')
    .map((e) => ({
      model: e.model_name.replace(' Regressor', ''),
      r2: e.r2_score,
      mae: e.mae,
      rmse: e.rmse,
    }))

  const hasExperiments = (data?.sizeVsTimeChart || []).length > 0

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Research Analytics Dashboard</h1>
          <p className="page-subtitle">
            Live metrics aggregated directly from your stored datasets, ML predictions, and Apriori executions in MySQL.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/datasets" className="btn btn-secondary">
            <Upload size={15} /> Upload Dataset
          </Link>
          <Link to="/estimate" className="btn btn-primary">
            <Cpu size={15} /> New Cost Estimate
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid-4">
        <KpiCard
          label="Datasets Analyzed"
          value={summary.totalDatasets ?? 0}
          foot="Stored CSV datasets with extracted features"
          icon={Database}
          tone="blue"
        />
        <KpiCard
          label="Experiments Executed"
          value={`${summary.executedExperiments ?? 0} / ${summary.totalExperiments ?? 0}`}
          foot="Apriori completed vs total created"
          icon={FlaskConical}
          tone="teal"
        />
        <KpiCard
          label="Avg Runtime Error"
          value={summary.avgPredictionErrorPct !== null && summary.avgPredictionErrorPct !== undefined ? `${fmtNum(summary.avgPredictionErrorPct, 1)}%` : '—'}
          foot="|Actual − Predicted| / Actual × 100"
          icon={Target}
          tone="amber"
        />
        <KpiCard
          label="Avg Execution Time"
          value={summary.avgExecutionTimeMs !== null && summary.avgExecutionTimeMs !== undefined ? `${fmtNum(summary.avgExecutionTimeMs, 2)} ms` : '—'}
          foot="Measured Apriori + rule generation time"
          icon={Clock}
          tone="slate"
        />
      </div>

      {/* Quick Actions Banner when new user has no records */}
      {summary.totalDatasets === 0 && (
        <div className="alert alert-info">
          <Upload size={17} />
          <div>
            <strong>Get started in 3 steps:</strong> First upload a transactional CSV dataset (or load a sample dataset from the Datasets page), then run ML Cost Estimation, and finally execute Apriori to compare estimated vs actual results!
          </div>
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Dataset Size vs Execution Time</div>
              <div className="card-desc">Actual measured Apriori runtime (ms) across transaction counts</div>
            </div>
            <span className="badge badge-actual">Actual</span>
          </div>
          {hasExperiments ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data.sizeVsTimeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="transactions" tick={{ fontSize: 12 }} name="Transactions" />
                <YAxis tick={{ fontSize: 12 }} unit=" ms" />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="actualRuntimeMs" name="Actual Runtime (ms)" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="predictedRuntimeMs" name="Predicted Runtime (ms)" stroke="#2563eb" strokeDasharray="5 5" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={Clock} title="No execution data yet" description="Execute at least one Apriori experiment to plot runtime scaling." />
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Predicted vs Actual Runtime</div>
              <div className="card-desc">Pre-execution ML estimates compared to measured Apriori time</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className="badge badge-predicted">Predicted</span>
              <span className="badge badge-actual">Actual</span>
            </div>
          </div>
          {(data?.predictedVsActualChart || []).length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.predictedVsActualChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" ms" />
                <Tooltip />
                <Legend />
                <Bar dataKey="predicted" name="Predicted (ms)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual (ms)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={GitCompareArrows} title="No comparisons yet" description="Run both Prediction and Apriori Execution on an experiment." />
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Peak Memory Consumption Comparison</div>
              <div className="card-desc">ML estimated vs tracemalloc measured peak heap memory (MB)</div>
            </div>
          </div>
          {(data?.memoryComparisonChart || []).length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={data.memoryComparisonChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" MB" />
                <Tooltip />
                <Legend />
                <Bar dataKey="predictedMb" name="Predicted (MB)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actualMb" name="Actual (MB)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={Database} title="No memory measurements yet" description="Memory profiles appear after running Apriori experiments." />
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">ML Model Performance (Runtime Target)</div>
              <div className="card-desc">
                {modelPerf
                  ? `Evaluated on ${modelPerf.test_samples} unseen test rows (${modelPerf.split_strategy})`
                  : 'Train ML models to view test-set evaluation metrics'}
              </div>
            </div>
            <Link to="/models" className="btn btn-ghost btn-sm">Details <ArrowRight size={13} /></Link>
          </div>
          {runtimeEvals.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={runtimeEvals}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="r2" name="R² Score" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mae" name="MAE (ms)" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={Cpu} title="Models not yet evaluated" description="Visit Model Evaluation to inspect or train regression models." />
          )}
        </div>
      </div>

      {/* Recent Experiments + Dataset Stats */}
      <div className="grid-asymmetric">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Recent Experiments</div>
              <div className="card-desc">Latest prediction and Apriori execution records</div>
            </div>
            <Link to="/experiments" className="btn btn-ghost btn-sm">View all <ArrowRight size={13} /></Link>
          </div>
          {(data?.recentExperiments || []).length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Experiment</th>
                    <th>Status</th>
                    <th>Predicted</th>
                    <th>Actual</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentExperiments.map((exp) => (
                    <tr key={exp.id}>
                      <td>
                        <Link to={exp.status === 'EXECUTED' ? `/comparison/${exp.id}` : `/apriori?exp=${exp.id}`} className="font-semibold">
                          {exp.name}
                        </Link>
                        <div className="text-xs text-muted">{exp.datasetName} · sup={exp.minSupport}</div>
                      </td>
                      <td><StatusBadge status={exp.status} /></td>
                      <td className="mono">{exp.prediction ? `${fmtNum(exp.prediction.predictedRuntimeMs, 2)} ms` : '—'}</td>
                      <td className="mono">{exp.aprioriResult ? `${fmtNum(exp.aprioriResult.actualRuntimeMs, 2)} ms` : '—'}</td>
                      <td>{exp.aprioriResult ? <ErrorBadge pct={exp.aprioriResult.runtimeErrorPct} /> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={FlaskConical}
              title="No experiments yet"
              description="Create your first cost estimate to populate this table."
              action={<Link to="/estimate" className="btn btn-primary btn-sm">Start Cost Estimation</Link>}
            />
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Dataset Statistics</div>
              <div className="card-desc">Uploaded datasets summary</div>
            </div>
            <Link to="/datasets" className="btn btn-ghost btn-sm">Manage <ArrowRight size={13} /></Link>
          </div>
          {(data?.datasetStats || []).length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Dataset</th>
                    <th>N</th>
                    <th>M</th>
                    <th>Density</th>
                  </tr>
                </thead>
                <tbody>
                  {data.datasetStats.slice(0, 6).map((ds) => (
                    <tr key={ds.id}>
                      <td>
                        <Link to={`/analysis/${ds.id}`} className="font-semibold">{ds.name}</Link>
                        <div className="text-xs text-muted">{ds.formatType}</div>
                      </td>
                      <td className="mono">{ds.transactions}</td>
                      <td className="mono">{ds.uniqueItems}</td>
                      <td className="mono">{fmtNum(ds.density, 4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Database}
              title="No datasets uploaded"
              description="Upload a transactional CSV to inspect characteristics."
              action={<Link to="/datasets" className="btn btn-secondary btn-sm">Upload CSV</Link>}
            />
          )}
        </div>
      </div>
    </div>
  )
}
