/**
 * Options page: the URL of the assistant backend and its API key (stored in
 * storage.local). Save saves both.
 *
 * Saving a backend outside the manifest's host permissions asks the user for
 * access to it (the browser shows a prompt), so calls to it need no CORS setup.
 *
 * Test connection tests the URL and the key in the boxes: GET /health (is the
 * backend reachable?), then GET /api/support/auth-check (does it take the key?).
 */
import { ApiError, checkApiKey, checkHealth } from '@/lib/api/client';
import { DEFAULT_BACKEND_URL, LOCAL_BACKEND_URL } from '@/lib/constants';
import {
  apiKeySetting,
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
const keyInput = element<HTMLInputElement>('api-key');
const showKeyButton = element<HTMLButtonElement>('show-key');
const saveButton = element<HTMLButtonElement>('save');
const urlMessage = element('url-message');
const testResult = element('test-result');

/** The URL and key the extension uses now, and whether the browser lets it access that URL. */
let savedUrl = '';
let savedKey = '';
let hasAccess = true;

/** The URL in the box, normalised; null if it is not valid. */
function enteredUrl(): string | null {
  try {
    return normaliseBackendUrl(input.value);
  } catch {
    return null;
  }
}

/** The key in the box, without the spaces a copy from a password manager may add. */
function enteredKey(): string {
  return keyInput.value.trim();
}

/**
 * Show whether the URL and key in the boxes are saved: on the line under the boxes,
 * and on the Save button, which turns into "✓ Saved" until one of them changes. The
 * line is always there, so nothing on the page moves.
 */
function renderSaveState(): void {
  const saved = enteredUrl() === savedUrl && enteredKey() === savedKey;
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
  const key = enteredKey();
  // Ask first, still inside the click (Firefox needs that); granted origins are kept.
  hasAccess = await requestOrigins([originPattern(url)]);
  await backendUrlSetting.setValue(url);
  await apiKeySetting.setValue(key);
  savedUrl = url;
  savedKey = key;
  input.value = url;
  keyInput.value = key;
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
  const testedUrl = input.value;
  const testedKey = keyInput.value;
  showTestResult('Testing…');
  const [message, kind] = await testBackend(url, enteredKey());
  // The result says nothing about a URL or key entered while waiting for it.
  if (input.value === testedUrl && keyInput.value === testedKey) showTestResult(message, kind);
}

/** Is the backend at `url` reachable, and does it take `apiKey`? The message and kind to show. */
async function testBackend(url: string, apiKey: string): Promise<[string, TestKind]> {
  try {
    await checkHealth(url);
  } catch (error) {
    return [error instanceof ApiError ? error.message : 'The test failed.', 'error'];
  }
  if (!apiKey) {
    return [`The assistant at ${url} is reachable, but no API key is entered.`, 'warning'];
  }
  try {
    await checkApiKey({ url, apiKey });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return [`The assistant at ${url} is reachable, but the API key is wrong.`, 'error'];
    }
    return [error instanceof ApiError ? error.message : 'The test failed.', 'error'];
  }
  return [`The assistant at ${url} is reachable, and the API key is right.`, 'success'];
}

/** Show the key as text, or hide it again. */
function toggleKey(): void {
  const show = keyInput.type === 'password';
  keyInput.type = show ? 'text' : 'password';
  showKeyButton.textContent = show ? 'Hide' : 'Show';
  showKeyButton.setAttribute('aria-pressed', String(show));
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
keyInput.addEventListener('input', () => {
  // The last result no longer holds for the key in the box.
  showTestResult('');
  renderSaveState();
});
showKeyButton.addEventListener('click', toggleKey);
element('test').addEventListener('click', () => void test());
element('use-default').addEventListener('click', () => fillIn(DEFAULT_BACKEND_URL));
element('use-local').addEventListener('click', () => fillIn(LOCAL_BACKEND_URL));

async function load(): Promise<void> {
  savedUrl = await backendUrlSetting.getValue();
  savedKey = await apiKeySetting.getValue();
  hasAccess = (await missingOrigins([originPattern(savedUrl)])).length === 0;
  input.value = savedUrl;
  keyInput.value = savedKey;
  renderSaveState();
}

void load();
