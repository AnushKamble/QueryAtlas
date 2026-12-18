import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Info, Play } from 'lucide-react';
import { StatePanel } from '../components/ui/StatePanel';
import { findOperatorGuide, LEARNING_ARTICLES, OPERATOR_GUIDES } from '../fixtures/learningContent';

export function LearnPage() {
  const { operatorType } = useParams<{ operatorType?: string }>();
  if (operatorType) {
    return <OperatorDetailView operatorType={operatorType} />;
  }
  return <LearningCenterHome />;
}

function LearningCenterHome() {
  const navigate = useNavigate();

  return (
    <div style={{ maxWidth: 1160, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Learning Center &amp; Operator Glossary</h1>
        <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          Concise, deterministic explanations connecting PostgreSQL plan operators to real scenarios in Query Lab.
        </p>
      </div>

      {/* Guided Concepts */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Core Concepts</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
          {LEARNING_ARTICLES.map((art) => (
            <article
              key={art.id}
              className="surface-card"
              style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="badge badge-accent">
                    <BookOpen size={11} />
                    Concept
                  </span>
                  <span className="badge">{art.readingTime}</span>
                </div>
                <h3 style={{ margin: '0 0 6px 0', fontSize: 'var(--text-md)' }}>{art.title}</h3>
                <p style={{ margin: '0 0 10px 0', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {art.explanation}
                </p>

                <pre
                  className="mono"
                  style={{
                    margin: '0 0 10px 0',
                    padding: 8,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    overflowX: 'auto',
                  }}
                >
                  {art.sqlFragment}
                </pre>

                <div style={{ fontSize: 'var(--text-xs)', marginBottom: 8 }}>
                  <strong>What to notice:</strong>
                  <ul style={{ margin: '4px 0 0 0', paddingLeft: 16, color: 'var(--text-secondary)' }}>
                    {art.whatToNotice.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>

                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--status-caution-dim)',
                    border: '1px solid rgba(233, 181, 102, 0.35)',
                    fontSize: 11.5,
                  }}
                >
                  <strong>Common misconception: </strong>
                  <span style={{ color: 'var(--text-secondary)' }}>{art.misconception}</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => navigate(`/lab?scenario=${art.tryScenarioId}&demo=1`)}
              >
                <Play size={13} />
                <span>Try this scenario</span>
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Operator Glossary */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>PostgreSQL Plan Operator Glossary</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          {OPERATOR_GUIDES.map((op) => (
            <Link
              key={op.slug}
              to={`/learn/operators/${op.slug}`}
              className="surface-card"
              style={{
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                transition: 'border-color var(--transition-fast)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{op.nodeType}</span>
                  <span className="badge" style={{ textTransform: 'capitalize' }}>
                    {op.family.replace('_', ' / ')}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  {op.shortSummary}
                </p>
              </div>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)', fontWeight: 500 }}>
                Read operator guide →
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function OperatorDetailView({ operatorType }: { operatorType: string }) {
  const navigate = useNavigate();
  const guide = findOperatorGuide(operatorType);

  if (!guide) {
    return (
      <div style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
        <StatePanel
          variant="empty"
          title={`No guide found for "${operatorType}"`}
          description="PostgreSQL has many specialized plan operators. Unknown node types are preserved safely in the Plan Inspector."
          actionLabel="Back to Learning Center"
          onAction={() => navigate('/learn')}
        />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <Link to="/learn" className="btn btn-ghost btn-sm">
          <ArrowLeft size={14} />
          <span>Back to Learning Center</span>
        </Link>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => navigate(`/lab?scenario=${guide.recommendedScenarioId}&demo=1`)}
        >
          <Play size={13} />
          <span>Try in Query Lab</span>
        </button>
      </div>

      <div className="surface-card" style={{ padding: 20 }}>
        <span className="badge badge-accent" style={{ textTransform: 'capitalize', marginBottom: 8 }}>
          {guide.family.replace('_', ' / ')} operator
        </span>
        <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-xl)' }}>{guide.nodeType}</h1>
        <p style={{ margin: '0 0 10px 0', fontSize: 'var(--text-base)', fontWeight: 500 }}>{guide.shortSummary}</p>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {guide.explanation}
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
        <div className="surface-card" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-md)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={16} style={{ color: 'var(--status-success)' }} />
            <span>When PostgreSQL Chooses It</span>
          </h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {guide.whenPlannerChoosesIt.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="surface-card" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-md)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Info size={16} style={{ color: 'var(--accent-secondary)' }} />
            <span>What to Notice in Inspector</span>
          </h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {guide.whatToNotice.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div
        style={{
          padding: 14,
          borderRadius: 'var(--radius-lg)',
          background: 'var(--status-caution-dim)',
          border: '1px solid rgba(233, 181, 102, 0.35)',
          fontSize: 'var(--text-sm)',
        }}
      >
        <strong>Common Misconception: </strong>
        <span style={{ color: 'var(--text-secondary)' }}>{guide.commonMisconception}</span>
      </div>

      <div className="surface-card" style={{ padding: 16 }}>
        <h2 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-md)' }}>Illustrative SQL Fragment</h2>
        <pre
          className="mono"
          style={{
            margin: 0,
            padding: 12,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          {guide.sqlExample}
        </pre>
      </div>
    </div>
  );
}
