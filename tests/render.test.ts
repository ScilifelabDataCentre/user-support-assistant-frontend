import { describe, expect, it } from 'vitest';

import { renderMarkdown, renderSources } from '@/lib/render';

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

describe('renderSources', () => {
  function renderList(sources: string): HTMLElement {
    const container = document.createElement('div');
    container.append(renderSources(sources));
    return container;
  }

  it('makes a list item of each source, with a safe link', () => {
    const items = renderList(
      '[1] Apps > `run.sh`: https://a.org/docs/\n[2] Ticket KTH-INC-1: <img src=x onerror=alert(1)>Hi',
    ).querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]!.querySelector('.source-number')!.textContent).toBe('[1]');
    expect(items[0]!.querySelector('p')!.textContent).toBe('Apps > run.sh');
    const link = items[0]!.querySelector('a')!;
    expect(link.textContent).toBe('https://a.org/docs/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(items[1]!.querySelector('a, img')).toBeNull();
    expect(items[1]!.textContent).toContain('Ticket KTH-INC-1: Hi');
  });

  it('shows a list in another format as Markdown', () => {
    const container = renderList('- one\n- two');
    expect(container.querySelector('.source-list')).toBeNull();
    expect(container.textContent).toContain('one');
  });
});
