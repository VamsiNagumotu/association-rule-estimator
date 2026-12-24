import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Upload,
  FileSpreadsheet,
  Trash2,
  BarChart3,
  AlertCircle,
  CheckCircle2,
  Eye,
  Cpu,
} from 'lucide-react'
import api, { getErrorMessage, fmtBytes, fmtNum, fmtInt } from '../api'
import { StatusBadge, EmptyState, ConfirmModal, useToast } from '../components/UI'

const MAX_MB = 25

export default function DatasetsPage() {
  const [datasets, setDatasets] = useState([])
  const [loading, setLoading] = useState(true)
  const [dragActive, setDragActive] = useState(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [customName, setCustomName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [lastUploaded, setLastUploaded] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const fileInputRef = useRef(null)
  const notify = useToast()

  const loadDatasets = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/datasets')
      setDatasets(data)
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadDatasets() }, [])

  const validateAndSelect = (file) => {
    setUploadError('')
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv') && !file.name.toLowerCase().endsWith('.txt')) {
      setUploadError('Invalid file extension. Please select a .csv transactional dataset file.')
      return
    }
    if (file.size === 0) {
      setUploadError('The selected file is empty (0 bytes).')
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setUploadError(`File exceeds maximum allowed size of ${MAX_MB} MB.`)
      return
    }
    setSelectedFile(file)
    setCustomName(file.name.replace(/\.(csv|txt)$/i, ''))
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    const file = e.dataTransfer.files?.[0]
    validateAndSelect(file)
  }

  const handleUpload = async () => {
    if (!selectedFile) return
    setUploadError('')
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', selectedFile)
      if (customName.trim()) fd.append('name', customName.trim())
      const { data } = await api.post('/datasets/upload', fd)
      setLastUploaded(data)
      setSelectedFile(null)
      setCustomName('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      notify('Dataset uploaded, validated, and characterized!', 'success')
      await loadDatasets()
    } catch (err) {
      setUploadError(getErrorMessage(err, 'Failed to process CSV dataset.'))
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/datasets/${deleteTarget.id}`)
      notify('Dataset deleted.', 'success')
      setDeleteTarget(null)
      if (lastUploaded?.id === deleteTarget.id) setLastUploaded(null)
      await loadDatasets()
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const previewColumns = lastUploaded?.previewRows?.length
    ? Object.keys(lastUploaded.previewRows[0])
    : []

  return (
    <div className="stack-20">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dataset Upload & Management</h1>
          <p className="page-subtitle">
            Upload transactional CSV datasets. The Python ML service automatically detects the format, validates rows, detects duplicates and missing values, and extracts statistical features.
          </p>
        </div>
      </div>

      {/* Upload Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Upload Transactional CSV</div>
            <div className="card-desc">Supports Format 1 (TransactionID, Items), Format 2 (Item1, Item2, …), Long Format, and Binary 0/1 Matrix (max {MAX_MB} MB)</div>
          </div>
        </div>

        <div
          className={`dropzone ${dragActive ? 'drag-active' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          id="dataset-dropzone"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            style={{ display: 'none' }}
            onChange={(e) => validateAndSelect(e.target.files?.[0])}
            id="dataset-file-input"
          />
          <div className="dropzone-icon">
            <Upload size={22} />
          </div>
          {selectedFile ? (
            <>
              <div className="font-semibold" style={{ fontSize: 15 }}>{selectedFile.name}</div>
              <div className="text-sm text-muted mt-8">{fmtBytes(selectedFile.size)} · Ready to validate & analyze</div>
            </>
          ) : (
            <>
              <div className="font-semibold" style={{ fontSize: 15 }}>Drag and drop your CSV file here, or click to browse</div>
              <div className="text-sm text-muted mt-8">Example: <span className="mono">T001,&quot;Milk,Bread,Butter&quot;</span> or wide columns <span className="mono">Item1,Item2,Item3</span></div>
            </>
          )}
        </div>

        {selectedFile && (
          <div className="row row-wrap mt-16" style={{ gap: 12 }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <input
                className="input"
                placeholder="Dataset display name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                id="dataset-name-input"
              />
            </div>
            <button className="btn btn-primary" onClick={handleUpload} disabled={uploading} id="upload-submit-btn">
              {uploading ? <span className="spinner" /> : <Upload size={15} />}
              {uploading ? 'Validating & Analyzing...' : 'Upload & Analyze'}
            </button>
            <button className="btn btn-secondary" onClick={() => setSelectedFile(null)} disabled={uploading}>
              Clear
            </button>
          </div>
        )}

        {uploadError && (
          <div className="alert alert-danger mt-16">
            <AlertCircle size={17} />
            <div><strong>Validation error:</strong> {uploadError}</div>
          </div>
        )}

        <div className="grid-2 mt-16" style={{ gap: 12 }}>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 1 — TRANSACTION ID + ITEMS</span>
            <span>TransactionID,Items</span>
            <span>T001,&quot;Milk,Bread,Butter&quot;</span>
            <span>T002,&quot;Bread,Eggs&quot;</span>
          </div>
          <div className="formula-box">
            <span className="text-xs text-muted">FORMAT 2 — ONE TRANSACTION PER ROW</span>
            <span>Item1,Item2,Item3</span>
            <span>Milk,Bread,Butter</span>
            <span>Bread,Eggs,</span>
          </div>
        </div>
      </div>

      {/* Just Uploaded Preview */}
      {lastUploaded && (
        <div className="card">
          <div className="card-header">
            <div className="row">
              <CheckCircle2 size={18} color="#059669" />
              <div>
                <div className="card-title">{lastUploaded.name} — Validation Preview</div>
                <div className="card-desc">{lastUploaded.validationNotes}</div>
              </div>
            </div>
            <div className="row">
              <Link to={`/analysis/${lastUploaded.id}`} className="btn btn-secondary btn-sm">
                <BarChart3 size={14} /> Full Analysis
              </Link>
              <Link to={`/estimate?datasetId=${lastUploaded.id}`} className="btn btn-primary btn-sm">
                <Cpu size={14} /> Estimate Cost
              </Link>
            </div>
          </div>

          <div className="grid-4 mb-16">
            <div className="formula-box"><span className="text-xs text-muted">FORMAT</span><span style={{ fontSize: 12 }}>{lastUploaded.formatType}</span></div>
            <div className="formula-box"><span className="text-xs text-muted">TRANSACTIONS</span><span>{fmtInt(lastUploaded.totalTransactions)}</span></div>
            <div className="formula-box"><span className="text-xs text-muted">UNIQUE ITEMS</span><span>{fmtInt(lastUploaded.uniqueItems)}</span></div>
            <div className="formula-box"><span className="text-xs text-muted">MISSING / DUPLICATES</span><span>{lastUploaded.missingValues} / {lastUploaded.duplicateTransactions}</span></div>
          </div>

          {previewColumns.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    {previewColumns.map((col) => <th key={col}>{col}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {lastUploaded.previewRows.slice(0, 6).map((row, idx) => (
                    <tr key={idx}>
                      {previewColumns.map((col) => <td key={col}>{row[col] || <span className="text-muted">—</span>}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Saved Datasets Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Your Datasets ({datasets.length})</div>
            <div className="card-desc">Click Analysis to inspect item distributions or Estimate to run ML cost prediction</div>
          </div>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 180 }} />
        ) : datasets.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No datasets uploaded yet"
            description="Upload one of the CSV files from sample-datasets/ (such as supermarket_format1.csv or electronics_format2.csv) to begin."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Format</th>
                  <th>Transactions (N)</th>
                  <th>Unique Items (M)</th>
                  <th>Density</th>
                  <th>Size</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((ds) => (
                  <tr key={ds.id}>
                    <td>
                      <div className="font-semibold">{ds.name}</div>
                      <div className="text-xs text-muted">{ds.originalFilename}</div>
                    </td>
                    <td><span className="badge badge-neutral mono" style={{ fontSize: 10.5 }}>{ds.formatType}</span></td>
                    <td className="mono">{fmtInt(ds.totalTransactions)}</td>
                    <td className="mono">{fmtInt(ds.uniqueItems)}</td>
                    <td className="mono">{fmtNum(ds.density, 4)}</td>
                    <td className="mono">{fmtBytes(ds.fileSizeBytes)}</td>
                    <td><StatusBadge status={ds.status} /></td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <Link to={`/analysis/${ds.id}`} className="btn btn-secondary btn-sm" title="Dataset Analysis">
                          <Eye size={13} /> Analyze
                        </Link>
                        <Link to={`/estimate?datasetId=${ds.id}`} className="btn btn-primary btn-sm" title="Cost Estimation">
                          <Cpu size={13} /> Estimate
                        </Link>
                        <button
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setDeleteTarget(ds)}
                          title="Delete dataset"
                        >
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

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Dataset"
        message={`Deleting "${deleteTarget?.name}" will also remove all associated experiments, predictions, and Apriori results. This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </div>
  )
}
