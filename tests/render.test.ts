import { describe, expect, it } from 'vitest';

import { renderMarkdown } from '@/lib/render';

function render(markdown: string): HTMLElement {
  const container = document.createElement('div');
  container.append(renderMarkdown(markdown));
  return container;
}

describe('renderMarkdown', () => {
  it('renders Markdown', () => {
    const html = render('**Hi**\n\n- one\n- two').innerHTML;
    expect(html).toContain('<strong>Hi</strong>');
    expect(html).toContain('<li>one</li>');
  });

  it('opens links, bare URLs included, in a new tab', () => {
    const link = render('See https://serve.scilifelab.se/docs/').querySelector('a')!;
    expect(link.href).toBe('https://serve.scilifelab.se/docs/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
  });

  it('removes scripts, event handlers and images', () => {
    const container = render(
      '<script>alert(1)</script><b onclick="alert(1)">x</b><img src="https://tracker.example/p.gif">',
    );
    expect(container.querySelector('script, img')).toBeNull();
    expect(container.querySelector('b')!.getAttribute('onclick')).toBeNull();
  });

  it('keeps the text of links that are not http(s) or mailto', () => {
    const container = render('[click](javascript:alert(1)) and [file](file:///etc/passwd)');
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('click');
    expect(container.textContent).toContain('file');
  });
});
