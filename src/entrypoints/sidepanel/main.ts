/**
 * Side panel: shows the email expanded in the open Edge ticket in an editable box;
 * Send streams the suggested answer from the backend; 👍 / 👎 and a comment are
 * saved as feedback on that answer.
 *
 *   Step 1. Email: follow the active tab (edge-tab.ts) and fill the box.
 *   Step 2. Answer: POST /api/support/answer, stream the draft, then show the final answer.
 *   Step 3. Feedback: POST /api/support/feedback. The rating and the comment are saved
 *           apart: a click on a rating never sends the comment being written. A second
 *           click on the chosen rating takes it back; a comment needs no rating.
 */
import { browser } from 'wxt/browser';

import {
  ApiError,
  isAbortError,
  sendFeedback,
  streamAnswer,
  type AnswerResponse,
  type Rating,
} from '@/lib/api/client';
import { copyText, splitAnswer } from '@/lib/answer-parts';
import { MAX_QUESTION_LENGTH } from '@/lib/constants';
import type { EdgeEmail } from '@/lib/messages';
import { decideEmailUpdate } from '@/lib/question-box';
import { renderMarkdown, renderSources } from '@/lib/render';
import {
  backendUrlSetting,
  missingOrigins,
  requestOrigins,
  requiredOrigins,
  savedBackend,
} from '@/lib/settings';

import { EdgeTab, type TabState } from './edge-tab';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in sidepanel/index.html`);
  return found as T;
}

const ui = {
  openOptions: element<HTMLButtonElement>('open-options'),
  permissionBanner: element('permission-banner'),
  grantAccess: element<HTMLButtonElement>('grant-access'),
  pageStatus: element('page-status'),
  emailMeta: element('email-meta'),
  metaTicket: element('meta-ticket'),
  metaSender: element('meta-sender'),
  metaDate: element('meta-date'),
  newerEmail: element('newer-email'),
  newerEmailText: element('newer-email-text'),
  loadNewer: element<HTMLButtonElement>('load-newer'),
  question: element<HTMLTextAreaElement>('question'),
  charCount: element('char-count'),
  reloadEmail: element<HTMLButtonElement>('reload-email'),
  send: element<HTMLButtonElement>('send'),
  stop: element<HTMLButtonElement>('stop'),
  answerSection: element('answer-section'),
  answerTicket: element('answer-ticket'),
  copy: element<HTMLButtonElement>('copy'),
  answer: element('answer'),
  answerSources: element('answer-sources'),
  answerSourcesList: element('answer-sources-list'),
  answerStatus: element('answer-status'),
  answerError: element('answer-error'),
  feedback: element('feedback'),
  rateUp: element<HTMLButtonElement>('rate-up'),
  rateDown: element<HTMLButtonElement>('rate-down'),
  feedbackComment: element<HTMLTextAreaElement>('feedback-comment'),
  saveComment: element<HTMLButtonElement>('save-comment'),
  ratingStatus: element('rating-status'),
  commentStatus: element('comment-status'),
};

// ---------------------------- State ------------------------------------------

/** The email whose text was last put in the box (null: none, or the user cleared it). */
let loadedEmail: EdgeEmail | null = null;
/** Another email from Edge the user has not loaded, because they had edited the box. */
let offeredEmail: EdgeEmail | null = null;
/** What the active tab shows now. */
let tabState: TabState = { status: 'not-edge' };
/** The answer request in progress, if any. */
let answerRequest: AbortController | null = null;
/** The final answer shown, if any. */
let answer: AnswerResponse | null = null;
/** The feedback on one answer. */
interface FeedbackState {
  /** The rating shown: the last click, also while it is being saved. */
  rating: Rating | null;
  /** Ratings being saved, or waiting to be. */
  pendingRatings: number;
  /** What the backend has. */
  savedRating: Rating | null;
  savedComment: string;
}
function noFeedback(): FeedbackState {
  return { rating: null, pendingRatings: 0, savedRating: null, savedComment: '' };
}
/** The feedback on `answer`; a new object for each answer. */
let feedback = noFeedback();

// ---------------------------- Step 1: email ----------------------------------

/** One-line hint for what the active tab shows; empty if there is nothing to say (the
 * placeholder of the text box says how to start). */
function pageStatusText(state: TabState): string {
  switch (state.status) {
    case 'not-edge':
    case 'collapsed':
    case 'expanded':
      return '';
    case 'no-script':
      return 'The assistant cannot read this Edge page. Reload it (F5); if that does not help, check that the extension may access edge.sys.kth.se.';
    case 'no-emails':
      return state.ticketId
        ? `${state.ticketId} has no emails yet, or they are still loading.`
        : '';
  }
}

function renderEmailInfo(): void {
  let status = pageStatusText(tabState);
  const openTicket =
    tabState.status === 'not-edge' || tabState.status === 'no-script' ? null : tabState.ticketId;
  if (loadedEmail && openTicket && loadedEmail.ticketId !== openTicket) {
    status = `The text below is from ${loadedEmail.ticketId ?? 'another ticket'}, not from ${openTicket}. ${status}`;
  }
  ui.pageStatus.textContent = status.trim();

  ui.emailMeta.hidden = loadedEmail === null;
  if (loadedEmail) {
    ui.metaTicket.textContent = loadedEmail.ticketId ?? '(unknown)';
    ui.metaSender.textContent = loadedEmail.sender || '(unknown)';
    ui.metaDate.textContent = loadedEmail.date || '(unknown)';
  }

  renderAnswerTicket();

  ui.newerEmail.hidden = offeredEmail === null;
  if (offeredEmail) {
    ui.newerEmailText.textContent =
      `You edited the text. Edge now shows another email: ${offeredEmail.ticketId ?? ''} ` +
      `from ${offeredEmail.sender} (${offeredEmail.date}). Load it? Your edits will be replaced.`;
  }
}

/** The ticket of the answer: shown only if the email above it is from another ticket. */
function renderAnswerTicket(): void {
  ui.answerTicket.hidden = ui.answerTicket.textContent === (loadedEmail?.ticketId ?? '');
}

function loadEmail(email: EdgeEmail): void {
  loadedEmail = email;
  offeredEmail = null;
  ui.question.value = email.text;
  updateSendState();
  renderEmailInfo();
}

function onTabState(state: TabState): void {
  tabState = state;
  if (state.status === 'expanded') {
    switch (decideEmailUpdate(loadedEmail, ui.question.value, state)) {
      case 'load':
        loadEmail(state);
        return;
      case 'offer':
        offeredEmail = state;
        break;
      case 'same':
        offeredEmail = null;
        break;
    }
  }
  renderEmailInfo();
}

function updateSendState(): void {
  const length = ui.question.value.trim().length;
  const tooLong = length > MAX_QUESTION_LENGTH;
  ui.charCount.textContent = tooLong
    ? `${length.toLocaleString()} characters: the limit is ${MAX_QUESTION_LENGTH.toLocaleString()}`
    : `${length.toLocaleString()} characters`;
  ui.send.disabled = length === 0 || tooLong || answerRequest !== null;
}

// ---------------------------- Step 2: answer ---------------------------------

/** Render `markdown` into the answer area at most once per frame (the draft grows per token). */
let pendingMarkdown: string | null = null;
function showAnswerText(markdown: string): void {
  if (pendingMarkdown === null) {
    requestAnimationFrame(() => {
      if (pendingMarkdown !== null) ui.answer.replaceChildren(renderMarkdown(pendingMarkdown));
      pendingMarkdown = null;
    });
  }
  pendingMarkdown = markdown;
}

/** The final answer: the reply, and its "Sources:" list in a section of its own. */
function showAnswerFinal(markdown: string): void {
  pendingMarkdown = null;
  const { body, sources } = splitAnswer(markdown);
  ui.answer.replaceChildren(renderMarkdown(body));
  ui.answerSourcesList.replaceChildren(...(sources ? [renderSources(sources)] : []));
  ui.answerSources.hidden = sources === null;
}

function setStreaming(streaming: boolean): void {
  ui.send.hidden = streaming;
  ui.stop.hidden = !streaming;
  ui.answer.setAttribute('aria-busy', String(streaming));
  updateSendState();
}

function resetFeedback(): void {
  feedback = noFeedback();
  ui.feedback.hidden = true;
  ui.feedbackComment.value = '';
  ui.ratingStatus.textContent = '';
  ui.commentStatus.textContent = '';
  renderFeedback();
}

async function send(): Promise<void> {
  const question = ui.question.value.trim();
  if (!question || question.length > MAX_QUESTION_LENGTH || answerRequest) return;

  // The text comes from the loaded email (maybe edited): send its ticket and email IDs.
  const source = loadedEmail;
  answerRequest = new AbortController();
  answer = null;
  resetFeedback();
  ui.answerSection.hidden = false;
  ui.answerTicket.textContent = source?.ticketId ?? '';
  renderAnswerTicket();
  ui.answer.replaceChildren();
  ui.answerSources.hidden = true;
  ui.answerSourcesList.replaceChildren();
  ui.answerError.hidden = true;
  ui.copy.hidden = true;
  ui.answerStatus.textContent = 'Waiting for the assistant…';
  setStreaming(true);

  let draft = '';
  try {
    answer = await streamAnswer(
      await savedBackend(),
      { question, ticket_id: source?.ticketId ?? null, email_id: source?.emailId ?? null },
      {
        signal: answerRequest.signal,
        onToken: (text) => {
          draft += text;
          ui.answerStatus.textContent = 'Writing…';
          showAnswerText(draft);
        },
      },
    );
    // The final answer replaces the draft: renumbered citations and the "Sources:" list.
    showAnswerFinal(answer.answer);
    ui.answerStatus.textContent = '';
    ui.copy.hidden = false;
    if (answer.request_id !== null) {
      ui.feedback.hidden = false;
    } else {
      ui.answerStatus.textContent = 'This answer was not saved, so it cannot get feedback.';
    }
  } catch (error) {
    if (isAbortError(error)) {
      ui.answerStatus.textContent = 'Stopped.';
    } else {
      ui.answerStatus.textContent = draft ? 'The answer above is incomplete.' : '';
      ui.answerError.textContent =
        error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
      ui.answerError.hidden = false;
      if (!(error instanceof ApiError)) console.error(error);
    }
  } finally {
    answerRequest = null;
    setStreaming(false);
  }
}

async function copyAnswer(): Promise<void> {
  if (!answer) return;
  try {
    await navigator.clipboard.writeText(copyText(answer.answer));
    ui.copy.textContent = 'Copied';
  } catch {
    ui.copy.textContent = 'Copy failed';
  }
  setTimeout(() => (ui.copy.textContent = 'Copy'), 1500);
}

// ---------------------------- Step 3: feedback -------------------------------

function commentText(): string {
  return ui.feedbackComment.value.trim();
}

function renderFeedback(): void {
  ui.rateUp.setAttribute('aria-pressed', String(feedback.rating === 'up'));
  ui.rateDown.setAttribute('aria-pressed', String(feedback.rating === 'down'));
  ui.saveComment.disabled = commentText() === feedback.savedComment;
}

/** Saves run one after the other, so the last click is the one the backend keeps. */
let feedbackQueue: Promise<void> = Promise.resolve();

/**
 * Save only the rating, or only the comment. The backend overwrites both at once,
 * so the other one is sent as it was last saved. Resolves to an error message, or
 * null if it was saved.
 */
async function postFeedback(
  requestId: number,
  state: FeedbackState,
  change: { rating: Rating | null } | { comment: string },
): Promise<string | null> {
  const next = { rating: state.savedRating, comment: state.savedComment, ...change };
  try {
    await sendFeedback(await savedBackend(), {
      request_id: requestId,
      rating: next.rating,
      comment: next.comment || null,
    });
  } catch (error) {
    return error instanceof ApiError
      ? `Not saved: ${error.message}`
      : 'Not saved. Please try again.';
  }
  state.savedRating = next.rating;
  state.savedComment = next.comment;
  return null;
}

/** A click on 👍 or 👎: choose it, or take it back if it is the chosen one. */
function rate(value: Rating): void {
  const requestId = answer?.request_id;
  if (requestId == null) return;
  const state = feedback;
  const rating = state.rating === value ? null : value;
  state.rating = rating;
  state.pendingRatings += 1;
  ui.ratingStatus.textContent = 'Saving…';
  renderFeedback();

  feedbackQueue = feedbackQueue.then(async () => {
    const error = await postFeedback(requestId, state, { rating });
    state.pendingRatings -= 1;
    // A later click is still to be saved, or the panel shows another answer by now.
    if (state.pendingRatings > 0 || state !== feedback) return;
    // After a failure, show the rating the backend still has.
    state.rating = state.savedRating;
    ui.ratingStatus.textContent = error ?? (rating ? 'Thank you!' : 'Rating removed.');
    renderFeedback();
  });
}

function saveComment(): void {
  const requestId = answer?.request_id;
  if (requestId == null) return;
  const state = feedback;
  const comment = commentText();
  ui.commentStatus.textContent = 'Saving…';

  feedbackQueue = feedbackQueue.then(async () => {
    const error = await postFeedback(requestId, state, { comment });
    if (state !== feedback) return;
    // "Saved" would be wrong for text written while it was being saved.
    const saved =
      commentText() === comment ? (comment ? 'Comment saved.' : 'Comment removed.') : '';
    ui.commentStatus.textContent = error ?? saved;
    renderFeedback();
  });
}

// ---------------------------- Permissions ------------------------------------

/** The backend URL setting, kept up to date: grantAccess() cannot wait to read it. */
let backendUrl = backendUrlSetting.fallback;

async function checkPermissions(): Promise<void> {
  backendUrl = await backendUrlSetting.getValue();
  ui.permissionBanner.hidden = (await missingOrigins(requiredOrigins(backendUrl))).length === 0;
}

async function grantAccess(): Promise<void> {
  // Firefox allows permissions.request only straight from a click: no await before it.
  await requestOrigins(requiredOrigins(backendUrl));
  await checkPermissions();
  await edgeTab.refresh();
}

// ---------------------------- Wiring -----------------------------------------

const edgeTab = new EdgeTab(onTabState);

ui.question.addEventListener('input', () => {
  // The user cleared the box: the next email read from Edge may fill it again.
  if (ui.question.value.trim() === '') loadedEmail = null;
  updateSendState();
  renderEmailInfo();
});
ui.send.addEventListener('click', () => void send());
ui.stop.addEventListener('click', () => answerRequest?.abort());
ui.copy.addEventListener('click', () => void copyAnswer());
ui.loadNewer.addEventListener('click', () => {
  if (offeredEmail) loadEmail(offeredEmail);
});
ui.reloadEmail.addEventListener('click', async () => {
  const state = await edgeTab.refresh();
  if (state.status === 'expanded') loadEmail(state);
});
ui.rateUp.addEventListener('click', () => rate('up'));
ui.rateDown.addEventListener('click', () => rate('down'));
ui.feedbackComment.addEventListener('input', () => {
  // "Comment saved" no longer holds for the text in the box.
  ui.commentStatus.textContent = '';
  renderFeedback();
});
ui.saveComment.addEventListener('click', saveComment);
ui.openOptions.addEventListener('click', () => void browser.runtime.openOptionsPage());
ui.grantAccess.addEventListener('click', () => void grantAccess());

backendUrlSetting.watch(() => void checkPermissions());
window.addEventListener('focus', () => void checkPermissions());

updateSendState();
renderEmailInfo();
void checkPermissions();
void edgeTab.refresh();
