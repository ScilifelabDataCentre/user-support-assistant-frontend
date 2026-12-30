import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ApiError,
  BackendUnreachableError,
  checkApiKey,
  checkHealth,
  isAbortError,
  sendFeedback,
  streamAnswer,
  type AnswerResponse,
} from '@/lib/api/client';
import { API_KEY_MESSAGE, UNREACHABLE_MESSAGE } from '@/lib/constants';

const BASE = 'https://assistant.example.org/';
const BACKEND = { url: BASE, apiKey: 'team-key' };

const DONE: AnswerResponse = {
  request_id: 42,
  answer: 'Hello [1].\n\nSources:\n[1] Docs: https://serve.example.org/docs',
  sources: [{ number: 1, source: 'serve_docs', page_title: 'Docs' }],
};

function sse(...events: [string, unknown][]): string {
  return events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');
}

/** A streamed response that sends `text` in pieces of `size` characters. */
function streamResponse(text: string, size = 7): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < text.length; i += size) {
        controller.enqueue(encoder.encode(text.slice(i, i + size)));
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Make fetch resolve with `outcome`, or reject with `outcome.throws`. */
function mockFetch(outcome: Response | { throws: unknown }): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    if ('throws' in outcome) throw outcome.throws;
    return outcome;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('streamAnswer', () => {
  it('posts the question and streams tokens, then resolves with the done event', async () => {
    const fetchMock = mockFetch(
      streamResponse(
        sse(['token', { text: 'Hel' }], ['token', { text: 'lo [1].' }], ['done', DONE]),
      ),
    );
    const tokens: string[] = [];
    const result = await streamAnswer(
      BACKEND,
      { question: 'Help?', ticket_id: 'KTH-INC-1', email_id: 'abc' },
      { onToken: (text) => tokens.push(text) },
    );

    expect(tokens).toEqual(['Hel', 'lo [1].']);
    expect(result).toEqual(DONE);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://assistant.example.org/api/support/answer',
      expect.objectContaining({ method: 'POST' }),
    );
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({
      question: 'Help?',
      ticket_id: 'KTH-INC-1',
      email_id: 'abc',
    });
    expect(init.headers).toMatchObject({ Authorization: 'Bearer team-key' });
  });

  it('sends no Authorization header when no API key is set', async () => {
    const fetchMock = mockFetch(jsonResponse(DONE));
    await streamAnswer({ url: BASE, apiKey: '' }, { question: 'x' });
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('rejects with a message about the API key on 401', async () => {
    mockFetch(jsonResponse({ detail: 'Missing or wrong API key' }, 401));
    await expect(streamAnswer(BACKEND, { question: 'x' })).rejects.toMatchObject({
      status: 401,
      message: API_KEY_MESSAGE,
    });
  });

  it('resolves with done alone for a blocked question (no tokens)', async () => {
    mockFetch(streamResponse(sse(['done', { ...DONE, answer: 'I cannot help with that.' }])));
    const onToken = vi.fn();
    const result = await streamAnswer(BACKEND, { question: 'x' }, { onToken });
    expect(onToken).not.toHaveBeenCalled();
    expect(result.answer).toBe('I cannot help with that.');
  });

  it('rejects with the message of an error event', async () => {
    mockFetch(
      streamResponse(sse(['token', { text: 'Hel' }], ['error', { message: 'LLM failed' }])),
    );
    await expect(streamAnswer(BACKEND, { question: 'x' })).rejects.toThrow(
      new ApiError('LLM failed'),
    );
  });

  it('rejects when the stream ends without done', async () => {
    mockFetch(streamResponse(sse(['token', { text: 'Hel' }])));
    await expect(streamAnswer(BACKEND, { question: 'x' })).rejects.toThrow(/stopped before/);
  });

  it('accepts a plain JSON answer (a backend without streaming)', async () => {
    mockFetch(jsonResponse(DONE));
    expect(await streamAnswer(BACKEND, { question: 'x' })).toEqual(DONE);
  });

  it('rejects with the detail of an error response', async () => {
    mockFetch(
      jsonResponse(
        {
          detail: [
            { loc: ['body', 'question'], msg: 'String should have at most 15000 characters' },
          ],
        },
        422,
      ),
    );
    const error = await streamAnswer(BACKEND, { question: 'x' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      message: 'String should have at most 15000 characters',
    });
  });

  it('rejects with BackendUnreachableError when the network fails', async () => {
    mockFetch({ throws: new TypeError('Failed to fetch') });
    const error = await streamAnswer(BACKEND, { question: 'x' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendUnreachableError);
    expect((error as Error).message).toBe(UNREACHABLE_MESSAGE);
  });

  it('rejects with an AbortError when stopped', async () => {
    mockFetch({ throws: new DOMException('The operation was aborted.', 'AbortError') });
    const error = await streamAnswer(BACKEND, { question: 'x' }).catch((e: unknown) => e);
    expect(isAbortError(error)).toBe(true);
  });
});

describe('sendFeedback', () => {
  it('posts the rating and comment', async () => {
    const saved = {
      request_id: 42,
      rating: 'down',
      comment: 'Wrong link',
      feedback_at: '2026-12-14T10:00:00Z',
    };
    const fetchMock = mockFetch(jsonResponse(saved));
    expect(
      await sendFeedback(BACKEND, { request_id: 42, rating: 'down', comment: 'Wrong link' }),
    ).toEqual(saved);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://assistant.example.org/api/support/feedback');
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: 'Bearer team-key' });
    expect(JSON.parse(init.body as string)).toEqual({
      request_id: 42,
      rating: 'down',
      comment: 'Wrong link',
    });
  });

  it('rejects with the 404 detail for an unknown request', async () => {
    mockFetch(jsonResponse({ detail: 'No request with request_id 7.' }, 404));
    await expect(sendFeedback(BACKEND, { request_id: 7, rating: 'up' })).rejects.toMatchObject({
      status: 404,
      message: 'No request with request_id 7.',
    });
  });
});

describe('checkHealth', () => {
  it('resolves when the backend answers 200', async () => {
    const fetchMock = mockFetch(jsonResponse({ status: 'ok' }));
    await checkHealth(BASE);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://assistant.example.org/health');
  });
});

describe('checkApiKey', () => {
  it('resolves when the backend takes the key (204)', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));
    await checkApiKey(BACKEND);
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://assistant.example.org/api/support/auth-check',
    );
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: 'Bearer team-key' });
  });

  it('rejects with status 401 when the key is wrong', async () => {
    mockFetch(jsonResponse({ detail: 'Missing or wrong API key' }, 401));
    await expect(checkApiKey(BACKEND)).rejects.toMatchObject({
      status: 401,
      message: API_KEY_MESSAGE,
    });
  });

  it('rejects with status 404 when the backend has no auth-check', async () => {
    mockFetch(jsonResponse({ detail: 'Not Found' }, 404));
    await expect(checkApiKey(BACKEND)).rejects.toMatchObject({ status: 404 });
  });
});
