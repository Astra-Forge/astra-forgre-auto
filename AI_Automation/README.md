# AI Automation Studio

Electron desktop app scaffold for recording and replaying web workflows. This MVP focuses on web automation first, while keeping the structure open for later desktop recording, OCR, self-healing selectors, and richer validation logic.

## What is included

- Electron main window with a React/Vite renderer
- A separate recording window for arbitrary web pages
- Web event capture for click, input, Enter key, and scroll
- JSON workflow storage in memory and export to file
- Scenario, preconditions, recognition data, and expected-vs-actual comparison fields
- Playwright-based replay engine for recorded flows

## Project structure

- `electron/main.cjs` - Electron main process, window lifecycle, recording state, and replay engine
- `electron/preload.cjs` - bridge API for the app UI
- `electron/recorder-preload.cjs` - recorder injected into the target browser window
- `src/renderer/` - React UI for workflow control and JSON preview

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Install the Chromium browser for Playwright:

```bash
npx playwright install chromium
```

3. Start development mode:

```bash
npm run dev
```

## Notes

- The current MVP records web actions only.
- Desktop-wide recording, OCR, and accessibility-based replay are intended as later phases.
- The workflow schema is organized around scenario -> preconditions -> user actions -> recognition data -> expected vs actual comparison.
- The recorder uses simple selector heuristics; this is a starting point for more resilient targets and self-healing logic.
