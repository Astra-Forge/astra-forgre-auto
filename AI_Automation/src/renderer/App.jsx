import React, { useEffect, useMemo, useRef, useState } from 'react';

const defaultWorkflow = {
  id: 'workflow-preview',
  name: 'Untitled workflow',
  scenario: 'Untitled scenario',
  startUrl: 'https://example.com',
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

function getAppBridge() {
  return window.appBridge;
}

function buildMetadataSignature({
  name,
  scenario,
  preconditionsText,
  urlIncludes,
  titleIncludes,
  note,
}) {
  return JSON.stringify({
    name: String(name || '').trim(),
    scenario: String(scenario || '').trim(),
    preconditionsText: String(preconditionsText || '').trim(),
    urlIncludes: String(urlIncludes || '').trim(),
    titleIncludes: String(titleIncludes || '').trim(),
    note: String(note || '').trim(),
  });
}

function StepCard({ step, index }) {
  const recognition = step.recognition || {};

  return (
    <article className="step-card">
      <div className="step-card__index">{index + 1}</div>
      <div className="step-card__body">
        <div className="step-card__title">{step.userAction || step.type}</div>
        <div className="step-card__meta">{recognition.selector || step.url || 'No selector'}</div>
        <div className="step-card__summary">
          <span>{step.type}</span>
          <span>{recognition.tagName || 'unknown element'}</span>
        </div>
        <pre className="step-card__payload">{JSON.stringify(step, null, 2)}</pre>
      </div>
    </article>
  );
}

export default function App() {
  const [workflow, setWorkflow] = useState(defaultWorkflow);
  const [status, setStatus] = useState('idle');
  const [targetUrl, setTargetUrl] = useState('https://example.com');
  const [workflowName, setWorkflowName] = useState(defaultWorkflow.name);
  const [scenario, setScenario] = useState(defaultWorkflow.scenario);
  const [preconditionsText, setPreconditionsText] = useState(defaultWorkflow.preconditions.join('\n'));
  const [expectedUrlIncludes, setExpectedUrlIncludes] = useState(defaultWorkflow.expectedOutcome.urlIncludes);
  const [expectedTitleIncludes, setExpectedTitleIncludes] = useState(defaultWorkflow.expectedOutcome.titleIncludes);
  const [expectedNote, setExpectedNote] = useState(defaultWorkflow.expectedOutcome.note);
  const [autoRunAfterRecording, setAutoRunAfterRecording] = useState(true);
  const [busy, setBusy] = useState(false);
  const syncSignatureRef = useRef('');

  const stepCount = useMemo(() => workflow.steps.length, [workflow.steps]);
  const metadataSignature = useMemo(
    () =>
      buildMetadataSignature({
        name: workflowName,
        scenario,
        preconditionsText,
        urlIncludes: expectedUrlIncludes,
        titleIncludes: expectedTitleIncludes,
        note: expectedNote,
      }),
    [workflowName, scenario, preconditionsText, expectedUrlIncludes, expectedTitleIncludes, expectedNote],
  );

  useEffect(() => {
    const bridge = getAppBridge();
    if (!bridge) {
      return undefined;
    }

    return bridge.onWorkflowUpdate((state) => {
      setWorkflow(state.workflow);
      setStatus(state.status);
      setWorkflowName(state.workflow.name);
      setScenario(state.workflow.scenario || defaultWorkflow.scenario);
      setPreconditionsText((state.workflow.preconditions || []).join('\n'));
      setTargetUrl(state.workflow.startUrl);
      setExpectedUrlIncludes(state.workflow.expectedOutcome?.urlIncludes || '');
      setExpectedTitleIncludes(state.workflow.expectedOutcome?.titleIncludes || '');
      setExpectedNote(state.workflow.expectedOutcome?.note || '');
      setBusy(state.status !== 'idle');
      syncSignatureRef.current = buildMetadataSignature({
        name: state.workflow.name,
        scenario: state.workflow.scenario,
        preconditionsText: (state.workflow.preconditions || []).join('\n'),
        urlIncludes: state.workflow.expectedOutcome?.urlIncludes,
        titleIncludes: state.workflow.expectedOutcome?.titleIncludes,
        note: state.workflow.expectedOutcome?.note,
      });
    });
  }, []);

  useEffect(() => {
    if (metadataSignature === syncSignatureRef.current) {
      return undefined;
    }

    const timer = setTimeout(() => {
      const bridge = getAppBridge();
      if (!bridge) {
        return;
      }

      bridge.updateMetadata({
        name: workflowName,
        scenario,
        preconditionsText,
        expectedOutcome: {
          urlIncludes: expectedUrlIncludes,
          titleIncludes: expectedTitleIncludes,
          note: expectedNote,
        },
      });

      syncSignatureRef.current = metadataSignature;
    }, 250);

    return () => clearTimeout(timer);
  }, [metadataSignature, workflowName, scenario, preconditionsText, expectedUrlIncludes, expectedTitleIncludes, expectedNote]);

  async function startRecording() {
    setBusy(true);
    const bridge = getAppBridge();
    if (!bridge) {
      return;
    }

    await bridge.startRecording({
      startUrl: targetUrl,
      name: workflowName,
      scenario,
      preconditionsText,
      expectedOutcome: {
        urlIncludes: expectedUrlIncludes,
        titleIncludes: expectedTitleIncludes,
        note: expectedNote,
      },
    });
  }

  async function stopRecording() {
    const bridge = getAppBridge();
    if (!bridge) {
      return;
    }

    await bridge.stopRecording();

    if (autoRunAfterRecording) {
      window.setTimeout(() => {
        replayWorkflow();
      }, 250);
    }
  }

  async function replayWorkflow() {
    const bridge = getAppBridge();
    if (!bridge) {
      return;
    }

    await bridge.replayWorkflow();
  }

  async function downloadWorkflow() {
    const json = JSON.stringify(workflow, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${workflow.name || 'workflow'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function openExample() {
    const bridge = getAppBridge();
    if (!bridge) {
      return;
    }

    await bridge.openExternal('https://example.com');
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand__badge">AI Automation Studio</div>
          <h1>Record once. Replay fast.</h1>
          <p>
            MVP web recorder cho Electron, nền tảng để mở rộng sang desktop, OCR và self-healing sau này.
          </p>
        </div>

        <div className="panel">
          <label className="field">
            <span>Tên workflow</span>
            <input value={workflowName} onChange={(event) => setWorkflowName(event.target.value)} placeholder="Invoice flow" />
          </label>

          <label className="field">
            <span>URL bắt đầu</span>
            <input value={targetUrl} onChange={(event) => setTargetUrl(event.target.value)} placeholder="https://example.com" />
          </label>

          <label className="field">
            <span>Scenario</span>
            <textarea value={scenario} onChange={(event) => setScenario(event.target.value)} placeholder="Login and submit invoice" rows={3} />
          </label>

          <label className="field">
            <span>Preconditions</span>
            <textarea
              value={preconditionsText}
              onChange={(event) => setPreconditionsText(event.target.value)}
              placeholder="User is authenticated\nTest data is ready"
              rows={4}
            />
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={autoRunAfterRecording}
              onChange={(event) => setAutoRunAfterRecording(event.target.checked)}
            />
            <span>Tự chạy ngay sau khi dừng ghi</span>
          </label>

          <div className="compare-form">
            <label className="field">
              <span>Expected URL contains</span>
              <input value={expectedUrlIncludes} onChange={(event) => setExpectedUrlIncludes(event.target.value)} placeholder="/success" />
            </label>

            <label className="field">
              <span>Expected title contains</span>
              <input value={expectedTitleIncludes} onChange={(event) => setExpectedTitleIncludes(event.target.value)} placeholder="Invoice created" />
            </label>

            <label className="field">
              <span>Expected note</span>
              <textarea value={expectedNote} onChange={(event) => setExpectedNote(event.target.value)} placeholder="Toast message should confirm submission" rows={3} />
            </label>
          </div>

          <div className="button-row">
            <button className="primary" onClick={startRecording} disabled={busy}>
              Start recording
            </button>
            <button onClick={stopRecording} disabled={status !== 'recording'}>
              Stop
            </button>
          </div>

          <div className="button-row">
            <button onClick={replayWorkflow} disabled={stepCount === 0 || status === 'recording'}>
              Replay
            </button>
            <button onClick={downloadWorkflow} disabled={stepCount === 0}>
              Export JSON
            </button>
          </div>

          <div className="button-row">
            <button className="ghost" onClick={openExample}>
              Open example site
            </button>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span>Status</span>
            <strong>{status}</strong>
          </div>
          <div className="stat-card">
            <span>Steps</span>
            <strong>{stepCount}</strong>
          </div>
        </div>

        <div className="hint">
          Record web actions in a separate browser window. The workflow now stores scenario, preconditions, recognition data, and expected-vs-actual comparison fields.
        </div>
      </aside>

      <main className="workspace">
        <section className="hero">
          <div>
            <span className="eyebrow">Workflow JSON</span>
            <h2>{workflow.name}</h2>
            <p>
              Scenario: <strong>{workflow.scenario}</strong>
            </p>
            <p>
              Current flow target: <strong>{workflow.startUrl}</strong>
            </p>
          </div>
          <pre className="json-preview">{JSON.stringify(workflow, null, 2)}</pre>
        </section>

        <section className="comparison-grid">
          <article className="comparison-card">
            <span className="eyebrow">Mong muốn</span>
            <h3>Expected</h3>
            <p>
              URL contains: <strong>{expectedUrlIncludes || 'not set'}</strong>
            </p>
            <p>
              Title contains: <strong>{expectedTitleIncludes || 'not set'}</strong>
            </p>
            <p className="comparison-card__note">{expectedNote || 'No expectation note yet.'}</p>
          </article>

          <article className="comparison-card">
            <span className="eyebrow">Thực tế</span>
            <h3>Actual</h3>
            <p>
              URL: <strong>{workflow.actualOutcome?.url || 'Not replayed yet'}</strong>
            </p>
            <p>
              Title: <strong>{workflow.actualOutcome?.title || 'Not replayed yet'}</strong>
            </p>
            <p className="comparison-card__note">Captured at: {workflow.actualOutcome?.capturedAt || 'pending'}</p>
          </article>

          <article className={`comparison-card ${workflow.comparison?.passed ? 'comparison-card--pass' : workflow.comparison ? 'comparison-card--fail' : ''}`}>
            <span className="eyebrow">So sánh</span>
            <h3>{workflow.comparison ? (workflow.comparison.passed ? 'Matched' : 'Mismatch') : 'Waiting for replay'}</h3>
            {workflow.comparison?.checks?.length ? (
              <div className="comparison-checks">
                {workflow.comparison.checks.map((check) => (
                  <div key={check.key} className="comparison-check">
                    <strong>{check.key}</strong>
                    <span>{check.passed ? 'PASS' : 'FAIL'}</span>
                    <small>Expected: {check.expected}</small>
                    <small>Actual: {check.actual}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="comparison-card__note">Run replay to generate comparison results.</p>
            )}
          </article>
        </section>

        <section className="timeline">
          <div className="timeline__header">
            <h3>Recorded steps</h3>
            <span>{stepCount} actions</span>
          </div>

          {workflow.steps.length === 0 ? (
            <div className="empty-state">
              Start recording to capture your first click or input. The steps will appear here immediately.
            </div>
          ) : (
            <div className="step-list">
              {workflow.steps.map((step, index) => (
                <StepCard key={`${step.type}-${index}-${step.timestamp || ''}`} step={step} index={index} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
