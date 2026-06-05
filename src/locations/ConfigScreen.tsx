import React, { useCallback, useEffect, useState } from 'react';
import { AppExtensionSDK } from '@contentful/app-sdk';

interface Params {
  openAiApiKey?: string;
  aiModel?: string;
}

const ACTIONS = [
  'Improve Writing', 'Make Shorter', 'Make Longer', 'Fix Grammar',
  'Change Tone (Professional)', 'Change Tone (Casual)',
  'Summarize', 'Translate to Spanish', 'Translate to French'
];

const ConfigScreen: React.FC<{ sdk: AppExtensionSDK }> = ({ sdk }) => {
  const [apiKey, setApiKey] = useState('');
  const [model,  setModel]  = useState('gpt-4');

  const onConfigure = useCallback(async () => ({
    parameters: { openAiApiKey: apiKey, aiModel: model }
  }), [apiKey, model]);

  useEffect(() => {
    sdk.app.onConfigure(() => onConfigure());
  }, [sdk, onConfigure]);

  useEffect(() => {
    (async () => {
      const p = await sdk.app.getParameters<Params>();
      if (p) {
        setApiKey(p.openAiApiKey || '');
        setModel(p.aiModel || 'gpt-4');
      }
      sdk.app.setReady();
    })();
  }, [sdk]);

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '10px 14px', borderRadius: 8,
    border: '1.5px solid #D1D5DB', fontSize: 14,
    fontFamily: 'inherit', boxSizing: 'border-box',
    outline: 'none', marginTop: 6
  };

  return (
    <div style={{ padding: 40, maxWidth: 680, margin: '0 auto', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <span style={{ fontSize: 32 }}>🤖</span>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#111827' }}>
            AI Writer — Configuration
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: '#6B7280' }}>
            Connect OpenAI to power AI Writer inside text fields
          </p>
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid #E5E7EB', margin: '24px 0' }} />

      <div style={{ marginBottom: 24 }}>
        <label style={{ fontWeight: 600, fontSize: 14, color: '#374151', display: 'block' }}>
          OpenAI API Key <span style={{ color: '#EF4444' }}>*</span>
        </label>
        <input
          type="password"
          value={apiKey}
          placeholder="sk-..."
          onChange={e => setApiKey(e.target.value)}
          style={inputStyle}
        />
        <p style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
          Stored securely in app installation parameters.
        </p>
      </div>

      <div style={{ marginBottom: 32 }}>
        <label style={{ fontWeight: 600, fontSize: 14, color: '#374151', display: 'block' }}>
          AI Model
        </label>
        <input
          type="text"
          value={model}
          placeholder="gpt-4"
          onChange={e => setModel(e.target.value)}
          style={inputStyle}
        />
        <p style={{ fontSize: 12, color: '#6B7280', marginTop: 4 }}>
          Recommended: <code>gpt-4</code> or <code>gpt-3.5-turbo</code>
        </p>
      </div>

      <div style={{ background: '#F9FAFB', borderRadius: 10, padding: 20, border: '1px solid #E5E7EB' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: '#374151' }}>
          Available AI Actions
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {ACTIONS.map(a => (
            <span key={a} style={{
              padding: '4px 12px', borderRadius: 20,
              background: '#EFF6FF', color: '#1D4ED8',
              fontSize: 13, fontWeight: 500, border: '1px solid #BFDBFE'
            }}>
              {a}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ConfigScreen;
