/**
 * Render an answer as sanitised Markdown.
 *
 * The answer is written by a model from an email sent by someone outside, so it
 * is untrusted: the HTML from Markdown goes through DOMPurify, and is never set
 * as raw HTML. Links open in a new tab; only http(s) and mailto links are kept.
 */
import DOMPurify from 'dompurify';
import { marked } from 'marked';

import { parseSources } from './answer-parts';

const SAFE_LINK = /^(https?:|mailto:)/i;

/** Sanitised DOM of the Markdown `markdown`, ready to put in the page. */
export function renderMarkdown(markdown: string): DocumentFragment {
  const html = marked.parse(markdown, { async: false, gfm: true, breaks: true });
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['img', 'style', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style'],
  });
  // null only where DOMPurify cannot run (no DOM): show nothing rather than unsanitised HTML.
  if (!fragment) return document.createDocumentFragment();
  for (const link of Array.from(fragment.querySelectorAll('a'))) {
    const href = link.getAttribute('href') ?? '';
    if (!SAFE_LINK.test(href)) {
      link.replaceWith(...Array.from(link.childNodes));
      continue;
    }
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return fragment;
}

/** The "Sources:" list as a list: number, label, and the link on a line of its own.
 * As plain Markdown if it does not have the backend's usual format. */
export function renderSources(sources: string): Node {
  const entries = parseSources(sources);
  if (!entries) return renderMarkdown(sources);
  const list = document.createElement('ol');
  list.className = 'source-list';
  for (const { number, label, url } of entries) {
    const item = document.createElement('li');
    const badge = document.createElement('span');
    badge.className = 'source-number';
    badge.textContent = `[${number}]`;
    const details = document.createElement('div');
    details.className = 'source-details';
    details.append(renderMarkdown(label));
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = url;
      // The line may be cut off: the whole URL on hover.
      link.title = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      details.append(link);
    }
    item.append(badge, details);
    list.append(item);
  }
  return list;
}
