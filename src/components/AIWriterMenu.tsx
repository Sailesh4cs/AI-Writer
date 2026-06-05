import React from 'react';

interface Props {
  top: number;
  left: number;
  onAIWriter: () => void;
  onClose: () => void;
}

const AIWriterMenu: React.FC<Props> = ({ top, left, onAIWriter, onClose }) => {
  const base: React.CSSProperties = {
    display:'flex', alignItems:'center', gap:10, width:'100%',
    padding:'9px 16px', background:'transparent', border:'none',
    cursor:'pointer', textAlign:'left', fontSize:14, transition:'background 0.12s'
  };
  const over = (e: any, c: string) => { e.currentTarget.style.background = c; };

  return (
    <div className="ai-writer-menu" style={{
      position:'absolute', top, left, zIndex:9999,
      background:'#fff', border:'1px solid #E5E7EB',
      borderRadius:8, boxShadow:'0 4px 18px rgba(0,0,0,0.13)',
      padding:'4px 0', minWidth:168,
      fontFamily:'-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif'
    }}>
      <button style={{ ...base, color:'#111827' }}
        onMouseEnter={e => over(e,'#F9FAFB')} onMouseLeave={e => over(e,'transparent')}
        onClick={() => { document.execCommand('copy'); onClose(); }}>
        <span>📋</span><span>Copy</span>
      </button>
      <button style={{ ...base, color:'#111827' }}
        onMouseEnter={e => over(e,'#F9FAFB')} onMouseLeave={e => over(e,'transparent')}
        onClick={() => { document.execCommand('cut'); onClose(); }}>
        <span>✂️</span><span>Cut</span>
      </button>
      <div style={{ height:1, background:'#E5E7EB', margin:'4px 0' }} />
      <button style={{ ...base, color:'#2563EB', fontWeight:600 }}
        onMouseEnter={e => over(e,'#EFF6FF')} onMouseLeave={e => over(e,'transparent')}
        onClick={onAIWriter}>
        <span>🤖</span><span>AI Writer</span>
      </button>
    </div>
  );
};

export default AIWriterMenu;
