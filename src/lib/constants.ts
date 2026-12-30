/** Values shared by the manifest (wxt.config.ts) and the extension code. */

/** The Edge (Efecte) pages the content script runs on. */
export const EDGE_MATCH = 'https://edge.sys.kth.se/itsm/*';

/** Backend used until the user picks another one on the options page. */
export const DEFAULT_BACKEND_URL = 'https://ai-support.scilifelab-2-dev.sys.kth.se';

/** Backend of a developer's own machine (`python main.py` in the backend repo). */
export const LOCAL_BACKEND_URL = 'http://127.0.0.1:8000';

/** Backends the extension may call without asking at runtime (manifest host_permissions). */
export const BACKEND_ORIGINS = [DEFAULT_BACKEND_URL, LOCAL_BACKEND_URL, 'http://localhost:8000'];

/**
 * Longest question the backend accepts (MAX_QUESTION_LENGTH in api/support.py of the
 * backend, AnswerRequest.question max_length): keep the two the same. The backend embeds
 * the whole question with bge-m3 (at most 8192 tokens); 15,000 characters of logs are
 * ~6,300 tokens.
 */
export const MAX_QUESTION_LENGTH = 15_000;

/** Shown when the backend answers 401: the API key is missing or wrong. */
export const API_KEY_MESSAGE =
  'The API key is missing or wrong. Enter it in Settings (top right), then try again.';

/** Shown when the backend cannot be reached at all. */
export const UNREACHABLE_MESSAGE =
  'Cannot reach the assistant. Are you on the UU/SciLifeLab network or VPN?';
