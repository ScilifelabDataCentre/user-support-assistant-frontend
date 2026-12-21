/**
 * Render an answer as sanitised Markdown.
 *
 * The answer is written by a model from an email sent by someone outside, so it
 * is untrusted: the HTML from Markdown goes through DOMPurify, and is never set
 * as raw HTML. Links open in a new tab; only http(s) and mailto links are kept.
 */
import DOMPurify from 'dompurify';
import { marked } from 'marked';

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
