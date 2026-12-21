/**
 * An Edge ticket page, as the content script sees it.
 *
 * The structure is copied from Edge (outerHTML of `.email-table`, December 2026);
 * the names, addresses and text are made up. Angular renders the email body with
 * ng-bind-html, which sets innerHTML: so the `<div>`s of the body are inside a
 * `<p class="body-container">`. Parsing the whole page as one string would close
 * the `<p>` at the first `<div>`, so the body is set on its own, as Angular does.
 */

export const TICKET_ID = 'KTH-INC-1234567';
export const TITLE = `Edge | ${TICKET_ID}-A question about notebooks`;

export const LATEST_SENDER = 'Alice Example (alice@example.org)';
export const LATEST_DATE = '2024-10-31 18:12';

/** Body of the latest email: a reply that quotes the thread (made-up text). */
export const LATEST_BODY = `Thanks for the update Bob.&nbsp;
<div>
 <br>
 <div>
  Best&nbsp;
 </div>
 <div>
  Alice&nbsp;
 </div>
 <div>
  <br id="lineBreakAtBeginningOfMessage">
  <div>
   <br>
   <blockquote>
    <div>
     On 31 Oct 2024, at 17:14, support@example.org wrote:
    </div>
    <br>
    <div>
     <div>
      Hi Alice,
      <br>
      <br>
      We have everything we need now, and we aim to have it running in a few weeks.
      <br>
      <br>
      / Bob
      <br>
      <div>
       &nbsp;
       <br>
      </div>
      <p>Best regards,<br>
       Example Support team</p>
      <p><a href="https://example.org/">https://example.org/</a><br><a>support@example.org</a><br></p>
     </div>
     <br>
     <br>
     ---------- Original Message ----------
     <br>
     From: Alice Example &lt;alice@example.org&gt;
     <br>
     Subject: Re: [#ID:${TICKET_ID}#] A question about notebooks
     <br>
     <br>
     <meta content="text/html; charset=UTF-8">Hi Bob,&nbsp;
     <div>
      <div>
       just checking the status of this.&nbsp;
      </div>
     </div>
     <div>
      <div>
       <br>
      </div>
     </div>
     <div>
      <br>
     </div>&gt; &gt; An older quoted line
     <div>
      <br>
     </div>
    </div>
   </blockquote>
  </div>
 </div>
</div>
<p></p> To unsubscribe, send an email to <a href="mailto:list+unsubscribe@example.org">list+unsubscribe@example.org</a>.
<br>`;

/** What the content script should read from LATEST_BODY. */
export const LATEST_TEXT = `Thanks for the update Bob.

Best
Alice

On 31 Oct 2024, at 17:14, support@example.org wrote:

Hi Alice,

We have everything we need now, and we aim to have it running in a few weeks.

/ Bob

Best regards,
Example Support team

https://example.org/
support@example.org

---------- Original Message ----------
From: Alice Example <alice@example.org>
Subject: Re: [#ID:${TICKET_ID}#] A question about notebooks

Hi Bob,
just checking the status of this.

> > An older quoted line

To unsubscribe, send an email to list+unsubscribe@example.org.`;

function row(sender: string, date: string, content: string): string {
  return `<div class="email-row" ng-repeat="mail in handlerModel.availableMessages | orderBy: 'date':true track by $id(mail)">
    <div class="email-message" ng-click="toggleMail(mail,$event)">
      <div class="email-top">
        <div class="email-status" ng-show="sendingAvailable">
          <span class="email-unread-star ng-hide"><i class="efecte-icon-dark efecte-icon-star"></i></span>
        </div>
        <div class="email-sender" ng-class="{'mail-unread' : !mail.isRead}">
          ${sender}
        </div>
        <div class="email-date" ng-show="!mail.showButtons || !sendingAvailable">
          ${date}
        </div>
        <!---->
      </div>
      ${content}
    </div>
  </div><!---->`;
}

function expandedContent(ticketId: string): string {
  return `<!----><div class="email-message-content" ng-if="mail.isOpen">
    <!----><p class="address-info-field"><b>To:</b>
      support@example.org</p><!---->
    <!----><p class="address-info-field"><b>Cc:</b>
      Carol Example</p><!---->
    <!----><p class="address-info-field"><b>Ticket
      ID:</b> [#ID:${ticketId}#]</p><!---->
    <p class="body-container" ng-bind-html="helperService.getBody(mail)"></p>
  </div><!---->
  <!----><div class="email-message-attachments" ng-if="mail.isOpen"><ul><!----></ul></div><!---->`;
}

function collapsedContent(summary: string): string {
  return `<!----><div class="email-message-summary" ng-if="!mail.isOpen">
    <p ng-bind-html="mail.shortcut">${summary}</p>
  </div><!---->`;
}

export interface EdgePageOptions {
  /** Is the latest email expanded? */
  expanded: boolean;
  title?: string;
  /** The date of the latest email is hidden (Edge hides it while the mouse is over the row). */
  dateHidden?: boolean;
}

/** Make `doc` look like an Edge ticket page with three emails. */
export function renderEdgePage(doc: Document, options: EdgePageOptions): void {
  doc.title = options.title ?? TITLE;
  const latest = options.expanded
    ? expandedContent(TICKET_ID)
    : collapsedContent(
        'Thanks for the update Bob.&nbsp; Best&nbsp; Alice&nbsp; On 31 Oct 2024, at 17:14, sup',
      );
  doc.body.innerHTML = `<div class="email-table">
    ${row(LATEST_SENDER, LATEST_DATE, latest)}
    ${row('support@example.org', '2024-10-31 17:14', collapsedContent('Hi Alice, We have everything we need now'))}
    ${row(LATEST_SENDER, '2024-10-31 16:52', collapsedContent('Hi Bob, just checking the status of this.'))}
  </div>`;
  const body = doc.querySelector('.body-container');
  if (body) body.innerHTML = LATEST_BODY;
  if (options.dateHidden) {
    const date = doc.querySelector<HTMLElement>('.email-date');
    date?.classList.add('ng-hide');
    date?.style.setProperty('display', 'none');
  }
}
