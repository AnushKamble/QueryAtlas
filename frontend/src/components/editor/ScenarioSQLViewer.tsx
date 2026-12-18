import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { Check, ChevronDown, ChevronRight, Code2, Copy, HelpCircle, Lock } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ScenarioSQLViewerProps {
  sql: string;
  templateId: string;
  whyThisQuery: string;
  parametersDisplay: Record<string, string>;
  defaultExpanded?: boolean;
  editorHeight?: number;
}

export function ScenarioSQLViewer({
  sql,
  templateId,
  whyThisQuery,
  parametersDisplay,
  defaultExpanded = true,
  editorHeight = 172,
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
        borderColor: 'var(--border-default)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '9px 12px',
          background: 'var(--bg-elevated)',
          borderBottom: expanded || showWhy ? '1px solid var(--border-subtle)' : 'none',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            style={{ padding: '2px 6px', color: 'var(--text-primary)', fontWeight: 600 }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Code2 size={14} style={{ color: 'var(--accent-primary)' }} />
            <span>SQL Template</span>
          </button>
          <span
            className="badge badge-accent"
            title="Server-authored read-only query template. Arbitrary SQL cannot be executed."
          >
            <Lock size={10} />
            Curated
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowWhy((v) => !v)}
            aria-expanded={showWhy}
            title="Why this query?"
          >
            <HelpCircle size={13} />
          </button>
          <button type="button" className="btn btn-sm" onClick={handleCopy} title="Copy SQL template">
            {copied ? <Check size={12} style={{ color: 'var(--status-success)' }} /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {showWhy && (
        <div
          className="animate-in"
          style={{
            padding: '10px 12px',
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

      {expanded && (
        <div
          style={{
            height: editorHeight,
            width: '100%',
            background: 'var(--bg-input)',
          }}
        >
          <Editor
            height={`${editorHeight}px`}
            defaultLanguage="sql"
            value={sql}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            loading={
              <pre
                className="mono"
                style={{
                  margin: 0,
                  padding: '10px 12px',
                  fontSize: 11.5,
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
              lineNumbersMinChars: 3,
              fontSize: 11.5,
              fontFamily: 'JetBrains Mono, monospace',
              folding: false,
              renderLineHighlight: 'none',
              overviewRulerLanes: 0,
              padding: { top: 8, bottom: 8 },
            }}
          />
        </div>
      )}

      {paramEntries.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            padding: '7px 12px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            fontSize: 'var(--text-xs)',
          }}
        >
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {templateId}:
          </span>
          {paramEntries.map(([k, v]) => (
            <span key={k} className="badge mono" style={{ fontSize: 10.5 }}>
              {k}={v}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
