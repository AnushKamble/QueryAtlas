import React from 'react';
import { AlertTriangle, Database, Loader2, RefreshCw } from 'lucide-react';

interface StatePanelProps {
  variant: 'loading' | 'empty' | 'error';
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  icon?: React.ReactNode;
}

export function StatePanel({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
  icon,
}: StatePanelProps) {
  const defaultIcon =
    variant === 'loading' ? (
      <Loader2 size={24} className="spin" style={{ color: 'var(--accent-primary)' }} />
    ) : variant === 'error' ? (
      <AlertTriangle size={24} style={{ color: 'var(--status-error)' }} />
    ) : (
      <Database size={24} style={{ color: 'var(--text-muted)' }} />
    );

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: compact ? '24px 16px' : '48px 24px',
        borderRadius: 'var(--radius-lg)',
        border: `1px ${variant === 'error' ? 'solid rgba(240,120,120,0.35)' : 'dashed var(--border-default)'}`,
        background: variant === 'error' ? 'var(--status-error-dim)' : 'var(--bg-surface)',
        gap: '10px',
      }}
    >
      <div aria-hidden="true">{icon ?? defaultIcon}</div>
      <div style={{ fontWeight: 600, fontSize: 'var(--text-md)', color: 'var(--text-primary)' }}>{title}</div>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', maxWidth: 460 }}>
        {description}
      </div>
      {actionLabel && onAction && (
        <button type="button" className="btn btn-sm" onClick={onAction} style={{ marginTop: 6 }}>
          {variant === 'error' && <RefreshCw size={13} />}
          {actionLabel}
        </button>
      )}
    </div>
  );
}
