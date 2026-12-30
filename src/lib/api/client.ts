/**
 * Client of the User Support Assistant backend: every backend call goes through
 * this module.
 *
 *   POST /api/support/answer      the suggested answer to an email, streamed (SSE)
 *   POST /api/support/feedback    a like (up) or dislike (down) for one answer
 *   GET  /api/support/auth-check  is the API key right? (204, or 401)
 *   GET  /health                  is the backend reachable? (needs no API key)
 *
 * The /api/support calls send the API key (set on the options page) in the header
 * "Authorization: Bearer <key>"; the backend answers 401 if it is missing or wrong.
 *
 * The contract is in Confluence 0400 (API Doc). Calls are made from extension
 * pages (side panel, options) whose host permissions cover the backend, so the
 * backend needs no CORS setup.
 */
import { API_KEY_MESSAGE, UNREACHABLE_MESSAGE } from '../constants';
import { readSse } from './sse';

// ---------------------------- Contract types ---------------------------------

/** Where the /api/support calls go, and the API key they send. */
export interface Backend {
  /** The backend URL, e.g. https://host (a trailing slash is allowed). */
  url: string;
  /** The API key (SERVICE_API_KEY of the backend); empty if none is set. */
  apiKey: string;
}

export interface AnswerRequest {
  /** The email text, possibly edited by staff. */
  question: string;
  ticket_id?: string | null;
  email_id?: string | null;
}

/** A documentation section ("serve_docs") or history ticket ("history_tickets") the answer uses. */
export interface Source {
  /** Its number in the answer's "Sources:" list, 1..n. */
  number: number;
  source: string;
  page_title?: string | null;
  headings?: string[] | null;
  section_url?: string | null;
  source_url?: string | null;
  type?: string | null;
  incident_id?: string | null;
  subcategory?: string | null;
  subject?: string | null;
}

/** The final answer: the `done` event of the stream. */
export interface AnswerResponse {
  /** Send it with feedback; null if the backend could not save the request. */
  request_id: number | null;
  /** The full answer, renumbered, with its "Sources:" list. */
  answer: string;
  sources: Source[];
}

export type Rating = 'up' | 'down';

export interface FeedbackRequest {
  request_id: number;
  /** null: no rating (a comment only, or the rating taken back). */
  rating: Rating | null;
  comment?: string | null;
}

export interface FeedbackResponse {
  request_id: number;
  rating: Rating | null;
  comment: string | null;
  feedback_at: string;
}

// ---------------------------- Errors -----------------------------------------

/** The backend answered with an error, or the answer could not be read. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, if the backend answered with one. */
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The backend could not be reached at all (network, VPN, DNS, backend down). */
export class BackendUnreachableError extends ApiError {
  constructor() {
    super(UNREACHABLE_MESSAGE);
    this.name = 'BackendUnreachableError';
  }
}

/** True for the error fetch throws when its AbortSignal fires. By name, not
 * `instanceof DOMException`: the error may come from another realm. */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

// ---------------------------- Helpers ----------------------------------------

function url(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, '') + path;
}

/** Headers of an /api/support request: the API key, if one is set, and `extra`. */
function headers(apiKey: string, extra: Record<string, string> = {}): Record<string, string> {
  if (!apiKey) return { ...extra };
  return { ...extra, Authorization: `Bearer ${apiKey}` };
}

/** fetch, with a network failure turned into BackendUnreachableError. */
async function send(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new BackendUnreachableError();
  }
}

/** The message of an error response: FastAPI's {"detail": ...} if there is one.
 * 401 (API key missing or wrong) says where to set the key instead. */
async function errorMessage(response: Response): Promise<string> {
  if (response.status === 401) return API_KEY_MESSAGE;
  const fallback = `The assistant answered with an error (HTTP ${response.status}).`;
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    if (Array.isArray(body.detail)) {
      // 422: a list of {loc, msg, ...}
      const messages = body.detail
        .map((item: { msg?: unknown }) => (typeof item.msg === 'string' ? item.msg : ''))
        .filter(Boolean);
      if (messages.length > 0) return messages.join('; ');
    }
  } catch {
    // Not JSON
  }
  return fallback;
}

function parseJson<T>(data: string, what: string): T {
  try {
    return JSON.parse(data) as T;
  } catch {
    throw new ApiError(`The assistant sent an unreadable ${what}.`);
  }
}

// ---------------------------- Calls ------------------------------------------

const INCOMPLETE_MESSAGE = 'The answer stopped before it was complete. Please try again.';

export interface StreamAnswerOptions {
  /** Called with each piece of the draft answer as the model writes it. */
  onToken?: (text: string) => void;
  /** Stops the request; the call then rejects with an AbortError. */
  signal?: AbortSignal;
}

/**
 * POST /api/support/answer. Calls `onToken` for each `token` event and resolves
 * with the `done` event: the final answer, which replaces the draft (its
 * citations are renumbered and it ends with the "Sources:" list). Rejects with
 * ApiError on an `error` event or an error response.
 *
 * A backend that answers with plain JSON instead of a stream (before streaming
 * was added) is also accepted: its body is the final answer.
 */
export async function streamAnswer(
  backend: Backend,
  request: AnswerRequest,
  options: StreamAnswerOptions = {},
): Promise<AnswerResponse> {
  const response = await send(url(backend.url, '/api/support/answer'), {
    method: 'POST',
    headers: headers(backend.apiKey, {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }),
    body: JSON.stringify(request),
    signal: options.signal,
  });
  if (!response.ok) throw new ApiError(await errorMessage(response), response.status);

  const contentType = response.headers.get('Content-Type') ?? '';
  if (!contentType.includes('text/event-stream')) {
    return parseJson<AnswerResponse>(await response.text(), 'answer');
  }
  if (!response.body) throw new ApiError('The assistant sent an empty answer.');

  try {
    for await (const { event, data } of readSse(response.body)) {
      if (event === 'token') {
        options.onToken?.(parseJson<{ text: string }>(data, 'answer').text);
      } else if (event === 'done') {
        return parseJson<AnswerResponse>(data, 'answer');
      } else if (event === 'error') {
        const { message } = parseJson<{ message?: string }>(data, 'error');
        throw new ApiError(message || 'The assistant could not answer.');
      }
    }
  } catch (error) {
    if (error instanceof ApiError || isAbortError(error)) throw error;
    // The connection broke while the answer was being read.
    throw new ApiError(INCOMPLETE_MESSAGE);
  }
  throw new ApiError(INCOMPLETE_MESSAGE);
}

/** POST /api/support/feedback. A new rating or comment for the same request overwrites the earlier one. */
export async function sendFeedback(
  backend: Backend,
  feedback: FeedbackRequest,
): Promise<FeedbackResponse> {
  const response = await send(url(backend.url, '/api/support/feedback'), {
    method: 'POST',
    headers: headers(backend.apiKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(feedback),
  });
  if (!response.ok) throw new ApiError(await errorMessage(response), response.status);
  return parseJson<FeedbackResponse>(await response.text(), 'feedback reply');
}

/** GET /health: resolves if the backend is reachable and healthy. Sends no API key. */
export async function checkHealth(baseUrl: string): Promise<void> {
  const response = await send(url(baseUrl, '/health'), {});
  if (!response.ok) throw new ApiError(await errorMessage(response), response.status);
}

/** GET /api/support/auth-check: resolves if the backend takes the API key; rejects
 * with ApiError (status 401, API_KEY_MESSAGE) if the key is missing or wrong. */
export async function checkApiKey(backend: Backend): Promise<void> {
  const response = await send(url(backend.url, '/api/support/auth-check'), {
    headers: headers(backend.apiKey),
  });
  if (response.status === 404) {
    throw new ApiError('This backend cannot test the API key (it is too old).', 404);
  }
  if (!response.ok) throw new ApiError(await errorMessage(response), response.status);
}
