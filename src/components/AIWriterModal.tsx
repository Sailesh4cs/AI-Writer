import React, { useState } from 'react';

interface Props {
  selectedText: string;
  aiResult: string;
  loading: boolean;
  onRunAction: (action: string) => void;
  onReplace: () => void;
  onDiscard: () => void;
}

const ACTIONS: { label: string; icon: string }[] = [
  { label: 'Improve Writing',            icon: '✨' },
  { label: 'Make Shorter',               icon: '📉' },
  { label: 'Make Longer',                icon: '📈' },
  { label: 'Fix Grammar',                icon: '✅' },
  { label: 'Change Tone (Professional)', icon: '💼' },
  { label: 'Change Tone (Casual)',       icon: '😊' },
];

const AIWriterModal: React.FC<Props> = ({
  selectedText, aiResult, loading, onRunAction, onReplace, onDiscard,
}) => {
  const [active, setActive] = useState('');

  const run = (label: string) => {
    setActive(label);
    onRunAction(label);
  };

  return (
    <>
      <style>{`
        @keyframes aispin { to { transform: rotate(360deg); } }
        @keyframes aifadein { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
        .ai-action-btn { transition: all 0.14s ease !important; }
        .ai-action-btn:hover:not(:disabled) {
          border-color: #2563EB !important;
          background: #EFF6FF !important;
          color: #1D4ED8 !important;
        }
        .ai-replace-btn:hover:not(:disabled) { opacity: 0.88; }
      `}</style>

      {/* ── Inline panel – no fixed overlay so the iframe auto-resizes ── */}
      <div
        className="ai-writer-modal"
        style={{
          marginTop: 10,
          border: '1.5px solid #3B82F6',
          borderRadius: 12,
          background: '#fff',
          boxShadow: '0 4px 24px rgba(37,99,235,0.12)',
          overflow: 'hidden',
          fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
          animation: 'aifadein 0.2s ease',
        }}
      >
        {/* ── Header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 16px',
          background: 'linear-gradient(135deg,#1E40AF 0%,#3B82F6 100%)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 18 }}>🤖</span>
            <div>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 14, lineHeight: 1.2 }}>AI Writer</div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>Powered by AI</div>
            </div>
          </div>
          <button
            onClick={onDiscard}
            style={{
              background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
              cursor: 'pointer', fontSize: 16, width: 28, height: 28,
              borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >✕</button>
        </div>

        {/* ── Selected text preview ── */}
        <div style={{
          padding: '10px 16px',
          background: '#F8FAFC',
          borderBottom: '1px solid #E5E7EB',
          display: 'flex', alignItems: 'flex-start', gap: 8,
        }}>
          <span style={{ color: '#3B82F6', fontSize: 14, marginTop: 1, flexShrink: 0 }}>❝</span>
          <div style={{
            fontSize: 13, color: '#374151', lineHeight: 1.5,
            display: '-webkit-box', WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical' as any, overflow: 'hidden',
          }}>
            {selectedText}
          </div>
        </div>

        {/* ── Action buttons – 2-column grid ── */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #E5E7EB' }}>
          <div style={{
            fontSize: 10, fontWeight: 700, color: '#9CA3AF',
            textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8,
          }}>
            Choose an Action
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {ACTIONS.map(({ label, icon }) => {
              const isActive = active === label;
              return (
                <button
                  key={label}
                  className="ai-action-btn"
                  onClick={() => run(label)}
                  disabled={loading}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '7px 10px', borderRadius: 7, fontSize: 12,
                    border: isActive ? '2px solid #2563EB' : '1.5px solid #D1D5DB',
                    background: isActive ? '#EFF6FF' : '#F9FAFB',
                    color: isActive ? '#1D4ED8' : '#374151',
                    fontWeight: isActive ? 600 : 400,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading && !isActive ? 0.5 : 1,
                    textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: 14, flexShrink: 0 }}>{icon}</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Spinner ── */}
        {loading && (
          <div style={{ padding: '18px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 22, height: 22, border: '3px solid #E5E7EB',
              borderTopColor: '#2563EB', borderRadius: '50%', flexShrink: 0,
              animation: 'aispin 0.75s linear infinite',
            }} />
            <div style={{ fontSize: 13, color: '#6B7280' }}>
              Generating with AI<span style={{ animation: 'aifadein 1s ease infinite alternate' }}>…</span>
            </div>
          </div>
        )}

        {/* ── AI Result ── */}
        {aiResult && !loading && (
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #E5E7EB' }}>
            <div style={{
              fontSize: 10, fontWeight: 700, color: '#9CA3AF',
              textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6,
            }}>
              AI Result
            </div>
            <div style={{
              background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 8,
              padding: '10px 12px', fontSize: 13, color: '#166534',
              lineHeight: 1.65, whiteSpace: 'pre-wrap',
              maxHeight: 140, overflowY: 'auto',
            }}>
              {aiResult}
            </div>
          </div>
        )}

        {/* ── Error state ── */}
        {aiResult.startsWith('Error:') && !loading && (
          <div style={{ padding: '0 16px 8px' }}>
            <div style={{
              fontSize: 12, color: '#DC2626', background: '#FEF2F2',
              border: '1px solid #FECACA', borderRadius: 6, padding: '6px 10px',
            }}>
              {aiResult}
            </div>
          </div>
        )}

        {/* ── Footer ── */}
        <div style={{
          display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
          gap: 8, padding: '10px 16px', background: '#F8FAFC',
        }}>
          <button
            onClick={onDiscard}
            style={{
              padding: '7px 16px', borderRadius: 7,
              border: '1.5px solid #D1D5DB', background: '#fff',
              color: '#374151', fontSize: 13, fontWeight: 500, cursor: 'pointer',
            }}
          >
            Discard
          </button>
          <button
            className="ai-replace-btn"
            onClick={onReplace}
            disabled={!aiResult || loading || aiResult.startsWith('Error:')}
            style={{
              padding: '7px 18px', borderRadius: 7, border: 'none',
              background: aiResult && !loading && !aiResult.startsWith('Error:')
                ? 'linear-gradient(135deg,#1E40AF,#3B82F6)'
                : '#D1D5DB',
              color: aiResult && !loading && !aiResult.startsWith('Error:') ? '#fff' : '#9CA3AF',
              fontSize: 13, fontWeight: 600,
              cursor: aiResult && !loading && !aiResult.startsWith('Error:') ? 'pointer' : 'not-allowed',
            }}
          >
            Replace Selection
          </button>
        </div>
      </div>
    </>
  );
};

export default AIWriterModal;
