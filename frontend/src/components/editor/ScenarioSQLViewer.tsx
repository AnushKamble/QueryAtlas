import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, Copy, HelpCircle, Lock } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ScenarioSQLViewerProps {
  sql: string;
  templateId: string;
  whyThisQuery: string;
  parametersDisplay: Record<string, string>;
}

export function ScenarioSQLViewer({
  sql,
  templateId,
  whyThisQuery,
  parametersDisplay,
}: ScenarioSQLViewerProps) {
  const { theme } = usePreferences();
  const [copied, setCopied] = useState(false);
  const [showWhy, setShowWhy] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard unavailability in headless environments
    }
  };

  const paramEntries = Object.entries(parametersDisplay);

  return (
    <div
      className="surface-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-elevated)',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>SQL Template</span>
          <span
            className="badge badge-accent"
            title="Server-authored read-only query template. Arbitrary SQL cannot be executed."
          >
            <Lock size={11} />
            Curated scenario query
          </span>
          <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {templateId}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowWhy((v) => !v)}
            aria-expanded={showWhy}
          >
            <HelpCircle size={13} />
            <span>Why this query?</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={handleCopy}>
            {copied ? <Check size={13} style={{ color: 'var(--status-success)' }} /> : <Copy size={13} />}
            <span>{copied ? 'Copied' : 'Copy SQL'}</span>
          </button>
        </div>
      </div>

      {showWhy && (
        <div
          style={{
            padding: '10px 14px',
            background: 'var(--accent-primary-dim)',
            borderBottom: '1px solid var(--accent-primary-border)',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-primary)',
            lineHeight: 1.55,
          }}
        >
          {whyThisQuery}
        </div>
      )}

      <div style={{ height: 158, width: '100%', background: 'var(--bg-input)' }}>
        <Editor
          height="158px"
          defaultLanguage="sql"
          value={sql}
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          loading={
            <pre
              className="mono"
              style={{
                margin: 0,
                padding: '10px 14px',
                fontSize: 12,
                color: 'var(--text-secondary)',
                overflow: 'auto',
                height: '100%',
              }}
            >
              {sql}
            </pre>
          }
          options={{
            readOnly: true,
            domReadOnly: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            lineNumbers: 'on',
            fontSize: 12,
            fontFamily: 'JetBrains Mono, monospace',
            folding: false,
            renderLineHighlight: 'none',
            overviewRulerLanes: 0,
            padding: { top: 8, bottom: 8 },
          }}
        />
      </div>

      {paramEntries.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '6px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            fontSize: 'var(--text-xs)',
          }}
        >
          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>Bound parameters:</span>
          {paramEntries.map(([k, v]) => (
            <span key={k} className="badge mono">
              {k}={v}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
