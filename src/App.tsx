import React, { useEffect, useState } from 'react';
import ConfigScreen from './locations/ConfigScreen';
import Field from './locations/Field';

// Detect if running inside Contentful iframe or directly in browser
const isInsideContentful = (): boolean => {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true; // cross-origin means we are in an iframe
  }
};

const NotInContentful: React.FC = () => (
  <div style={{
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', height: '100vh', padding: 40,
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    background: '#F9FAFB', textAlign: 'center'
  }}>
    <span style={{ fontSize: 52, marginBottom: 20 }}>🤖</span>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: '#111827', margin: '0 0 12px' }}>
      Contentful AI Writer App
    </h1>
    <p style={{ fontSize: 15, color: '#6B7280', maxWidth: 480, lineHeight: 1.6, margin: '0 0 32px' }}>
      This app must be loaded inside <strong>Contentful</strong>. You cannot open it directly in a browser tab.
    </p>
    <div style={{
      background: '#fff', border: '1px solid #E5E7EB', borderRadius: 12,
      padding: '24px 32px', maxWidth: 520, textAlign: 'left'
    }}>
      <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: '#374151' }}>
        How to set up:
      </h3>
      <ol style={{ margin: 0, paddingLeft: 20, color: '#374151', fontSize: 14, lineHeight: 2 }}>
        <li>Keep this dev server running on <code style={{ background: '#F3F4F6', padding: '2px 6px', borderRadius: 4 }}>http://localhost:3001</code></li>
        <li>Go to <strong>Contentful → Apps → Manage Apps → Create App</strong></li>
        <li>Set App URL to <code style={{ background: '#F3F4F6', padding: '2px 6px', borderRadius: 4 }}>http://localhost:3001</code></li>
        <li>Enable locations: <strong>App config screen</strong> + <strong>Entry field (Long text)</strong></li>
        <li>Save &amp; Install the app in your space</li>
        <li>Assign it to a Long text field via <strong>Content Model → Appearance</strong></li>
      </ol>
    </div>
  </div>
);

const App: React.FC = () => {
  const [sdk, setSdk] = useState<any>(null);
  const [inContentful] = useState<boolean>(isInsideContentful());

  useEffect(() => {
    if (!inContentful) return;

    try {
      const initFn = (window as any).contentfulApp?.init || (window as any).contentfulExtension?.init;
      if (initFn) {
        initFn((sdkInstance: any) => {
          setSdk(sdkInstance);
        });
      } else {
        console.error('Contentful SDK script not found on window.');
      }
    } catch (err: any) {
      console.error('SDK init failed:', err);
    }
  }, [inContentful]);

  if (!inContentful) {
    return <NotInContentful />;
  }

  if (!sdk) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', color: '#6B7280', fontSize: 15, fontFamily: 'sans-serif'
      }}>
        Loading AI Writer...
      </div>
    );
  }

  const loc = sdk.location;

  if (loc.is('app-config')) {
    return <ConfigScreen sdk={sdk} />;
  }

  if (loc.is('entry-field')) {
    return <Field sdk={sdk} />;
  }

  return <div style={{ padding: 20, fontFamily: 'sans-serif' }}>Unsupported location</div>;
};

export default App;
