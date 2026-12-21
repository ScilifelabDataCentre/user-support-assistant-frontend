/** The messages of the options page: the real page and script, with a fake backend. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import HTML from '@/entrypoints/options/index.html?raw';

let health: () => Promise<Response>;

function status(): HTMLElement {
  return document.getElementById('test-result')!;
}

beforeEach(async () => {
  health = () => Promise.resolve(new Response('{"status":"ok"}'));
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.permissions, 'contains').mockImplementation(() => Promise.resolve(true));
  vi.stubGlobal('fetch', () => health());
  document.body.innerHTML = new DOMParser().parseFromString(HTML, 'text/html').body.innerHTML;
  vi.resetModules();
  await import('@/entrypoints/options/main');
  const input = document.getElementById('backend-url') as HTMLInputElement;
  await vi.waitFor(() => expect(input.value).not.toBe(''));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Save', () => {
  const save = () => document.getElementById('save') as HTMLButtonElement;
  const message = () => document.getElementById('url-message')!;

  it('shows the URL as saved when the page opens', () => {
    expect(save().textContent).toBe('✓ Saved');
    expect(save().disabled).toBe(true);
    expect(message().dataset.state).toBe('saved');
  });

  it('goes from not saved to saved, and stays so until the URL changes', async () => {
    vi.spyOn(fakeBrowser.permissions, 'request').mockImplementation(() => Promise.resolve(true));
    document.getElementById('use-local')!.click();
    expect(message().dataset.state).toBe('unsaved');
    expect(save().textContent).toBe('Save');
    expect(save().disabled).toBe(false);

    save().click();
    await vi.waitFor(() => expect(message().dataset.state).toBe('saved'));
    expect(save().textContent).toBe('✓ Saved');
    expect(status().textContent).toBe('');
    expect(await fakeBrowser.storage.local.get('backendUrl')).toEqual({
      backendUrl: 'http://127.0.0.1:8000',
    });

    document.getElementById('use-default')!.click();
    expect(message().dataset.state).toBe('unsaved');
    expect(save().disabled).toBe(false);
  });

  it('can be clicked again when access is refused', async () => {
    vi.spyOn(fakeBrowser.permissions, 'request').mockImplementation(() => Promise.resolve(false));
    document.getElementById('use-local')!.click();
    save().click();
    await vi.waitFor(() => expect(message().dataset.state).toBe('problem'));
    expect(message().textContent).toMatch(/may not access this URL/);
    expect(save().disabled).toBe(false);
  });
});

describe('Test connection', () => {
  it('shows a green box when the backend is reachable, until the URL changes', async () => {
    document.getElementById('test')!.click();
    await vi.waitFor(() => expect(status().className).toBe('banner success'));
    expect(status().textContent).toMatch(/^✓ .* is reachable\.$/);

    document.getElementById('backend-url')!.dispatchEvent(new Event('input'));
    expect(status().className).toBe('status');
    expect(status().textContent).toBe('');
  });

  it('shows a red box when the backend cannot be reached', async () => {
    health = () => Promise.reject(new TypeError('Failed to fetch'));
    document.getElementById('test')!.click();
    await vi.waitFor(() => expect(status().className).toBe('banner error'));
    expect(status().textContent).toMatch(/^✗ Cannot reach the assistant/);
  });

  it('shows a red box when the backend answers with an error', async () => {
    health = () => Promise.resolve(new Response('', { status: 503 }));
    document.getElementById('test')!.click();
    await vi.waitFor(() => expect(status().className).toBe('banner error'));
    expect(status().textContent).toContain('HTTP 503');
  });
});
