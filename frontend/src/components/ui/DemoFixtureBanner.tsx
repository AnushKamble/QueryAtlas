import { Info } from 'lucide-react';

interface DemoFixtureBannerProps {
  compact?: boolean;
  label?: string;
  mode?: 'mock_fixture' | 'local_postgres_sandbox';
}

export function DemoFixtureBanner({
  compact = false,
  label = 'DEMO FIXTURE · MOCK MODE',
  mode = 'mock_fixture',
}: DemoFixtureBannerProps) {
  if (mode === 'local_postgres_sandbox') {
    if (compact) {
      return (
        <span
          className="badge badge-success"
          title="Live execution against isolated local PostgreSQL 16 sandbox."
        >
          <Info size={12} />
          LIVE PG 16 SANDBOX
        </span>
      );
    }
    return null;
  }
  if (compact) {
    return (
      <span
        className="badge badge-caution"
        title="Deterministic frontend fixture data. No live PostgreSQL database is connected."
      >
        <Info size={12} />
        {label}
      </span>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--status-caution-dim)',
        border: '1px solid rgba(233, 181, 102, 0.32)',
        fontSize: 'var(--text-xs)',
        color: 'var(--text-primary)',
      }}
    >
      <span className="badge badge-caution" style={{ fontWeight: 600 }}>
        DEMO FIXTURE
      </span>
      <span style={{ color: 'var(--text-secondary)' }}>
        Showing deterministic PostgreSQL 16 example plan fixtures (Mock Mode). Not live database execution.
      </span>
    </div>
  );
}
