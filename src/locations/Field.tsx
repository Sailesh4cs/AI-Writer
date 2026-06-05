import React, { useCallback, useEffect, useRef, useState } from 'react';
import AIWriterMenu from '../components/AIWriterMenu';
import AIWriterModal from '../components/AIWriterModal';
import { richTextToHtml, htmlToRichText, plainTextToRichText } from '../utils/richTextConverter';

const PROMPTS: Record<string, string> = {
  'Improve Writing': 'Improve the writing quality. Return only the improved text, no explanation: ',
  'Make Shorter': 'Make the following text shorter and more concise. Return only the result: ',
  'Make Longer': 'Expand the following text with more detail. Return only the result: ',
  'Fix Grammar': 'Fix all grammar and spelling errors. Return only the corrected text: ',
  'Change Tone (Professional)': 'Rewrite in a professional business tone. Return only the rewritten text: ',
  'Change Tone (Casual)': 'Rewrite in a casual friendly tone. Return only the rewritten text: ',
};

const Field: React.FC<{ sdk: any }> = ({ sdk }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const [menuVisible, setMenuVisible] = useState(false);
  const [menuTop, setMenuTop] = useState(0);
  const [menuLeft, setMenuLeft] = useState(0);
  const [selText, setSelText] = useState('');
  const [savedRange, setSavedRange] = useState<Range | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [isEmpty, setIsEmpty] = useState(true);

  useEffect(() => { sdk.window.startAutoResizer(); }, [sdk]);

  useEffect(() => {
    const v = sdk.field.getValue();
    if (v && editorRef.current) {
      // v is a Rich Text document — convert to HTML for contentEditable
      editorRef.current.innerHTML = richTextToHtml(v);
      setIsEmpty(false);
    }
  }, [sdk]);

  const handleEditorInput = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const isEmpty = editorRef.current.innerText.trim() === '';
    if (isEmpty) {
      sdk.field.removeValue();
    } else {
      // Convert contentEditable HTML → Contentful Rich Text document
      sdk.field.setValue(htmlToRichText(editorRef.current));
    }
    setIsEmpty(isEmpty);
  };

  const onMouseUp = useCallback(() => {
    setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) { setMenuVisible(false); return; }
      const text = sel.toString().trim();
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const cRect = containerRef.current?.getBoundingClientRect();
      if (!cRect) return;
      setSavedRange(range.cloneRange());
      setSelText(text);
      setMenuTop(rect.top - cRect.top - 52);
      setMenuLeft(rect.left - cRect.left);
      setMenuVisible(true);
    }, 20);
  }, []);

  const onMouseDown = useCallback((e: MouseEvent) => {
    const t = e.target as HTMLElement;
    if (!t.closest('.ai-writer-menu') && !t.closest('.ai-writer-modal')) setMenuVisible(false);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [onMouseUp, onMouseDown]);

  const openModal = () => { setMenuVisible(false); setAiResult(''); setModalOpen(true); };

  const runAction = async (action: string) => {
    setLoading(true); setAiResult('');

    const prompt = (PROMPTS[action] || '') + '"' + selText + '"';

    try {
      // Call My AI Portal Azure Function
      const res = await fetch('http://localhost:7024/api/assistant/aiwriter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temperature: 0.7,
          max_tokens: 1500,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error?.message || 'API error'); }
      const data = await res.json();
      // Handle both { result: "..." } and OpenAI choices shape
      const raw = data.result;
      // Portal wraps result as a JSON string — parse it if needed
      const parsed = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : raw;
      const messages = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.result)
          ? parsed.result
          : null;
      const text = messages
        ? (messages.find((m: any) => m.role === 'assistant')?.content ?? messages[messages.length - 1]?.content ?? '')
        : (typeof parsed === 'string' ? parsed : (data.choices?.[0]?.message?.content ?? ''));
      setAiResult(text.trim());

    } catch (err: any) {
      setAiResult('Error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const doReplace = () => {
    if (!aiResult || !savedRange) return;
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
      savedRange.deleteContents();
      savedRange.insertNode(document.createTextNode(aiResult));
      sel.removeAllRanges();
      // Save the updated content as a Rich Text document
      if (editorRef.current) {
        sdk.field.setValue(htmlToRichText(editorRef.current));
      }
    }
    setModalOpen(false); setAiResult(''); setSavedRange(null);
  };

  const toolbarBtn: React.CSSProperties = {
    padding: '4px 10px', border: '1px solid #E5E7EB',
    borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: 13, color: '#374151'
  };

  return (
    <div>
      {/* ── Editor container (position:relative only needed for the floating AIWriterMenu) ── */}
      <div ref={containerRef} style={{ position: 'relative' }}>
        {/* Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 10px', background: '#fff', border: '1px solid #D1D5DB', borderBottom: 'none', borderRadius: '6px 6px 0 0' }}>
          <button style={toolbarBtn} onMouseDown={e => { e.preventDefault(); document.execCommand('bold'); }}><b>B</b></button>
          <button style={toolbarBtn} onMouseDown={e => { e.preventDefault(); document.execCommand('italic'); }}><i>I</i></button>
          <button style={toolbarBtn} onMouseDown={e => { e.preventDefault(); document.execCommand('underline'); }}><u>U</u></button>
          <button style={toolbarBtn} onMouseDown={e => { e.preventDefault(); document.execCommand('insertUnorderedList'); }}>&#8226; List</button>
          <button style={toolbarBtn} onMouseDown={e => { e.preventDefault(); document.execCommand('insertOrderedList'); }}>1. List</button>
        </div>

        {/* Placeholder shown when editor is empty */}
        {isEmpty && (
          <div style={{
            position: 'absolute', top: 54, left: 17,
            color: '#9CA3AF', fontSize: 14, pointerEvents: 'none', userSelect: 'none'
          }}>
            Start typing here...
          </div>
        )}

        {/* Editable area */}
        <div
          ref={editorRef}
          contentEditable={true}
          suppressContentEditableWarning={true}
          onInput={handleEditorInput}
          style={{
            minHeight: 200, padding: 16,
            border: '1px solid #D1D5DB',
            borderRadius: '0 0 6px 6px',
            outline: 'none', fontSize: 14, lineHeight: 1.7,
            color: '#111827', background: '#fff'
          }}
        />

        {/* Floating selection menu */}
        {menuVisible && (
          <AIWriterMenu top={menuTop} left={menuLeft} onAIWriter={openModal} onClose={() => setMenuVisible(false)} />
        )}
      </div>

      {/* ── AI Writer panel — rendered BELOW the editor as an inline block      ──
           The iframe auto-resizer will expand to accommodate the full height,
           so no scrolling is ever needed.                                       ── */}
      {modalOpen && (
        <AIWriterModal
          selectedText={selText} aiResult={aiResult} loading={loading}
          onRunAction={runAction} onReplace={doReplace}
          onDiscard={() => { setModalOpen(false); setAiResult(''); }}
        />
      )}
    </div>
  );
};

export default Field;
