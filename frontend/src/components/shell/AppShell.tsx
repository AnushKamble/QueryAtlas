import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  FlaskConical,
  GitCompare,
  History,
  Home,
  Keyboard,
  Loader2,
  Menu,
  Moon,
  Play,
  RefreshCw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useConnection } from '../../context/ConnectionContext';
import { usePreferences } from '../../context/PreferencesContext';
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
  if (pathname.startsWith('/compare')) return 'Comparison Studio';
  if (pathname.startsWith('/experiments')) return 'Experiment History';
  if (pathname.startsWith('/learn')) return 'Learning Center';
  if (pathname.startsWith('/settings')) return 'Settings & Diagnostics';
  return 'QueryAtlas';
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { theme, setTheme, sidebarCollapsed, setSidebarCollapsed } = usePreferences();
  const { phase, sandboxStatus, errorMessage, retryConnection } = useConnection();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        if (mobileOpen) setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen, mobileOpen]);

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
            <Link to="/" className="brand-link" title="QueryAtlas Overview">
              <div className="brand-mark" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
           <path d="M3 17c4 3 7 2 10-2s5-5 8-3M3 13c4 3 7 2 10-2s5-5 8-3M3 9c4 3 7 2 10-2s5-5 8-3M5 21c4 2 8 0 11-3 2-2 3-3 5-2" />
         </svg>
              </div>
              {(!sidebarCollapsed || mobileOpen) && <span className="brand-title">QueryAtlas</span>}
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
            title={errorMessage ?? sandboxStatus?.message ?? 'Sandbox status'}
          >
            <span
              className={`sandbox-dot ${phase === 'live' ? 'live' : ''}`}
              style={phase === 'unavailable' ? { background: 'var(--status-error)' } : undefined}
              aria-hidden="true"
            />
            {(!sidebarCollapsed || mobileOpen) && (
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {phase === 'connecting'
                  ? 'Connecting...'
                  : phase === 'live'
                    ? `PG ${sandboxStatus?.postgres_version ?? '16'} · Live`
                    : phase === 'sample'
                      ? 'Sample Mode'
                      : 'API Unavailable'}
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
              aria-expanded={mobileOpen}
            >
              <Menu size={18} />
            </button>
            <span style={{ fontWeight: 600, fontSize: 'var(--text-md)', color: 'var(--text-primary)' }}>
              {getPageTitle(location.pathname)}
            </span>

            {phase === 'connecting' && (
              <span className="badge hide-on-mobile">
                <Loader2 size={11} className="spin" />
                Connecting to PostgreSQL...
              </span>
            )}
            {phase === 'live' && (
              <span className="badge badge-success hide-on-mobile" title="Connected to isolated PostgreSQL sandbox">
                PG {sandboxStatus?.postgres_version ?? '16'} · LIVE SANDBOX
              </span>
            )}
            {phase === 'sample' && (
              <span className="badge badge-caution hide-on-mobile" title="Running in explicit Sample Mode with deterministic fixtures">
                SAMPLE MODE · DEMO FIXTURE
              </span>
            )}
            {phase === 'unavailable' && (
              <button
                type="button"
                className="badge badge-error hide-on-mobile"
                onClick={retryConnection}
                style={{ cursor: 'pointer' }}
                title={errorMessage ?? 'API unavailable. Click to retry.'}
              >
                <AlertTriangle size={11} />
                API UNAVAILABLE · RETRY
              </button>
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

        {phase === 'unavailable' && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 18px',
              background: 'var(--status-error-dim)',
              borderBottom: '1px solid rgba(240, 120, 120, 0.35)',
              fontSize: 'var(--text-xs)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={14} style={{ color: 'var(--status-error)' }} />
              <span>
                <strong>PostgreSQL Sandbox Unavailable:</strong> {errorMessage ?? 'API request failed.'} QueryAtlas does
                not silently substitute mock data when live mode fails.
              </span>
            </div>
            <button type="button" className="btn btn-sm" onClick={retryConnection}>
              <RefreshCw size={12} />
              <span>Retry</span>
            </button>
          </div>
        )}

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
