import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { DemoFixtureBanner } from '../components/ui/DemoFixtureBanner';
import { StatePanel } from '../components/ui/StatePanel';
import { usePreferences } from '../context/PreferencesContext';
import { planScopeApi } from '../services/planScopeApi';
import type { SandboxStatus } from '../types/planscope';

export function SettingsPage() {
  const { theme, setTheme, reducedMotion, setReducedMotion } = usePreferences();
  const [status, setStatus] = useState<SandboxStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [confirmResetHistory, setConfirmResetHistory] = useState(false);

  const loadStatus = () => {
    setLoading(true);
    setError(null);
    planScopeApi
      .getSandboxStatus()
      .then((res) => {
        setStatus(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load sandbox diagnostics.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleResetSandbox = async () => {
    const res = await planScopeApi.resetLabSandbox();
    setActionMsg(res.message);
  };

  const handleResetHistory = async () => {
    const res = await planScopeApi.resetDemoHistory();
    setActionMsg(res.message);
    setConfirmResetHistory(false);
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Settings &amp; Sandbox Diagnostics</h1>
        <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          Inspect local environment readiness, display preferences, and deterministic demo state.
        </p>
      </div>

      <DemoFixtureBanner mode={status?.mode} />

      {actionMsg && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--status-success-dim)',
            border: '1px solid rgba(72, 201, 160, 0.35)',
            fontSize: 'var(--text-xs)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <CheckCircle2 size={15} style={{ color: 'var(--status-success)' }} />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Diagnostics */}
      <section className="surface-card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-md)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={17} style={{ color: 'var(--accent-primary)' }} />
            <span>Environment Diagnostics</span>
          </h2>
          <button type="button" className="btn btn-sm" onClick={loadStatus}>
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <StatePanel variant="loading" compact title="Checking sandbox..." description="Querying QueryAtlas API status." />
        ) : error || !status ? (
          <StatePanel variant="error" compact title="Diagnostics unavailable" description={error ?? 'Error'} actionLabel="Retry" onAction={loadStatus} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, fontSize: 'var(--text-xs)' }}>
            <DiagItem label="Adapter Mode" value={status.mode === 'mock_fixture' ? 'Mock Fixture Adapter' : 'Local PostgreSQL Sandbox'} />
            <DiagItem label="PostgreSQL Version" value={status.postgres_version} />
            <DiagItem label="API Version" value={status.api_version} />
            <DiagItem label="Frontend Version" value={status.frontend_version} />
            <DiagItem label="Active Seed" value={String(status.active_seed)} />
            <DiagItem label="Generator Version" value={status.generator_version} />
          </div>
        )}
      </section>

      {/* Display preferences */}
      <section className="surface-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-md)' }}>Display Preferences</h2>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>Theme</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              Dark workbench mode is recommended for plan trees and SQL syntax.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${theme === 'dark' ? 'btn-primary' : ''}`}
              onClick={() => setTheme('dark')}
            >
              Dark
            </button>
            <button
              type="button"
              className={`btn btn-sm ${theme === 'light' ? 'btn-primary' : ''}`}
              onClick={() => setTheme('light')}
            >
              Light
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>Reduced Motion</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              Disables transitions and canvas animations.
            </div>
          </div>
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(e) => setReducedMotion(e.target.checked)}
            aria-label="Enable reduced motion"
            style={{ width: 18, height: 18, cursor: 'pointer' }}
          />
        </div>
      </section>

      {/* Reset controls */}
      <section className="surface-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-md)' }}>Sandbox &amp; Demo Reset</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={handleResetSandbox}>
            <RotateCcw size={13} />
            <span>Reset lab sandbox state</span>
          </button>

          {!confirmResetHistory ? (
            <button type="button" className="btn btn-sm" onClick={() => setConfirmResetHistory(true)}>
              Reset demo experiment history
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--status-caution)' }}>Confirm reset?</span>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleResetHistory}>
                Yes, restore initial runs
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmResetHistory(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function DiagItem({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)' }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>
      <div className="mono" style={{ fontWeight: 600 }}>
        {value}
      </div>
    </div>
  );
}
