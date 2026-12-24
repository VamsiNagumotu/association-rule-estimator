import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Database,
  BarChart3,
  Cpu,
  PlayCircle,
  GitCompareArrows,
  History,
  Gauge,
  FileDown,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Research Pipeline',
    items: [
      { to: '/datasets', label: 'Datasets', icon: Database },
      { to: '/analysis', label: 'Dataset Analysis', icon: BarChart3 },
      { to: '/estimate', label: 'Cost Estimation', icon: Cpu },
      { to: '/apriori', label: 'Apriori Execution', icon: PlayCircle },
      { to: '/comparison', label: 'Comparison', icon: GitCompareArrows },
    ],
  },
  {
    label: 'Evaluation & Archive',
    items: [
      { to: '/experiments', label: 'Experiments', icon: History },
      { to: '/models', label: 'Model Evaluation', icon: Gauge },
      { to: '/reports', label: 'Reports', icon: FileDown },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const PAGE_LABELS = {
  '/dashboard': 'Dashboard',
  '/datasets': 'Datasets',
  '/analysis': 'Dataset Analysis',
  '/estimate': 'Cost Estimation',
  '/apriori': 'Apriori Execution',
  '/comparison': 'Comparison',
  '/experiments': 'Experiments',
  '/models': 'Model Evaluation',
  '/reports': 'Reports',
  '/settings': 'Settings',
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const basePath = '/' + (location.pathname.split('/')[1] || 'dashboard')
  const currentLabel = PAGE_LABELS[basePath] || 'Workspace'

  const initials = (user?.fullName || 'U')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">AS</div>
          <div className="brand-text">
            <span className="brand-title">AprioriSense</span>
            <span className="brand-sub">ML Cost Estimator</span>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginLeft: 'auto', color: '#94a3b8', display: sidebarOpen ? 'inline-flex' : 'none' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="avatar-circle">{initials}</div>
            <div className="sidebar-user-meta">
              <div className="sidebar-user-name">{user?.fullName || 'Researcher'}</div>
              <div className="sidebar-user-email">{user?.email || ''}</div>
            </div>
          </div>
          <button className="nav-link" onClick={handleLogout} id="sidebar-logout-btn">
            <LogOut />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div className="breadcrumbs">
              <span>AprioriSense</span>
              <ChevronRight size={14} />
              <span className="crumb-current">{currentLabel}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className="badge badge-predicted">Predicted = ML</span>
            <span className="badge badge-actual">Actual = Apriori</span>
          </div>
        </header>

        <main className="page-container">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
