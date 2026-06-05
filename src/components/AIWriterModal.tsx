import React, { useState } from 'react';

interface Props {
  selectedText: string;
  aiResult: string;
  loading: boolean;
  onRunAction: (action: string) => void;
  onReplace: () => void;
  onDiscard: () => void;
}

const ACTIONS: { label: string; emoji: string }[] = [
  { label:'Improve Writing',            emoji:'sparkle' },
  { label:'Make Shorter',               emoji:'down'    },
  { label:'Make Longer',                emoji:'up'      },
  { label:'Fix Grammar',                emoji:'check'   },
  { label:'Change Tone (Professional)', emoji:'brief'   },
  { label:'Change Tone (Casual)',       emoji:'smile'   },
  { label:'Summarize',                  emoji:'doc'     },
  { label:'Translate to Spanish',       emoji:'es'      },
  { label:'Translate to French',        emoji:'fr'      },
];

const EM: Record<string,string> = {
  sparkle:'sparkle', down:'down', up:'up', check:'check',
  brief:'brief', smile:'smile', doc:'doc', es:'es', fr:'fr'
};

const ICONS: Record<string,string> = {
  'Improve Writing':'improve','Make Shorter':'shorter','Make Longer':'longer',
  'Fix Grammar':'grammar','Change Tone (Professional)':'pro',
  'Change Tone (Casual)':'casual','Summarize':'summarize',
  'Translate to Spanish':'spanish','Translate to French':'french'
};

const EMOJIS: Record<string,string> = {
  'Improve Writing':'improve','Make Shorter':'shorter','Make Longer':'longer',
  'Fix Grammar':'grammar','Change Tone (Professional)':'pro',
  'Change Tone (Casual)':'casual','Summarize':'summarize',
  'Translate to Spanish':'spanish','Translate to French':'french'
};

const EMOJI_CHAR: Record<string,string> = {
  'Improve Writing':'✨','Make Shorter':'📉','Make Longer':'📈',
  'Fix Grammar':'✅','Change Tone (Professional)':'💼',
  'Change Tone (Casual)':'😊','Summarize':'📝',
  'Translate to Spanish':'🇪🇸','Translate to French':'🇫🇷'
};

const AIWriterModal: React.FC<Props> = ({
  selectedText, aiResult, loading, onRunAction, onReplace, onDiscard
}) => {
  const [active, setActive] = useState('');
  const run = (label: string) => { setActive(label); onRunAction(label); };

  return (
    <div style={{
      position:'fixed', inset:0, background:'rgba(0,0,0,0.46)',
      zIndex:10000, display:'flex', alignItems:'center', justifyContent:'center'
    }}>
      <div className="ai-writer-modal" style={{
        background:'#fff', borderRadius:14,
        boxShadow:'0 24px 64px rgba(0,0,0,0.22)',
        width:640, maxWidth:'96vw', maxHeight:'90vh',
        display:'flex', flexDirection:'column', overflow:'hidden',
        fontFamily:'-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif'
      }}>
        {/* Header */}
        <div style={{
          display:'flex', alignItems:'center', justifyContent:'space-between',
          padding:'18px 24px',
          background:'linear-gradient(135deg,#1E40AF 0%,#3B82F6 100%)',
          color:'#fff', flexShrink:0
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <span style={{ fontSize:24 }}>🤖</span>
            <div>
              <div style={{ fontWeight:700, fontSize:16 }}>AI Writer</div>
              <div style={{ fontSize:12, opacity:0.82 }}>Powered by OpenAI</div>
            </div>
          </div>
          <button onClick={onDiscard} style={{
            background:'transparent', border:'none', color:'#fff',
            cursor:'pointer', fontSize:22, lineHeight:1, padding:'0 4px'
          }}>&#x2715;</button>
        </div>

        {/* Body */}
        <div style={{ overflowY:'auto', flex:1 }}>
          {/* Selected text */}
          <div style={{ padding:'20px 24px 0' }}>
            <div style={{ fontSize:11, fontWeight:700, color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:8 }}>
              Selected Text
            </div>
            <div style={{
              background:'#F9FAFB', border:'1px solid #E5E7EB', borderRadius:8,
              padding:'12px 14px', fontSize:14, color:'#374151',
              lineHeight:1.6, maxHeight:72, overflow:'hidden'
            }}>
              &ldquo;{selectedText}&rdquo;
            </div>
          </div>

          {/* Actions */}
          <div style={{ padding:'20px 24px 0' }}>
            <div style={{ fontSize:11, fontWeight:700, color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:12 }}>
              Choose an Action
            </div>
            <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
              {ACTIONS.map(({ label }) => (
                <button key={label} onClick={() => run(label)} disabled={loading} style={{
                  display:'flex', alignItems:'center', gap:6, padding:'7px 14px',
                  borderRadius:20,
                  border: active===label ? '2px solid #2563EB' : '1.5px solid #D1D5DB',
                  background: active===label ? '#EFF6FF' : '#fff',
                  color: active===label ? '#1D4ED8' : '#374151',
                  fontSize:13, fontWeight: active===label ? 600 : 400,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading && active!==label ? 0.55 : 1,
                  transition:'all 0.15s'
                }}>
                  <span>{EMOJI_CHAR[label]}</span><span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Spinner */}
          {loading && (
            <div style={{ padding:'28px 24px', textAlign:'center' }}>
              <div style={{
                width:38, height:38, border:'3px solid #E5E7EB',
                borderTopColor:'#2563EB', borderRadius:'50%',
                margin:'0 auto 14px', animation:'aispin 0.75s linear infinite'
              }} />
              <div style={{ color:'#6B7280', fontSize:14 }}>Generating with AI...</div>
              <style>{"@keyframes aispin{to{transform:rotate(360deg)}}"}</style>
            </div>
          )}

          {/* Result */}
          {aiResult && !loading && (
            <div style={{ padding:'20px 24px 0' }}>
              <div style={{ fontSize:11, fontWeight:700, color:'#6B7280', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:8 }}>
                AI Result
              </div>
              <div style={{
                background:'#F0FDF4', border:'1px solid #BBF7D0', borderRadius:8,
                padding:14, fontSize:14, color:'#166534', lineHeight:1.65,
                whiteSpace:'pre-wrap', maxHeight:190, overflowY:'auto'
              }}>{aiResult}</div>
            </div>
          )}
          <div style={{ height:20 }} />
        </div>

        {/* Footer */}
        <div style={{
          display:'flex', justifyContent:'flex-end', gap:12,
          padding:'16px 24px', borderTop:'1px solid #E5E7EB',
          background:'#F9FAFB', flexShrink:0
        }}>
          <button onClick={onDiscard} style={{
            padding:'9px 20px', borderRadius:8, border:'1.5px solid #D1D5DB',
            background:'#fff', color:'#374151', fontSize:14, fontWeight:500, cursor:'pointer'
          }}>Discard</button>
          <button onClick={onReplace} disabled={!aiResult||loading} style={{
            padding:'9px 22px', borderRadius:8, border:'none',
            background: aiResult&&!loading ? 'linear-gradient(135deg,#1E40AF,#3B82F6)' : '#D1D5DB',
            color: aiResult&&!loading ? '#fff' : '#9CA3AF',
            fontSize:14, fontWeight:600,
            cursor: aiResult&&!loading ? 'pointer' : 'not-allowed'
          }}>Replace Selection</button>
        </div>
      </div>
    </div>
  );
};

export default AIWriterModal;
