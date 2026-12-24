import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Cpu,
  PlayCircle,
  GitCompareArrows,
  ShieldCheck,
  Database,
  FileDown,
  Layers,
  CheckCircle2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const PIPELINE = [
  {
    num: 'STAGE 01',
    title: 'Dataset Characterization',
    desc: 'Upload transactional CSV files in multiple formats and extract statistical features including exact transaction density, length distributions, duplicates, and missing values.',
    icon: BarChart3,
    color: '#1d4ed8',
  },
  {
    num: 'STAGE 02',
    title: 'ML Cost Estimation',
    desc: 'Predict runtime, peak memory, candidate itemsets, and frequent itemsets using Linear Regression, Decision Tree, and Random Forest before running Apriori.',
    icon: Cpu,
    color: '#2563eb',
  },
  {
    num: 'STAGE 03',
    title: 'Apriori Execution',
    desc: 'Execute the genuine mlxtend Apriori algorithm with real wall-clock timing, tracemalloc/psutil memory monitoring, and exact prefix-join candidate counting.',
    icon: PlayCircle,
    color: '#0d9488',
  },
  {
    num: 'STAGE 04',
    title: 'Estimated vs Actual Validation',
    desc: 'Compare ML predictions side-by-side against actual baseline measurements with percentage error analysis, interactive charts, and downloadable PDF/CSV reports.',
    icon: GitCompareArrows,
    color: '#059669',
  },
]

const STACK = [
  { layer: 'Frontend', tech: 'React 18 · Vite · Recharts · Vanilla CSS', desc: 'Responsive ML analytics workspace' },
  { layer: 'Backend', tech: 'Java 21 · Spring Boot 3.4 · JPA · JWT', desc: 'REST orchestration, security & PDF reports' },
  { layer: 'ML Service', tech: 'Python · FastAPI · Scikit-learn · mlxtend · psutil', desc: 'Feature extraction, regression & Apriori' },
  { layer: 'Database', tech: 'MySQL 8.0 (8 Relational Tables)', desc: 'Users, datasets, predictions & rules' },
]

export default function LandingPage() {
  const { isAuthenticated } = useAuth()

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-canvas)' }}>
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link to="/" className="row" style={{ gap: 10 }}>
            <div className="brand-mark">AS</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)', lineHeight: 1.15 }}>
                AprioriSense
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Capstone Research Platform
              </div>
            </div>
          </Link>
          <div className="row">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary">
                Open Dashboard <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">Sign In</Link>
                <Link to="/register" className="btn btn-primary">
                  Get Started <ArrowRight size={15} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="landing-hero">
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 12 }}>
            B.Tech CSE Final-Year Capstone Project
          </div>
          <h1 className="landing-h1">
            Scalable Association-Rule Mining Estimator with Apriori Baseline
          </h1>
          <p className="landing-lead">
            Predict the computational cost of Apriori <strong>before</strong> running it.
            Our end-to-end research platform characterizes transactional datasets, estimates
            execution time, memory, and itemset complexity using trained machine-learning
            regressors, and validates every prediction against genuine <span className="mono">mlxtend</span> Apriori runs.
          </p>
          <div className="row row-wrap" style={{ gap: 12 }}>
            <Link to={isAuthenticated ? '/dashboard' : '/register'} className="btn btn-primary btn-lg">
              Get Started <ArrowRight size={17} />
            </Link>
            <Link to="/login" className="btn btn-secondary btn-lg">
              Sign In to Workspace
            </Link>
          </div>
          <div className="row row-wrap mt-24" style={{ gap: 18, color: 'var(--text-secondary)', fontSize: 13 }}>
            <span className="row" style={{ gap: 6 }}><CheckCircle2 size={15} color="#0d9488" /> Genuine Apriori Execution</span>
            <span className="row" style={{ gap: 6 }}><CheckCircle2 size={15} color="#0d9488" /> Zero Fabricated Metrics</span>
            <span className="row" style={{ gap: 6 }}><CheckCircle2 size={15} color="#0d9488" /> Full MySQL Persistence</span>
          </div>
        </div>

        {/* Crisp Research Architecture Preview Card */}
        <div className="card" style={{ padding: 24, boxShadow: 'var(--shadow-md)' }}>
          <div className="row-between mb-16">
            <span className="font-semibold" style={{ fontSize: 13.5 }}>Validation Pipeline Preview</span>
            <span className="badge badge-actual">End-to-End Flow</span>
          </div>
          <div className="stack-16">
            <div className="compare-split">
              <div className="compare-box predicted">
                <div className="compare-box-label">Stage 2 · ML Prediction</div>
                <div className="compare-box-val" style={{ fontSize: 15 }}>Before Execution</div>
                <div className="text-xs text-muted mt-8">Runtime · Memory · Candidates · Frequent Itemsets</div>
              </div>
              <div className="compare-box actual">
                <div className="compare-box-label">Stage 3 · Apriori Actual</div>
                <div className="compare-box-val" style={{ fontSize: 15 }}>Measured Baseline</div>
                <div className="text-xs text-muted mt-8">perf_counter · tracemalloc · psutil RSS · rules</div>
              </div>
            </div>

            <div className="formula-box">
              <span className="text-xs text-muted">CORE FORMULAS</span>
              <span>Density = Item Occurrences / (N × M)</span>
              <span>Error (%) = |Actual − Predicted| / Actual × 100</span>
            </div>

            <div className="grid-3" style={{ gap: 10 }}>
              {[
                { label: 'Models', value: '3 Regressors' },
                { label: 'Features', value: '7 Statistical' },
                { label: 'Targets', value: '4 Cost Metrics' },
              ].map((stat) => (
                <div key={stat.label} style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
                  <div className="mono font-bold" style={{ fontSize: 14, color: 'var(--text-primary)' }}>{stat.value}</div>
                  <div className="text-xs text-muted">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section className="landing-section">
        <h2 className="landing-section-title">How the System Works</h2>
        <p className="landing-section-sub">
          Traditional mining systems execute first and measure later. Our research contribution introduces
          a dedicated machine-learning estimation stage strictly before Apriori runs.
        </p>
        <div className="pipeline-strip">
          {PIPELINE.map((step) => {
            const Icon = step.icon
            return (
              <div key={step.num} className="pipeline-step">
                <div className="pipeline-step-num">{step.num}</div>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12, color: step.color }}>
                  <Icon size={19} />
                </div>
                <h3 style={{ fontSize: 15, marginBottom: 6 }}>{step.title}</h3>
                <p className="text-sm text-secondary" style={{ margin: 0 }}>{step.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Key Features */}
      <section className="landing-section" style={{ paddingTop: 12 }}>
        <div className="grid-3">
          {[
            { icon: Database, title: 'Multi-Format CSV Ingestion', desc: 'Automatically validates and converts TransactionID+Items, wide Item1..ItemN columns, long transactional logs, and binary 0/1 matrices.' },
            { icon: Layers, title: 'Honest Model Evaluation', desc: 'Linear Regression, Decision Tree, and Random Forest evaluated with unseen dataset-group 80/20 splits using MAE, RMSE, and R².' },
            { icon: ShieldCheck, title: 'Secure Multi-User Workspace', desc: 'BCrypt password hashing, JWT authentication, and strict user-level ownership across all datasets and experiments stored in MySQL.' },
            { icon: FileDown, title: 'Downloadable Academic Reports', desc: 'Export complete experiment summaries, predicted vs actual errors, and discovered association rules in PDF and CSV formats.' },
            { icon: BarChart3, title: 'Interactive Cost Analytics', desc: 'Explore runtime scaling, predicted vs actual comparisons, item frequency distributions, and feature importance charts.' },
            { icon: GitCompareArrows, title: 'Exact Candidate Counting', desc: 'Counts candidate itemsets using Agrawal & Srikant prefix join+prune rules alongside genuine mlxtend Apriori execution.' },
          ].map((feat) => {
            const Icon = feat.icon
            return (
              <div key={feat.title} className="card">
                <div className="kpi-icon blue" style={{ marginBottom: 12 }}>
                  <Icon size={17} />
                </div>
                <h3 style={{ fontSize: 15, marginBottom: 6 }}>{feat.title}</h3>
                <p className="text-sm text-secondary" style={{ margin: 0 }}>{feat.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Tech Stack */}
      <section className="landing-section" style={{ paddingTop: 12, paddingBottom: 72 }}>
        <h2 className="landing-section-title">System Technology Stack</h2>
        <p className="landing-section-sub">
          Logically separated multi-service architecture coordinating React, Spring Boot, FastAPI, and MySQL.
        </p>
        <div className="grid-4">
          {STACK.map((s) => (
            <div key={s.layer} className="card card-compact">
              <div className="text-xs font-semibold" style={{ color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {s.layer}
              </div>
              <div className="font-semibold mt-8" style={{ fontSize: 13.5 }}>{s.tech}</div>
              <div className="text-xs text-muted mt-8">{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <footer style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-surface)', padding: '22px 24px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
        Scalable Association-Rule Mining Estimator with Apriori Baseline · Final-Year B.Tech CSE Capstone Project
      </footer>
    </div>
  )
}
