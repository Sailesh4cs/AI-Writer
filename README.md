# Contentful AI Writer App

A custom Contentful App that adds an AI Writer context menu to text fields.
Select text in the editor, then choose AI Writer from the popup menu.

## FIXED in this version
- Removed @contentful/field-editor-rich-text dependency (caused broken
  @contentful/f36-autocomplete@^6.9.1 peer dep error)
- Uses a lightweight built-in contenteditable editor instead
- Only 3 runtime dependencies: react, react-dom, react-scripts + @contentful/app-sdk

## Quick Start

  npm install
  npm start           # runs at http://localhost:3000

## Add OpenAI Key
Edit .env file:
  REACT_APP_OPENAI_API_KEY=sk-your-key-here

Or add it via the App Config screen inside Contentful.

## Register the App in Contentful
1. Apps > Manage Apps > Create App
2. App URL: http://localhost:3000
3. Locations: App configuration screen + Entry field (Short Text or Long Text)
4. Save and Install

## Assign to a field
Content Model > your content type > a Text field > Appearance > select this app

## Production Build
  npm run build
Upload build/ to Netlify, Vercel, or S3, then update App URL in Contentful.

## AI Actions Available
- Improve Writing
- Make Shorter
- Make Longer
- Fix Grammar
- Change Tone (Professional)
- Change Tone (Casual)
- Summarize
- Translate to Spanish
- Translate to French
