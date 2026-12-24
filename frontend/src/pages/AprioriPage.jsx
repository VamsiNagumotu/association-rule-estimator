import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  PlayCircle,
  GitCompareArrows,
  Search,
  ArrowUpDown,
  AlertCircle,
  Cpu,
  Clock,
  HardDrive,
  Sparkles,
} from 'lucide-react'
import api, { getErrorMessage, fmtNum, fmtInt } from '../api'
import { StatusBadge, KpiCard, EmptyState, PageSkeleton, useToast } from '../components/UI'

export default function AprioriPage() {
  const [searchParams] = useSearchParams()
  const notify = useToast()

  const [experiments, setExperiments] = useState([])
  const [selectedId, setSelectedId] = useState(searchParams.get('exp') || '')
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [executing, setExecuting] = useState(false)
  const [error, setError] = useState('')

  // Rules table state
  const [search, setSearch] = useState('')
  const [minLift, setMinLift] = useState('')
  const [sortBy, setSortBy] = useState('lift')
  const [sortDir, setSortDir] = useState('desc')

  const loadExperiments = async () => {
    try {
      const { data } = await api.get('/experiments')
      setExperiments(data)
      const paramExp = searchParams.get('exp')
      if (paramExp && data.some((e) => String(e.id) === paramExp)) {
        setSelectedId(paramExp)
      } else if (!selectedId && data.length > 0) {
        setSelectedId(String(data[0].id))
      }
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadExperiments() }, [])

  useEffect(() => {
    if (!selectedId) { setDetail(null); return }
    let active = true
    api.get(`/experiments/${selectedId}?includeRules=true`)
      .then((res) => { if (active) setDetail(res.data) })
      .catch((err) => { if (active) notify(getErrorMessage(err), 'error') })
    return () => { active = false }
  }, [selectedId])

  const handleRunApriori = async () => {
    if (!selectedId) return
    setError('')
    setExecuting(true)
    try {
      const { data } = await api.post('/apriori/execute', { experimentId: Number(selectedId) })
      setDetail(data)
      notify(`Apriori finished in ${fmtNum(data.aprioriResult.actualRuntimeMs, 2)} ms with ${data.aprioriResult.totalRules} rules!`, 'success')
      loadExperiments()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setExecuting(false)
    }
  }

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(col)
      setSortDir('desc')
    }
  }

  const filteredRules = useMemo(() => {
    const list = detail?.rules || []
    const q = search.trim().toLowerCase()
    const liftThreshold = minLift !== '' ? Number(minLift) : null
    return list
      .filter((r) => {
        if (q && !r.antecedents.toLowerCase().includes(q) && !r.consequents.toLowerCase().includes(q)) return false
        if (liftThreshold !== null && !Number.isNaN(liftThreshold) && r.lift < liftThreshold) return false
        return true
      })
      .sort((a, b) => {
        const av = a[sortBy] ?? 0
        const bv = b[sortBy] ?? 0
        if (typeof av === 'string') return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
        return sortDir === 'asc' ? av - bv : bv - av
      })
  }, [detail, search, minLift, sortBy, sortDir])

  if (loading) return <PageSkeleton />

  if (!experiments.length) {
    return (
      <div className="card">
        <EmptyState
          icon={Cpu}
          title="No experiments ready yet"
          description="Create an ML cost estimate first so you can compare predicted costs against the actual Apriori baseline."
          action={<Link to="/estimate" className="btn btn-primary">Go to Cost Estimation</Link>}
        />
      </div>
    )
  }

  const pred = detail?.prediction
  const ar = detail?.aprioriResult

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Apriori Execution Baseline</h1>
          <p className="page-subtitle">
            Execute the genuine Python <span className="mono">mlxtend.frequent_patterns.apriori</span> algorithm, measure true runtime & memory, and inspect discovered association rules.
          </p>
        </div>
        <div className="page-actions">
          <select
            className="select"
            style={{ minWidth: 260 }}
            value={selectedId}
            onChange={(e) => { setSelectedId(e.target.value); setError('') }}
            id="apriori-experiment-select"
          >
            {experiments.map((e) => (
              <option key={e.id} value={e.id}>
                #{e.id} {e.name} [{e.status}]
              </option>
            ))}
          </select>
          <button
            className="btn btn-teal"
            onClick={handleRunApriori}
            disabled={executing || !detail}
            id="run-apriori-btn"
          >
            {executing ? <span className="spinner" /> : <PlayCircle size={16} />}
            {executing ? 'Executing Apriori...' : ar ? 'Re-run Apriori' : 'Run Apriori Algorithm'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {detail && (
        <div className="card">
          <div className="row-between row-wrap">
            <div>
              <div className="row">
                <h2 style={{ fontSize: 17 }}>{detail.name}</h2>
                <StatusBadge status={detail.status} />
              </div>
              <div className="text-sm text-muted mt-8">
                Dataset: <strong>{detail.datasetName}</strong> (N={fmtInt(detail.totalTransactions)}, M={fmtInt(detail.uniqueItems)}) ·
                Min Support: <span className="mono">{detail.minSupport}</span> ·
                Min Confidence: <span className="mono">{detail.minConfidence}</span> ·
                Model: {detail.selectedModel}
              </div>
            </div>
            {ar && (
              <Link to={`/comparison/${detail.id}`} className="btn btn-primary">
                <GitCompareArrows size={15} /> View Estimated vs Actual
              </Link>
            )}
          </div>

          {pred && (
            <div className="compare-split mt-16" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
              <div className="compare-box predicted">
                <div className="compare-box-label">Predicted Runtime</div>
                <div className="compare-box-val" style={{ fontSize: 16 }}>{fmtNum(pred.predictedRuntimeMs, 2)} ms</div>
              </div>
              <div className="compare-box predicted">
                <div className="compare-box-label">Predicted Memory</div>
                <div className="compare-box-val" style={{ fontSize: 16 }}>{fmtNum(pred.predictedMemoryMb, 4)} MB</div>
              </div>
              <div className="compare-box predicted">
                <div className="compare-box-label">Predicted Candidates</div>
                <div className="compare-box-val" style={{ fontSize: 16 }}>{fmtInt(pred.predictedCandidates)}</div>
              </div>
              <div className="compare-box predicted">
                <div className="compare-box-label">Predicted Frequent</div>
                <div className="compare-box-val" style={{ fontSize: 16 }}>{fmtInt(pred.predictedFrequentItemsets)}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {ar ? (
        <>
          <div className="grid-4">
            <KpiCard label="Actual Runtime" value={`${fmtNum(ar.actualRuntimeMs, 2)} ms`} foot={`Encoding: ${fmtNum(ar.encodingRuntimeMs, 2)} ms`} icon={Clock} tone="teal" />
            <KpiCard label="Peak Memory (Heap)" value={`${fmtNum(ar.actualMemoryPeakMb, 4)} MB`} foot={`RSS delta: ${fmtNum(ar.actualMemoryDeltaMb, 4)} MB`} icon={HardDrive} tone="teal" />
            <KpiCard label="Candidates Evaluated" value={fmtInt(ar.actualCandidates)} foot={`Frequent itemsets: ${fmtInt(ar.actualFrequentItemsets)}`} icon={Cpu} tone="blue" />
            <KpiCard label="Association Rules" value={fmtInt(ar.totalRules)} foot={`Max itemset length: ${ar.maxItemsetLength}`} icon={Sparkles} tone="green" />
          </div>

          {ar.measurementNotes && (
            <div className="alert alert-teal">
              <Sparkles size={16} />
              <span className="text-sm">{ar.measurementNotes}</span>
            </div>
          )}

          {/* Association Rules Table */}
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Discovered Association Rules ({filteredRules.length} of {detail.rules?.length || 0})</div>
                <div className="card-desc">Search, filter by minimum lift, and click column headers to sort.</div>
              </div>
              <div className="row row-wrap">
                <div className="input-icon-wrap" style={{ width: 240 }}>
                  <input
                    className="input"
                    placeholder="Search items..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    id="rules-search-input"
                  />
                  <Search size={15} style={{ position: 'absolute', right: 10, color: '#94a3b8' }} />
                </div>
                <input
                  type="number"
                  step="0.1"
                  className="input mono"
                  style={{ width: 130 }}
                  placeholder="Min Lift"
                  value={minLift}
                  onChange={(e) => setMinLift(e.target.value)}
                />
              </div>
            </div>

            {filteredRules.length === 0 ? (
              <EmptyState
                icon={Sparkles}
                title="No association rules match"
                description={detail.rules?.length ? 'Try clearing your search or lowering the Min Lift filter.' : 'No rules met the minimum support and confidence thresholds.'}
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th className="th-sortable" onClick={() => toggleSort('antecedents')}>Antecedents <ArrowUpDown size={11} /></th>
                      <th className="th-sortable" onClick={() => toggleSort('consequents')}>Consequents <ArrowUpDown size={11} /></th>
                      <th className="th-sortable" onClick={() => toggleSort('support')}>Support <ArrowUpDown size={11} /></th>
                      <th className="th-sortable" onClick={() => toggleSort('confidence')}>Confidence <ArrowUpDown size={11} /></th>
                      <th className="th-sortable" onClick={() => toggleSort('lift')}>Lift <ArrowUpDown size={11} /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRules.slice(0, 150).map((r) => (
                      <tr key={r.id}>
                        <td><span className="font-semibold">{r.antecedents}</span></td>
                        <td><span className="badge badge-actual">{r.consequents}</span></td>
                        <td className="mono">{fmtNum(r.support, 4)}</td>
                        <td className="mono">{fmtNum(r.confidence * 100, 1)}%</td>
                        <td className="mono font-bold" style={{ color: r.lift >= 1.5 ? '#0d9488' : 'var(--text-primary)' }}>{fmtNum(r.lift, 3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="card">
          <EmptyState
            icon={PlayCircle}
            title="Apriori has not been executed for this experiment yet"
            description="Review the pre-execution ML estimate above, then click 'Run Apriori Algorithm' to measure real execution cost."
            action={
              <button className="btn btn-teal" onClick={handleRunApriori} disabled={executing}>
                <PlayCircle size={16} /> Run Apriori Algorithm
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
