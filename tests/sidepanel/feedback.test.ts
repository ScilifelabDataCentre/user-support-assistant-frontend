/** The feedback part of the side panel: the real page and script, with a fake backend. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';

import HTML from '@/entrypoints/sidepanel/index.html?raw';

/** Bodies of the feedback requests, oldest first. */
let feedback: unknown[];
let feedbackStatus: number;

function button(id: string): HTMLButtonElement {
  return document.getElementById(id) as HTMLButtonElement;
}

function type(id: string, text: string): void {
  const box = document.getElementById(id) as HTMLTextAreaElement;
  box.value = text;
  box.dispatchEvent(new Event('input'));
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function text(id: string): string {
  return document.getElementById(id)!.textContent;
}

function pressed(id: string): boolean {
  return button(id).getAttribute('aria-pressed') === 'true';
}

beforeEach(async () => {
  feedback = [];
  feedbackStatus = 200;
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.permissions, 'contains').mockImplementation(() => Promise.resolve(true));
  vi.stubGlobal('fetch', (input: string, init: RequestInit) => {
    if (input.endsWith('/answer')) {
      return Promise.resolve(json({ request_id: 7, answer: 'Hello', sources: [] }));
    }
    feedback.push(JSON.parse(init.body as string));
    return Promise.resolve(json({ detail: 'Try later' }, feedbackStatus));
  });

  document.body.innerHTML = new DOMParser().parseFromString(HTML, 'text/html').body.innerHTML;
  vi.resetModules();
  await import('@/entrypoints/sidepanel/main');
  type('question', 'How do I deploy an app?');
  button('send').click();
  await vi.waitFor(() => expect(document.getElementById('feedback')!.hidden).toBe(false));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('side panel feedback', () => {
  it('never sends a half-written comment with a rating', async () => {
    type('feedback-comment', 'The link is wro');
    button('rate-up').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Thank you!'));
    button('rate-up').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Rating removed.'));

    expect(feedback).toEqual([
      { request_id: 7, rating: 'up', comment: null },
      { request_id: 7, rating: null, comment: null },
    ]);
    expect(pressed('rate-up')).toBe(false);
    // The draft is still there, to finish and save.
    expect((document.getElementById('feedback-comment') as HTMLTextAreaElement).value).toBe(
      'The link is wro',
    );
    expect(button('save-comment').disabled).toBe(false);
  });

  it('keeps the saved comment when the rating changes, and the other way round', async () => {
    type('feedback-comment', 'Good');
    button('save-comment').click();
    await vi.waitFor(() => expect(text('comment-status')).toBe('Comment saved.'));
    type('feedback-comment', 'Good, but');
    button('rate-up').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Thank you!'));
    type('feedback-comment', 'Good, but long');
    button('save-comment').click();
    await vi.waitFor(() => expect(text('comment-status')).toBe('Comment saved.'));

    expect(feedback).toEqual([
      { request_id: 7, rating: null, comment: 'Good' },
      { request_id: 7, rating: 'up', comment: 'Good' },
      { request_id: 7, rating: 'up', comment: 'Good, but long' },
    ]);
  });

  it('saves quick clicks in order', async () => {
    button('rate-up').click();
    button('rate-down').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Thank you!'));
    expect(feedback).toEqual([
      { request_id: 7, rating: 'up', comment: null },
      { request_id: 7, rating: 'down', comment: null },
    ]);
    expect(pressed('rate-up')).toBe(false);
    expect(pressed('rate-down')).toBe(true);
  });

  it('enables Save comment only for unsaved text, and can remove the comment', async () => {
    expect(button('save-comment').disabled).toBe(true);
    type('feedback-comment', 'Wrong link');
    expect(button('save-comment').disabled).toBe(false);
    button('save-comment').click();
    await vi.waitFor(() => expect(text('comment-status')).toBe('Comment saved.'));
    expect(button('save-comment').disabled).toBe(true);

    type('feedback-comment', '');
    button('save-comment').click();
    await vi.waitFor(() => expect(text('comment-status')).toBe('Comment removed.'));
    expect(feedback.at(-1)).toEqual({ request_id: 7, rating: null, comment: null });
  });

  it('goes back to the saved rating when a rating cannot be saved', async () => {
    button('rate-up').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Thank you!'));
    feedbackStatus = 500;
    button('rate-down').click();
    await vi.waitFor(() => expect(text('rating-status')).toBe('Not saved: Try later'));
    expect(pressed('rate-up')).toBe(true);
    expect(pressed('rate-down')).toBe(false);
  });

  it('keeps the comment to try again when it cannot be saved', async () => {
    feedbackStatus = 500;
    type('feedback-comment', 'Wrong link');
    button('save-comment').click();
    await vi.waitFor(() => expect(text('comment-status')).toBe('Not saved: Try later'));
    expect(button('save-comment').disabled).toBe(false);
  });
});
