const { ipcRenderer } = require('electron');

function escapeCssValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildSelector(element) {
  if (!element || element.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const tagName = element.tagName.toLowerCase();
  if (element.id) {
    return `#${CSS.escape(element.id)}`;
  }

  const preferredAttributes = ['data-testid', 'data-test', 'aria-label', 'name', 'placeholder', 'title'];
  for (const attribute of preferredAttributes) {
    const value = element.getAttribute(attribute);
    if (value) {
      return `${tagName}[${attribute}="${escapeCssValue(value)}"]`;
    }
  }

  const path = [];
  let current = element;

  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let selector = current.tagName.toLowerCase();
    const parent = current.parentElement;

    if (parent) {
      const siblings = Array.from(parent.children).filter((node) => node.tagName === current.tagName);
      if (siblings.length > 1) {
        selector += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
    }

    path.unshift(selector);
    if (path.length >= 4 || current === document.body) {
      break;
    }

    current = current.parentElement;
  }

  return path.join(' > ');
}

function isTextField(element) {
  if (!element || element.nodeType !== Node.ELEMENT_NODE) {
    return false;
  }

  const tagName = element.tagName.toLowerCase();
  return tagName === 'input' || tagName === 'textarea' || element.isContentEditable;
}

function sendStep(step) {
  ipcRenderer.send('workflow-step', step);
}

function describeElement(element) {
  return {
    selector: buildSelector(element),
    tagName: element?.tagName?.toLowerCase?.() || '',
    text: element?.innerText?.trim?.() || '',
    value: element?.value ?? '',
    role: element?.getAttribute?.('role') || '',
    name: element?.getAttribute?.('name') || '',
    ariaLabel: element?.getAttribute?.('aria-label') || '',
    placeholder: element?.getAttribute?.('placeholder') || '',
    title: element?.getAttribute?.('title') || '',
  };
}

function attachRecorder() {
  if (window.__aiAutomationRecorderInstalled) {
    return;
  }

  window.__aiAutomationRecorderInstalled = true;

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button, a, input, textarea, select, [role="button"]') || event.target : null;
    if (!target) {
      return;
    }

    sendStep({
      type: 'click',
      userAction: `Click ${target.innerText?.trim() || target.getAttribute('aria-label') || target.tagName.toLowerCase()}`,
      recognition: describeElement(target),
      url: window.location.href,
      timestamp: new Date().toISOString(),
    });
  }, true);

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!isTextField(target)) {
      return;
    }

    sendStep({
      type: 'fill',
      userAction: `Fill ${target.getAttribute('name') || target.getAttribute('placeholder') || target.tagName.toLowerCase()}`,
      recognition: describeElement(target),
      url: window.location.href,
      timestamp: new Date().toISOString(),
    });
  }, true);

  document.addEventListener('keydown', (event) => {
    if (!(event.target instanceof Element) || !isTextField(event.target)) {
      return;
    }

    if (event.key !== 'Enter') {
      return;
    }

    sendStep({
      type: 'press',
      userAction: `Press ${event.key}`,
      recognition: describeElement(event.target),
      key: 'Enter',
      url: window.location.href,
      timestamp: new Date().toISOString(),
    });
  }, true);

  let scrollTimer = null;
  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      sendStep({
        type: 'scroll',
        userAction: 'Scroll page',
        recognition: {
          selector: buildSelector(document.body),
          tagName: 'body',
          text: document.title || '',
          value: '',
          role: 'document',
          name: '',
          ariaLabel: '',
          placeholder: '',
          title: document.title || '',
        },
        x: window.scrollX,
        y: window.scrollY,
        url: window.location.href,
        timestamp: new Date().toISOString(),
      });
    }, 250);
  }, { passive: true });
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  attachRecorder();
} else {
  window.addEventListener('DOMContentLoaded', attachRecorder, { once: true });
}
