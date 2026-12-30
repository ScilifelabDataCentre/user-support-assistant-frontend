# Edge Assistant

![Status: Work in Progress](https://img.shields.io/badge/status-work%20in%20progress-yellow)

A Chrome and Firefox extension that connects the KTH Edge ticketing system (Efecte) to the [User Support Assistant](https://github.com/ScilifelabDataCentre/user-support-assistant) backend.

A support staff member opens a ticket in Edge and the extension's side panel:

1. fills an editable text box with an email of the ticket, once the staff member has expanded that email in Edge;
2. on **Send**, posts the text to the assistant and shows the suggested answer as it is written (streamed);
3. takes a 👍 / 👎 rating, a comment, or both on the answer.

The extension only reads the Edge page: it never clicks or writes anything in Edge.

## Repository structure

```text
.
├── src/
│   ├── entrypoints/            # One folder or file per part of the extension (WXT convention)
│   │   ├── background.ts       # Opens the side panel from the toolbar button
│   │   ├── edge.content.ts     # Content script on Edge: reads the expanded email
│   │   ├── sidepanel/          # Side panel (Chrome side panel, Firefox sidebar)
│   │   └── options/            # Options page: the backend URL and API key
│   ├── lib/
│   │   ├── api/                # Backend client (every backend call) and SSE parser
│   │   ├── edge/               # Reading the Edge page; selectors.ts holds every CSS selector
│   │   ├── constants.ts        # URLs and limits
│   │   ├── messages.ts         # Messages between the content script and the side panel
│   │   ├── question-box.ts     # When an email may replace the text in the box
│   │   ├── render.ts           # Sanitised Markdown rendering of answers
│   │   └── settings.ts         # Settings and host permissions
│   └── styles/                 # CSS shared by the side panel and the options page
├── tests/                      # Vitest tests; fixtures/ holds a made-up Edge page
├── docs/architecture/decisions/  # Architecture Decision Records (ADRs)
├── wxt.config.ts               # Build configuration and manifest
└── .config/, .github/          # Spell checking, link checking, Renovate, CI (from the Data Centre template)
```

## Getting started

You need [Node.js](https://nodejs.org/) (the version in [`.nvmrc`](.nvmrc), an LTS release) and npm, which comes with it.

```shell
npm install
```

### Run in development mode

```shell
npm run dev            # opens Chrome with the extension; reloads it on every change
npm run dev:firefox    # the same with Firefox
```

The dev server builds the extension into `.output/chrome-mv3-dev` (or `firefox-mv3-dev`), opens a new browser window with it installed, and rebuilds on every save. After a change, close and reopen the side panel; after a change to the content script, also reload the Edge page. Stop it with `Ctrl+C`.

The browser it opens uses a fresh profile, so you have to log in to Edge again each time.

### Load a build by hand

```shell
npm run build          # .output/chrome-mv3/
npm run build:firefox  # .output/firefox-mv3/
```

- **Chrome:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `.output/chrome-mv3`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `.output/firefox-mv3/manifest.json`. If the side panel asks for access, click **Grant access**.

## Using the extension

1. Open a ticket in Edge and click the extension's toolbar button to open the side panel.
2. In the ticket's **Communication** section, click an email to expand it (usually the top one, the latest). Its full text, which quotes the emails before it, appears in the side panel. If several emails are expanded, the panel shows the one expanded last.
3. Edit the text if needed and click **Send**. The answer appears as it is written; when it is complete, its sources are listed and links open in a new tab.
4. Rate the answer with 👍 or 👎, add a comment, or both. They are saved apart: a rating at once, a comment when you click **Save comment**. You can change them later; click the chosen rating again to take it back.

Expanding another email, in this ticket or another one, loads it, unless you have edited the text in the box: then the panel offers the new email instead of overwriting your edits.

The backend is only reachable from the UU/SciLifeLab network or VPN.

### Settings

The backend URL is set on the options page (**Settings** in the side panel). The default is the dev server, `https://ai-support.scilifelab-2-dev.sys.kth.se`. For a backend running on your own machine, use `http://127.0.0.1:8000`.

The API key is set on the same page: the backend answers questions only with the right key (`SERVICE_API_KEY` of the backend; ask the admins for it). It is kept in the browser's local extension storage, on this computer only. **Test connection** tests the URL and the key in the boxes: it shows whether the backend is reachable and whether it takes the key.

## Checks

```shell
npm run compile       # type check
npm run lint          # ESLint
npm run format:check  # Prettier (npm run format to fix)
npm test              # Vitest
```

CI runs all of these and both builds on every pull request (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## How the Edge page is read

Edge is an AngularJS single-page app. The content script watches the page and reads the rows of the email list (`.email-table .email-row`). Once a row is expanded, the full email is in its `.body-container`. See [ADR 2](docs/architecture/decisions/0002-build-the-browser-extension-with-wxt.md) for the details and the reasons.

When an Efecte upgrade changes the page and extraction stops working, update [`src/lib/edge/selectors.ts`](src/lib/edge/selectors.ts) and the fixture in [`tests/fixtures/edge-email-table.ts`](tests/fixtures/edge-email-table.ts).

## Backend contract

The contract is documented in Confluence (TeamWhale space): **0400 API Doc** and **0405 DB Schema**. In short:

- `POST /api/support/answer` takes `{question, ticket_id, email_id}` (`question`: at most 15,000 characters, `MAX_QUESTION_LENGTH`) and answers with a Server-Sent Events stream:
  - `token` events (`{"text": "..."}`) carry the draft answer;
  - one `done` event carries the final answer (`{request_id, answer, sources}`), which replaces the draft;
  - an `error` event (`{"message": "..."}`) reports a failure.

  A backend that still answers with plain JSON (the `done` body) also works.
- `POST /api/support/feedback` takes `{request_id, rating: "up" | "down" | null, comment}`. A new submission overwrites the earlier feedback; `null` means no rating (a comment only, or the rating taken back).

## Release

The extension is not published in any store: we send the files to the users ourselves.

1. Raise `version` in [`package.json`](package.json) (for example `0.1.0` → `0.1.1`). The manifest takes its version from there, and so do the zip names.
2. Check `DEFAULT_BACKEND_URL` in [`src/lib/constants.ts`](src/lib/constants.ts): it is the backend a new install talks to.
3. Build the zips:

   ```shell
   npm run zip           # .output/edge-assistant-<version>-chrome.zip
   npm run zip:firefox   # .output/edge-assistant-<version>-firefox.zip (+ sources zip)
   ```

### Chrome and Microsoft Edge

Send the users the Chrome zip. The same zip works in both browsers. To install it:

1. Unzip it into a folder that stays, such as `C:\Tools\edge-assistant` (not Downloads): the browser loads the extension from that folder every time it starts.
2. Open `chrome://extensions` (Microsoft Edge: `edge://extensions`) and turn on **Developer mode** (top right in Chrome, bottom left in Microsoft Edge).
3. Click **Load unpacked** and choose the unzipped folder, the one with `manifest.json` in it.
4. Pin **Edge Assistant** to the toolbar (puzzle-piece icon).

To update, replace the files in that folder with the ones from the new zip and click the extension's reload button on the extensions page. There are no automatic updates.

### Firefox

Regular Firefox installs only extensions that Mozilla has signed, even private ones. Signing is free and needs a Mozilla account:

1. Log in at the [Developer Hub](https://addons.mozilla.org/developers/) and accept the add-on distribution agreement (first time only).
2. Click **Submit a New Add-on** (later: **Upload a New Version**), choose **On your own** (self-distributed, not listed on the site) and upload the Firefox zip.
3. When asked whether the code is bundled or minified, answer yes and upload the sources zip, with the build steps: `npm ci && npm run zip:firefox`, Node version in `.nvmrc`.
4. The check is automatic and usually takes minutes. Download the signed `.xpi` from the Developer Hub and send it to the users.

Users install the `.xpi` by dragging it into a Firefox window (Firefox 140 or later). For an update, they do the same with the new `.xpi`.

Firefox ESR, Developer Edition and Nightly can install the unsigned zip instead, after setting `xpinstall.signatures.required` to `false` in `about:config`.
