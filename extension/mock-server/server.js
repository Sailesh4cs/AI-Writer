import http from 'http';

// ─────────────────────────────────────────────────────────────────────────────
// Simple Mock Backend for Extension Development
// No dependencies required. Run with: node mock-server/server.js
// ─────────────────────────────────────────────────────────────────────────────

const PORT = 7024;

// Add any emails here to simulate the "allowlist"
const AUTHORIZED_EMAILS = [
  'admin@contentful.com',
  'editor@company.com'
];

const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // ── Route: /api/assistant/validate ──────────────────────────────────────
  if (req.method === 'POST' && req.url === '/api/assistant/validate') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        console.log('\n[Validate] Received request:', payload);
        
        // Mock authorization logic:
        // Accept ANY email that contains "@" for local testing ease, OR enforce the list.
        // We'll enforce a fake list, but auto-approve any string containing 'test' or '@'
        const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
        
        const isAllowed = email.includes('@'); // For local mock, accept any valid-looking email
        
        if (isAllowed) {
          console.log(`[Validate] ✅ Authorized: ${email}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            authorized: true,
            userId: email.split('@')[0],
            role: 'editor'
          }));
        } else {
          console.log(`[Validate] ❌ Rejected: ${email}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            authorized: false,
            reason: 'email_not_allowed'
          }));
        }
      } catch (err) {
        res.writeHead(400);
        res.end(JSON.stringify({ authorized: false, reason: 'bad_request' }));
      }
    });
    return;
  }

  // ── Route: /api/assistant/aiwriter ──────────────────────────────────────
  if (req.method === 'POST' && req.url === '/api/assistant/aiwriter') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        console.log('\n[AI Writer] Received request:', JSON.stringify(payload, null, 2));

        const action = payload.action;
        const text = payload.selectedText || '';
        let result = '';

        // Simulate 1.5s delay for realistic UI feeling
        setTimeout(() => {
          switch (action) {
            case 'improve_writing':
              result = `✨ [Improved]: ${text}\n\n(This is a mocked response from the local development server)`;
              break;
            case 'make_shorter':
              result = `[Short]: ${text.substring(0, Math.floor(text.length / 2))}`;
              break;
            case 'make_longer':
              result = `[Long]: ${text} ... and furthermore, the mock server has expanded upon this point significantly to demonstrate the UI handling longer text blocks effectively.`;
              break;
            case 'fix_grammar':
              result = `[Grammar Fixed]: ${text}`;
              break;
            case 'change_tone':
              result = `[Tone: ${payload.tone}]: ${text}`;
              break;
            default:
              result = `Unknown action: ${action}`;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            transformedText: result,
            metadata: { model: 'mock-local', tokensUsed: 42 }
          }));
        }, 1500);

      } catch (err) {
        res.writeHead(400);
        res.end('Invalid JSON');
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`\n🤖 Mock AI Backend running at http://localhost:${PORT}`);
  console.log(`Endpoints ready:`);
  console.log(`  - POST /api/assistant/validate`);
  console.log(`  - POST /api/assistant/aiwriter\n`);
});
