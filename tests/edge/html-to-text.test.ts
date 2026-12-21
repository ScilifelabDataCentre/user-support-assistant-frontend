import { describe, expect, it } from 'vitest';

import { htmlToText } from '@/lib/edge/html-to-text';

function text(html: string): string {
  const container = document.createElement('div');
  container.innerHTML = html;
  return htmlToText(container);
}

describe('htmlToText', () => {
  it('turns <br> into a line break', () => {
    expect(text('one<br>two<br><br>three')).toBe('one\ntwo\n\nthree');
  });

  it('puts block elements on lines of their own', () => {
    expect(text('<div>one</div><div>two</div>three')).toBe('one\ntwo\nthree');
  });

  it('puts a blank line around paragraphs', () => {
    expect(text('<p>one</p><p>two</p>')).toBe('one\n\ntwo');
  });

  it('does not add a line for a <br> that ends a block', () => {
    expect(text('<div>one<br></div><div>two</div>')).toBe('one\ntwo');
  });

  it('keeps an empty line made of <div><br></div>', () => {
    expect(text('<div>one</div><div><br></div><div>two</div>')).toBe('one\n\ntwo');
  });

  it('collapses white space from the HTML source and trims lines', () => {
    expect(text('\n  <div>\n   Hello   there\n  </div>\n  <div>  again </div>\n')).toBe(
      'Hello there\nagain',
    );
  });

  it('turns non-breaking spaces into spaces', () => {
    expect(text('Best&nbsp;<div>Alice&nbsp;</div>')).toBe('Best\nAlice');
  });

  it('keeps at most one blank line in a row', () => {
    expect(text('one<br><br><br><br><div><br></div>two')).toBe('one\n\ntwo');
  });

  it('keeps quoted text, and the text of links', () => {
    expect(
      text(
        '<blockquote><div>On Monday, Bob wrote:</div><a href="https://x.org">x.org</a></blockquote>',
      ),
    ).toBe('On Monday, Bob wrote:\nx.org');
  });

  it('skips scripts and styles', () => {
    expect(text('<style>p { margin: 0 }</style>one<script>alert(1)</script>')).toBe('one');
  });

  it('keeps escaped angle brackets as text', () => {
    expect(text('From: Alice &lt;alice@example.org&gt;')).toBe('From: Alice <alice@example.org>');
  });
});
