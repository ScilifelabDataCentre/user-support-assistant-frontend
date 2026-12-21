/**
 * Options page: the URL of the assistant backend (stored in storage.local).
 *
 * Saving a backend outside the manifest's host permissions asks the user for
 * access to it (the browser shows a prompt), so calls to it need no CORS setup.
 */
import { ApiError, checkHealth } from '@/lib/api/client';
import { DEFAULT_BACKEND_URL, LOCAL_BACKEND_URL } from '@/lib/constants';
import {
  backendUrlSetting,
  missingOrigins,
  normaliseBackendUrl,
  originPattern,
  requestOrigins,
} from '@/lib/settings';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in options/index.html`);
  return found as T;
}

const form = element<HTMLFormElement>('settings');
const input = element<HTMLInputElement>('backend-url');
const saveButton = element<HTMLButtonElement>('save');
const urlMessage = element('url-message');
const testResult = element('test-result');

/** The URL the extension uses now, and whether the browser lets it access that URL. */
let savedUrl = '';
let hasAccess = true;

/** The URL in the box, normalised; null if it is not valid. */
function enteredUrl(): string | null {
  try {
    return normaliseBackendUrl(input.value);
  } catch {
    return null;
  }
}

/**
 * Show whether the URL in the box is saved: on the line under the box, and on the
 * Save button, which turns into "✓ Saved" until the URL changes. The line is always
 * there, so nothing on the page moves.
 */
function renderSaveState(): void {
  const saved = enteredUrl() === savedUrl;
  if (saved && !hasAccess) {
    showUrlMessage(
      'problem',
      'Saved, but the extension may not access this URL yet. Click Save to grant access.',
    );
  } else if (saved) {
    showUrlMessage('saved', 'Saved');
  } else {
    showUrlMessage('unsaved', 'Unsaved changes');
  }
  const done = saved && hasAccess;
  saveButton.disabled = done;
  saveButton.textContent = done ? '✓ Saved' : 'Save';
}

/** The line under the URL box; style.css gives each state its colour. */
function showUrlMessage(state: 'saved' | 'unsaved' | 'problem', message: string): void {
  urlMessage.dataset.state = state;
  urlMessage.textContent = message;
}

/** The box under the buttons, only for Test connection. A symbol as well as the
 * colour, for those who cannot tell the colours apart. */
const TEST_SYMBOL = { success: '✓', warning: '⚠', error: '✗' };
type TestKind = keyof typeof TEST_SYMBOL;

function showTestResult(message: string, kind?: TestKind): void {
  testResult.className = kind ? `banner ${kind}` : 'status';
  testResult.textContent = kind ? `${TEST_SYMBOL[kind]} ${message}` : message;
}

/** The URL in the box, normalised; null (and a message) if it is not valid. */
function readInput(): string | null {
  try {
    return normaliseBackendUrl(input.value);
  } catch (error) {
    showUrlMessage(
      'problem',
      error instanceof Error ? `Not a valid URL: ${error.message}` : 'Not a valid URL.',
    );
    return null;
  }
}

async function save(): Promise<void> {
  const url = readInput();
  if (!url) return;
  // Ask first, still inside the click (Firefox needs that); granted origins are kept.
  hasAccess = await requestOrigins([originPattern(url)]);
  await backendUrlSetting.setValue(url);
  savedUrl = url;
  input.value = url;
  // "Save this URL first" is done.
  if (testResult.classList.contains('warning')) showTestResult('');
  renderSaveState();
}

async function test(): Promise<void> {
  const url = readInput();
  if (!url) return;
  if ((await missingOrigins([originPattern(url)])).length > 0) {
    showTestResult('Save this URL first, to allow the extension to access it.', 'warning');
    return;
  }
  const tested = input.value;
  showTestResult('Testing…');
  let message = `The assistant at ${url} is reachable.`;
  let kind: TestKind = 'success';
  try {
    await checkHealth(url);
  } catch (error) {
    message = error instanceof ApiError ? error.message : 'The test failed.';
    kind = 'error';
  }
  // The result says nothing about a URL entered while waiting for it.
  if (input.value === tested) showTestResult(message, kind);
}

/** Put `url` in the box; it is used once the user saves it. */
function fillIn(url: string): void {
  input.value = url;
  showTestResult('');
  renderSaveState();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void save();
});
input.addEventListener('input', () => {
  // The last result no longer holds for the URL in the box.
  showTestResult('');
  renderSaveState();
});
element('test').addEventListener('click', () => void test());
element('use-default').addEventListener('click', () => fillIn(DEFAULT_BACKEND_URL));
element('use-local').addEventListener('click', () => fillIn(LOCAL_BACKEND_URL));

async function load(): Promise<void> {
  savedUrl = await backendUrlSetting.getValue();
  hasAccess = (await missingOrigins([originPattern(savedUrl)])).length === 0;
  input.value = savedUrl;
  renderSaveState();
}

void load();
