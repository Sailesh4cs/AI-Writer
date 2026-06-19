# Contentful AI Writer Extension

A Chrome Manifest V3 extension that adds AI writing capabilities directly to the Contentful Web App (`app.contentful.com`), without requiring any changes to Contentful field definitions.

## Architecture & Security Model

This extension operates as a standalone UI layer over the Contentful single-page application. 

### Security & Authentication
1. **No Client Secrets**: The extension contains no API keys or Azure OpenAI credentials. All LLM calls are routed through your backend API.
2. **Strict Origin Constraint**: The extension's manifest restricts it to run **only** on `https://app.contentful.com/*`.
3. **Session-based Identity Validation**: The extension automatically extracts the user's email address from Contentful's existing Auth0 session (`localStorage`).
4. **Hard Validation Gate**: On page load, the extension sends the extracted email to the backend (`/api/assistant/validate`). If the backend rejects the user (or no session is found), the extension stays completely silent. The AI floating menu will never appear for unauthorized users.

### DOM Isolation
All extension UI elements (floating menu, action panel) are rendered inside **Shadow DOM** roots attached to `document.body`. This guarantees that:
- Contentful's CSS cannot break the extension UI.
- The extension's CSS cannot break Contentful's layout.

---

## Local Development & Testing

### 1. Install Dependencies
```bash
cd extension
npm install
```

### 2. Run the Build (Watch Mode)
```bash
npm run dev
```
This runs `esbuild` in watch mode. Any changes to TypeScript files will instantly rebuild into the `dist/` folder.

### 3. Load the Extension in Chrome
1. Open Chrome and go to `chrome://extensions/`
2. Toggle **Developer mode** (top right corner).
3. Click **Load unpacked** (top left).
4. Select the `contentful-ai-writer-app/extension/dist` folder.
*(Note: If you make changes to the code while `npm run dev` is running, you must click the "Reload" icon on the extension card in `chrome://extensions` to see the changes).*

### 4. Run the Mock Backend
To test the extension UI without needing the real Azure backend running:
```bash
npm run mock
```
This starts a local Node.js server on `http://localhost:7024` that mocks both the `/validate` and `/aiwriter` endpoints.

### 5. Test in Contentful
1. Open `https://app.contentful.com` and log in.
2. Open an Entry that contains text fields (Short text, Long text, or Rich text).
3. Highlight some text inside a field.
4. The floating AI action menu should appear. Click "Improve Writing".
5. The AI panel will open, show a loading spinner, and return a mocked response.
6. Click "Replace" to inject the text into the Contentful field.

---

## Known Limitations & Risks

### ContentEditable / Rich Text (Slate.js)
Contentful's rich text editor uses Slate.js, which manages a Virtual DOM. The extension uses the browser's native `Range` and `Selection` APIs to replace text inside `contenteditable` nodes. 
- **Formatting Loss**: The extension deliberately inserts plain text nodes. If a user selects a block of text containing bold/italic/links, that formatting will be stripped during replacement. This is a security choice to avoid HTML injection.
- **Slate Sync Issues**: Because Slate tracks keystrokes rather than DOM mutations, replacing text programmatically via DOM methods can sometimes cause Slate's internal model to fall out of sync with the visual DOM. The extension dispatches an `InputEvent` to mitigate this, but users may occasionally need to type a character to force Slate to sync.

### DOM Heuristics
The extension relies on DOM structures to extract metadata (like field labels, Content Type IDs from URLs, and Locale attributes). Contentful may change these undocumented structures in future web app releases, which would cause the `contextExtractor.ts` to return `null` for some fields. The AI payload will still function, but with less context.
