import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlaskConical,
  GitCompare,
  History,
  Home,
  Keyboard,
  Menu,
  Moon,
  Play,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../context/PreferencesContext';
import { planScopeApi } from '../../services/planScopeApi';
import type { SandboxStatus } from '../../types/planscope';
import './AppShell.css';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/lab', label: 'Query Lab', icon: FlaskConical, end: false },
  { to: '/scenarios', label: 'Scenarios', icon: Compass, end: false },
  { to: '/compare', label: 'Compare', icon: GitCompare, end: false },
  { to: '/experiments', label: 'Experiments', icon: History, end: false },
  { to: '/learn', label: 'Learn', icon: BookOpen, end: false },
];

function getPageTitle(pathname: string): string {
  if (pathname === '/') return 'Overview';
  if (pathname.startsWith('/lab')) return 'Query Lab';
  if (pathname.startsWith('/scenarios')) return 'Scenario Library';
  if (pathname.startsWith('/compare')) return 'Compare Runs';
  if (pathname.startsWith('/experiments')) return 'Experiment History';
  if (pathname.startsWith('/learn')) return 'Learning Center';
  if (pathname.startsWith('/settings')) return 'Settings & Diagnostics';
  return 'PlanScope';
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { theme, setTheme, sidebarCollapsed, setSidebarCollapsed } = usePreferences();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [sandboxStatus, setSandboxStatus] = useState<SandboxStatus | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let mounted = true;
    planScopeApi
      .getSandboxStatus()
      .then((status) => {
        if (mounted) setSandboxStatus(status);
      })
      .catch(() => {
        // Non-blocking in shell
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && shortcutsOpen) {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen]);

  const handleGuidedDemo = () => {
    navigate('/lab?scenario=customer-orders-by-date&scale=large&profile=baseline&demo=1');
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'mobile-open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside
        className={`app-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Primary navigation"
      >
        <div>
          <div className="sidebar-brand">
            <Link to="/" className="brand-link" title="PlanScope Overview">
              <div className="brand-mark" aria-hidden="true">
                <FlaskConical size={16} />
              </div>
              {(!sidebarCollapsed || mobileOpen) && <span className="brand-title">PlanScope</span>}
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-icon desktop-collapse-btn"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>

          <nav className="sidebar-nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <Icon size={17} aria-hidden="true" />
                  {(!sidebarCollapsed || mobileOpen) && <span>{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <NavLink
            to="/settings"
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            title={sidebarCollapsed ? 'Settings & Diagnostics' : undefined}
          >
            <Settings size={17} aria-hidden="true" />
            {(!sidebarCollapsed || mobileOpen) && <span>Settings</span>}
          </NavLink>

          <Link
            to="/settings"
            className="sandbox-pill"
            title={sandboxStatus?.message ?? 'Sandbox status'}
          >
            <span
              className={`sandbox-dot ${sandboxStatus?.mode === 'local_postgres_sandbox' ? 'live' : ''}`}
              aria-hidden="true"
            />
            {(!sidebarCollapsed || mobileOpen) && (
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {sandboxStatus?.mode === 'local_postgres_sandbox'
                  ? 'PG 16 Sandbox · Ready'
                  : 'Mock Mode · Fixtures'}
              </span>
            )}
          </Link>
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <span style={{ fontWeight: 600, fontSize: 'var(--text-md)', color: 'var(--text-primary)' }}>
              {getPageTitle(location.pathname)}
            </span>
            {sandboxStatus?.mode === 'local_postgres_sandbox' ? (
              <span
                className="badge badge-success hide-on-mobile"
                title="Connected to local PostgreSQL 16 sandbox"
              >
                PG {sandboxStatus.postgres_version} · LIVE SANDBOX
              </span>
            ) : (
              <span className="badge badge-caution hide-on-mobile" title="Frontend running on deterministic mock fixtures">
                DEMO FIXTURE · PG 16
              </span>
            )}
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleGuidedDemo}
              title="Load guided 100K customer orders demo in Query Lab"
            >
              <Play size={13} />
              <span>Guided demo</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-icon hide-on-mobile"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-icon hide-on-mobile"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard size={16} />
            </button>
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>

      {shortcutsOpen && (
        <div
          className="shortcuts-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          onClick={() => setShortcutsOpen(false)}
        >
          <div className="shortcuts-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 id="shortcuts-title" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
                Keyboard Shortcuts
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts dialog"
              >
                <X size={16} />
              </button>
            </div>
            <div className="shortcut-row">
              <span>Run active scenario (Query Lab)</span>
              <span className="kbd">Ctrl / ⌘ + Enter</span>
            </div>
            <div className="shortcut-row">
              <span>Fit plan tree to canvas</span>
              <span className="kbd">F</span>
            </div>
            <div className="shortcut-row">
              <span>Clear selected node</span>
              <span className="kbd">Esc</span>
            </div>
            <div className="shortcut-row" style={{ borderBottom: 'none' }}>
              <span>Toggle this shortcuts modal</span>
              <span className="kbd">?</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
