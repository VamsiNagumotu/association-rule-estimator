import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileDown, FileText, FileSpreadsheet } from 'lucide-react'
import api, { downloadFile, getErrorMessage, fmtNum, fmtInt } from '../api'
import { StatusBadge, ErrorBadge, EmptyState, PageSkeleton, useToast } from '../components/UI'

export default function ReportsPage() {
  const [experiments, setExperiments] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const notify = useToast()

  useEffect(() => {
    api.get('/experiments')
      .then((res) => setExperiments(res.data))
      .catch((err) => notify(getErrorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [])

  const handleDownload = async (exp, format) => {
    setBusyId(`${exp.id}_${format}`)
    try {
      await downloadFile(`/reports/${exp.id}/${format}`, `apriori_experiment_${exp.id}_report.${format}`)
      notify(`Downloaded ${format.toUpperCase()} report for "${exp.name}".`, 'success')
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <PageSkeleton />

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Experiment Reports (PDF & CSV)</h1>
          <p className="page-subtitle">
            Generate structured academic reports containing project details, dataset characteristics, model configuration, predicted vs actual comparisons, percentage errors, and top association rules.
          </p>
        </div>
      </div>

      <div className="card">
        {experiments.length === 0 ? (
          <EmptyState
            icon={FileDown}
            title="No experiment reports available yet"
            description="Complete an experiment with prediction and Apriori execution to generate downloadable PDF and CSV reports."
            action={<Link to="/estimate" className="btn btn-primary">Create Experiment</Link>}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Experiment</th>
                  <th>Dataset</th>
                  <th>Status</th>
                  <th>Predicted</th>
                  <th>Actual</th>
                  <th>Runtime Error</th>
                  <th>Download Reports</th>
                </tr>
              </thead>
              <tbody>
                {experiments.map((exp) => (
                  <tr key={exp.id}>
                    <td>
                      <div className="font-semibold">#{exp.id} {exp.name}</div>
                      <div className="text-xs text-muted">{exp.selectedModel}</div>
                    </td>
                    <td>
                      <div>{exp.datasetName}</div>
                      <div className="text-xs text-muted">N={fmtInt(exp.totalTransactions)} · sup={exp.minSupport}</div>
                    </td>
                    <td><StatusBadge status={exp.status} /></td>
                    <td className="mono">{exp.prediction ? `${fmtNum(exp.prediction.predictedRuntimeMs, 2)} ms` : '—'}</td>
                    <td className="mono">{exp.aprioriResult ? `${fmtNum(exp.aprioriResult.actualRuntimeMs, 2)} ms` : '—'}</td>
                    <td>{exp.aprioriResult ? <ErrorBadge pct={exp.aprioriResult.runtimeErrorPct} /> : '—'}</td>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDownload(exp, 'pdf')}
                          disabled={busyId === `${exp.id}_pdf`}
                        >
                          <FileText size={13} /> PDF
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownload(exp, 'csv')}
                          disabled={busyId === `${exp.id}_csv`}
                        >
                          <FileSpreadsheet size={13} /> CSV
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
    </div>
  )
}
