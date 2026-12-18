import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, ChevronDown, ChevronRight, Copy, HelpCircle, Lock } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ScenarioSQLViewerProps {
  sql: string;
  templateId: string;
  whyThisQuery: string;
  parametersDisplay: Record<string, string>;
  defaultExpanded?: boolean;
}

export function ScenarioSQLViewer({
  sql,
  templateId,
  whyThisQuery,
  parametersDisplay,
  defaultExpanded = false,
}: ScenarioSQLViewerProps) {
  const { theme } = usePreferences();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);
  const [showWhy, setShowWhy] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard unavailability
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
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: 'var(--bg-surface)',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            style={{ padding: '4px 8px', color: 'var(--text-primary)', fontWeight: 600 }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span>SQL Template</span>
          </button>
          <span
            className="badge badge-accent"
            title="Server-authored read-only query template. Arbitrary SQL cannot be executed."
          >
            <Lock size={11} />
            Curated query
          </span>
          <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {templateId}
          </span>
          {paramEntries.map(([k, v]) => (
            <span key={k} className="badge mono">
              {k}={v}
            </span>
          ))}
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
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Hide SQL' : 'Show SQL'}
          </button>
        </div>
      </div>

      {showWhy && (
        <div
          style={{
            padding: '10px 16px',
            background: 'var(--accent-primary-dim)',
            borderTop: '1px solid var(--accent-primary-border)',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-primary)',
            lineHeight: 1.6,
          }}
        >
          {whyThisQuery}
        </div>
      )}

      {expanded && (
        <div
          style={{
            height: 176,
            width: '100%',
            background: 'var(--bg-input)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <Editor
            height="176px"
            defaultLanguage="sql"
            value={sql}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            loading={
              <pre
                className="mono"
                style={{
                  margin: 0,
                  padding: '12px 16px',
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
              padding: { top: 10, bottom: 10 },
            }}
          />
        </div>
      )}
    </div>
  );
}
