import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  BarChart3,
  Cpu,
  Database,
  Hash,
  Layers,
  Grid3x3,
  Copy,
  AlertTriangle,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import api, { getErrorMessage, fmtNum, fmtInt } from '../api'
import { KpiCard, EmptyState, PageSkeleton, useToast } from '../components/UI'

export default function AnalysisPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const notify = useToast()
  const [datasets, setDatasets] = useState([])
  const [selectedId, setSelectedId] = useState(id || '')
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/datasets')
      .then((res) => {
        setDatasets(res.data)
        if (!id && res.data.length > 0) {
          setSelectedId(String(res.data[0].id))
        }
      })
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => { if (!id) setLoading(false) })
  }, [id])

  useEffect(() => {
    if (id) setSelectedId(id)
  }, [id])

  useEffect(() => {
    if (!selectedId) { setDetail(null); return }
    let active = true
    setLoading(true)
    api.get(`/datasets/${selectedId}`)
      .then((res) => { if (active) setDetail(res.data) })
      .catch((err) => { if (active) notify(getErrorMessage(err), 'error') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [selectedId])

  if (loading && !datasets.length) return <PageSkeleton />

  if (!datasets.length) {
    return (
      <div className="card">
        <EmptyState
          icon={Database}
          title="No datasets available for analysis"
          description="Upload a transactional CSV dataset first to extract statistical features and distributions."
          action={<Link to="/datasets" className="btn btn-primary">Upload Dataset</Link>}
        />
      </div>
    )
  }

  const f = detail?.features
  const itemFreq = (f?.itemFrequency || []).slice(0, 15)
  const lenDist = f?.lengthDistribution || []

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dataset Characterization</h1>
          <p className="page-subtitle">
            Statistical feature extraction powering our ML cost estimator. All metrics are computed mathematically from parsed transactions.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            style={{ minWidth: 230 }}
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value)
              navigate(`/analysis/${e.target.value}`, { replace: true })
            }}
            id="analysis-dataset-select"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.totalTransactions} tx)</option>
            ))}
          </select>
          {detail && (
            <Link to={`/estimate?datasetId=${detail.id}`} className="btn btn-primary">
              <Cpu size={15} /> Estimate Apriori Cost
            </Link>
          )}
        </div>
      </div>

      {loading || !f ? (
        <PageSkeleton />
      ) : (
        <>
          <div className="grid-4">
            <KpiCard label="Total Transactions (N)" value={fmtInt(f.totalTransactions)} foot={`Format: ${detail.formatType}`} icon={Database} tone="blue" />
            <KpiCard label="Unique Items (M)" value={fmtInt(f.uniqueItems)} foot={`${fmtInt(f.totalItemOccurrences)} total item occurrences`} icon={Hash} tone="teal" />
            <KpiCard label="Transaction Density" value={fmtNum(f.density, 5)} foot={`${fmtNum(f.density * 100, 2)}% matrix fill rate`} icon={Grid3x3} tone="amber" />
            <KpiCard label="Avg Transaction Length" value={fmtNum(f.avgTransactionLength, 2)} foot={`Min ${f.minTransactionLength} · Max ${f.maxTransactionLength} · Std ${fmtNum(f.stdTransactionLength, 2)}`} icon={Layers} tone="slate" />
          </div>

          {/* Exact Density Formula Breakdown */}
          <div className="card">
            <div className="row-between row-wrap">
              <div>
                <div className="card-title">Transaction Density Calculation</div>
                <div className="card-desc">Higher density increases candidate combinations and exponential Apriori runtime growth.</div>
              </div>
              <span className="badge badge-blue mono">Density = Occurrences / (N × M)</span>
            </div>
            <div className="formula-box mt-12">
              <span>
                Density = {fmtInt(f.totalItemOccurrences)} / ({fmtInt(f.totalTransactions)} × {fmtInt(f.uniqueItems)})
                = {fmtInt(f.totalItemOccurrences)} / {fmtInt(f.totalTransactions * f.uniqueItems)}
                = <strong>{fmtNum(f.density, 6)}</strong> ({fmtNum(f.density * 100, 2)}%)
              </span>
            </div>
            <div className="grid-2 mt-12" style={{ gap: 12 }}>
              <div className="row" style={{ background: 'var(--bg-subtle)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)' }}>
                <AlertTriangle size={15} color="#d97706" />
                <span className="text-sm">Missing / Blank cells detected: <strong className="mono">{f.missingValues}</strong></span>
              </div>
              <div className="row" style={{ background: 'var(--bg-subtle)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)' }}>
                <Copy size={15} color="#475569" />
                <span className="text-sm">Duplicate transactions detected: <strong className="mono">{f.duplicateTransactions}</strong></span>
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Top 15 Item Frequency Distribution</div>
                  <div className="card-desc">Number of transactions containing each item</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={330}>
                <BarChart data={itemFreq} layout="vertical" margin={{ left: 20, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="item" width={110} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val, name, props) => [`${val} tx (${(props.payload.support * 100).toFixed(1)}%)`, 'Count']} />
                  <Bar dataKey="count" fill="#1d4ed8" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Transaction Length Distribution</div>
                  <div className="card-desc">Histogram of items per transaction basket</div>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={330}>
                <BarChart data={lenDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="length" tick={{ fontSize: 12 }} label={{ value: 'Items per transaction', position: 'insideBottom', offset: -4, fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Transactions" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Complete Feature Extraction Matrix */}
          <div className="card">
            <div className="card-header">
              <div className="row">
                <BarChart3 size={17} color="#1d4ed8" />
                <div>
                  <div className="card-title">Extracted ML Feature Summary</div>
                  <div className="card-desc">Stored in MySQL table <span className="mono">dataset_features</span> and passed to the regression models</div>
                </div>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Feature Name</th>
                    <th>Measured Value</th>
                    <th>Used in ML Model?</th>
                    <th>Role in Cost Estimation</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Total Transactions (N)', fmtInt(f.totalTransactions), 'Yes', 'Linearly scales support-counting pass cost'],
                    ['Unique Items (M)', fmtInt(f.uniqueItems), 'Yes', 'Determines C₁ size and one-hot width'],
                    ['Average Transaction Length', fmtNum(f.avgTransactionLength, 4), 'Yes', 'Drives candidate overlap and combination growth'],
                    ['Maximum Transaction Length', fmtInt(f.maxTransactionLength), 'Yes', 'Bounds longest possible frequent itemset'],
                    ['Transaction Density', fmtNum(f.density, 6), 'Yes', 'Strongly predicts combinatorial explosion at low support'],
                    ['Minimum Transaction Length', fmtInt(f.minTransactionLength), 'Metadata', 'Indicates shortest valid basket size'],
                    ['Std Dev of Length', fmtNum(f.stdTransactionLength, 4), 'Metadata', 'Captures basket size heterogeneity'],
                    ['Total Item Occurrences', fmtInt(f.totalItemOccurrences), 'Metadata', 'Numerator of transaction density formula'],
                    ['Missing / Blank Values', fmtInt(f.missingValues), 'Quality', 'Data cleanliness check during preprocessing'],
                    ['Duplicate Transactions', fmtInt(f.duplicateTransactions), 'Quality', 'Identical sorted item-set occurrences'],
                  ].map(([feat, val, used, role]) => (
                    <tr key={feat}>
                      <td className="font-semibold">{feat}</td>
                      <td className="mono">{val}</td>
                      <td>
                        <span className={`badge ${used === 'Yes' ? 'badge-blue' : 'badge-neutral'}`}>{used}</span>
                      </td>
                      <td className="text-secondary">{role}</td>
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
