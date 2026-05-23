const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, app, ipcMain, shell } = require('electron');
const { chromium } = require('playwright');

const isDev = !app.isPackaged;
const windows = {
  main: null,
  recorder: null,
};

const state = {
  workflow: createEmptyWorkflow('https://example.com'),
  status: 'idle',
};

function createEmptyWorkflow(startUrl) {
  return {
    id: `workflow-${Date.now()}`,
    name: 'Untitled workflow',
    scenario: 'Untitled scenario',
    startUrl,
    createdAt: new Date().toISOString(),
    preconditions: ['User is on the target page', 'The test account or test data is available'],
    expectedOutcome: {
      urlIncludes: '',
      titleIncludes: '',
      note: '',
    },
    actualOutcome: null,
    comparison: null,
    steps: [],
  };
}

function getRendererUrl() {
  if (isDev) {
    return 'http://localhost:5173';
  }

  return pathToFileURL(path.join(app.getAppPath(), 'dist', 'index.html')).href;
}

function createMainWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    backgroundColor: '#07111d',
    title: 'AI Automation Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadURL(getRendererUrl());

  mainWindow.on('closed', () => {
    if (windows.main === mainWindow) {
      windows.main = null;
    }
  });

  return mainWindow;
}

function createRecorderWindow(url) {
  if (windows.recorder && !windows.recorder.isDestroyed()) {
    windows.recorder.close();
  }

  const recorderWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    title: 'Recording target',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'recorder-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  recorderWindow.loadURL(url);

  recorderWindow.on('closed', () => {
    if (windows.recorder === recorderWindow) {
      windows.recorder = null;
    }
    setStatus('idle');
  });

  windows.recorder = recorderWindow;
  return recorderWindow;
}

function broadcastState() {
  if (windows.main && !windows.main.isDestroyed()) {
    windows.main.webContents.send('workflow:update', state);
  }
}

function setStatus(status) {
  state.status = status;
  broadcastState();
}

function normalizeUrl(input) {
  const value = String(input || '').trim();
  if (!value) {
    return 'https://example.com';
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

function cloneStep(step) {
  return JSON.parse(JSON.stringify(step));
}

function appendStep(step) {
  state.workflow.steps.push(cloneStep(step));
  broadcastState();
}

function updateWorkflowMetadata(payload = {}) {
  if (typeof payload.name === 'string') {
    state.workflow.name = payload.name.trim() || state.workflow.name;
  }

  if (typeof payload.scenario === 'string') {
    state.workflow.scenario = payload.scenario.trim() || state.workflow.scenario;
  }

  if (typeof payload.preconditionsText === 'string') {
    state.workflow.preconditions = payload.preconditionsText
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (payload.expectedOutcome) {
    state.workflow.expectedOutcome = {
      ...state.workflow.expectedOutcome,
      ...payload.expectedOutcome,
    };
  }

  broadcastState();
}

function compareOutcome(expectedOutcome, actualOutcome) {
  const checks = [];
  const expectedUrl = expectedOutcome?.urlIncludes?.trim();
  const expectedTitle = expectedOutcome?.titleIncludes?.trim();

  if (expectedUrl) {
    checks.push({
      key: 'urlIncludes',
      expected: expectedUrl,
      actual: actualOutcome.url,
      passed: actualOutcome.url.includes(expectedUrl),
    });
  }

  if (expectedTitle) {
    checks.push({
      key: 'titleIncludes',
      expected: expectedTitle,
      actual: actualOutcome.title,
      passed: actualOutcome.title.includes(expectedTitle),
    });
  }

  return {
    passed: checks.length === 0 ? true : checks.every((check) => check.passed),
    checks,
  };
}

async function replayWorkflow(workflow) {
  const browser = await chromium.launch({
    headless: false,
  });

  try {
    const page = await browser.newPage({
      viewport: {
        width: 1440,
        height: 900,
      },
    });

    await page.goto(workflow.startUrl, { waitUntil: 'domcontentloaded' });

    for (const step of workflow.steps) {
      await performStep(page, step);
      await page.waitForTimeout(step.pauseMs ?? 250);
    }

    const actualOutcome = {
      url: page.url(),
      title: await page.title(),
      capturedAt: new Date().toISOString(),
    };

    state.workflow.actualOutcome = actualOutcome;
    state.workflow.comparison = compareOutcome(workflow.expectedOutcome, actualOutcome);
    broadcastState();
  } finally {
    await browser.close();
  }
}

async function performStep(page, step) {
  const selector = step.selector || step.recognition?.selector || '';
  const locator = selector ? page.locator(selector).first() : null;

  switch (step.type) {
    case 'click':
      if (locator) {
        await locator.click({ timeout: 10000 });
      }
      return;
    case 'fill':
      if (locator) {
        await locator.fill(step.value ?? '', { timeout: 10000 });
      }
      return;
    case 'press':
      if (locator) {
        await locator.press(step.key ?? 'Enter', { timeout: 10000 });
      }
      return;
    case 'scroll':
      await page.evaluate(({ x, y }) => {
        window.scrollTo(x ?? 0, y ?? 0);
      }, { x: step.x, y: step.y });
      return;
    case 'wait':
      await page.waitForTimeout(step.durationMs ?? 1000);
      return;
    default:
      return;
  }
}

ipcMain.handle('workflow:start-recording', async (_event, payload) => {
  const startUrl = normalizeUrl(payload?.startUrl);
  state.workflow = createEmptyWorkflow(startUrl);
  state.workflow.name = payload?.name?.trim() || state.workflow.name;
  state.workflow.scenario = payload?.scenario?.trim() || state.workflow.scenario;
  if (typeof payload?.preconditionsText === 'string') {
    state.workflow.preconditions = payload.preconditionsText
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (payload?.expectedOutcome) {
    state.workflow.expectedOutcome = {
      ...state.workflow.expectedOutcome,
      ...payload.expectedOutcome,
    };
  }
  setStatus('recording');
  createRecorderWindow(startUrl);
  broadcastState();
  return state.workflow;
});

ipcMain.handle('workflow:update-metadata', async (_event, payload) => {
  updateWorkflowMetadata(payload);
  return state.workflow;
});

ipcMain.handle('workflow:stop-recording', async () => {
  if (windows.recorder && !windows.recorder.isDestroyed()) {
    windows.recorder.close();
  }

  setStatus('idle');
  return state.workflow;
});

ipcMain.handle('workflow:replay', async () => {
  setStatus('playing');
  try {
    await replayWorkflow(state.workflow);
    return { ok: true };
  } finally {
    setStatus('idle');
  }
});

ipcMain.handle('workflow:export', async () => {
  return state.workflow;
});

ipcMain.handle('shell:open-external', async (_event, url) => {
  await shell.openExternal(url);
  return true;
});

ipcMain.on('workflow-step', (_event, step) => {
  if (state.status !== 'recording') {
    return;
  }

  appendStep(step);
});

ipcMain.on('workflow:rename', (_event, name) => {
  state.workflow.name = String(name || '').trim() || state.workflow.name;
  broadcastState();
});

app.whenReady().then(() => {
  windows.main = createMainWindow();
  broadcastState();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      windows.main = createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
