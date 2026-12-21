# 2. Build the browser extension with WXT

Date: 2026-12-14

## Status

Accepted

## Context

Support staff answer tickets in KTH Edge (Efecte), and the User Support Assistant backend suggests answers. Staff need the suggestion next to the ticket, without copying emails by hand, in both Chrome and Firefox. Edge cannot be changed, and the extension must not write anything to it.

Things we found on the Edge ticket page:

- Edge is an AngularJS single-page app. Opening another ticket changes the URL hash, with no page reload.
- The **Communication** section lists the ticket's emails newest first (`.email-table .email-row`). The latest email quotes the earlier ones.
- A collapsed row only has a cut-off summary. Expanding a row adds `.email-message-content`, with the full email in `.body-container`.
- The rows have no stable ID in the page.

## Decision

- **Toolchain:** a Manifest V3 WebExtension built with [WXT](https://wxt.dev/) and TypeScript. One code base builds for Chrome (side panel) and Firefox (sidebar). The code is in `src/` (`srcDir: 'src'`), with WXT's `entrypoints/` layout.
- **UI:** plain TypeScript and the DOM, with no UI framework: the side panel and options page are small.
- **Reading the email:** the staff member expands the latest email in Edge, and the content script reads it when it appears. The extension does not expand it itself, so it never acts in Edge on the user's behalf.
- **Email text:** a small converter turns the body's HTML into text with line breaks (`src/lib/edge/html-to-text.ts`), instead of `innerText`. `innerText` depends on Edge's CSS and on layout; the converter gives the same text in the browser and in tests.
- **`email_id`:** a SHA-256 hash of ticket ID, sender and date, because the rows have no stable ID.
- **Backend calls:** made from the side panel, never from the content script. The manifest's host permissions cover the known backends, so the backend needs no CORS setup. A backend set on the options page that is not in that list gets a host permission at runtime.
- **Answers:** the backend streams the answer as Server-Sent Events over a POST request, read with `fetch` and a stream parser (`EventSource` only sends GET). Answers are untrusted (written by a model from an outside email), so they are rendered as Markdown sanitised with DOMPurify, never as raw HTML.

## Consequences

- One build command per browser and one set of sources; WXT maps the side panel to each browser's manifest.
- Staff must expand the latest email before the panel can fill in. The panel tells them to.
- Efecte upgrades can break extraction. Every selector is in `src/lib/edge/selectors.ts`, and the tests use a fixture with the structure of the real page (with made-up content), so a fix touches one module and one fixture.
- The same email always gets the same `email_id`. If Edge ever shows the same sender and date for two emails of one ticket, they share it.
