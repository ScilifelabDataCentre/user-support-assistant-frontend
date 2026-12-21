import { describe, expect, it } from 'vitest';

import { copyText, splitAnswer } from '@/lib/answer-parts';

const ANSWER = [
  'Yes, you can use your own domain [1].',
  '',
  '1. Buy the domain [2, 3].',
  '2. Contact serve@scilifelab.se.',
  '',
  'Sources:',
  '[1] Other apps > FAQ: https://serve.scilifelab.se/docs/other/',
  '[2] Streamlit > FAQ: https://serve.scilifelab.se/docs/streamlit/',
  '[3] Dash > FAQ: https://serve.scilifelab.se/docs/dash/',
].join('\n');

describe('splitAnswer', () => {
  it('splits the reply from its "Sources:" list', () => {
    const { body, sources } = splitAnswer(ANSWER);
    expect(body).toBe(
      'Yes, you can use your own domain [1].\n\n1. Buy the domain [2, 3].\n2. Contact serve@scilifelab.se.',
    );
    expect(sources).toBe(
      '[1] Other apps > FAQ: https://serve.scilifelab.se/docs/other/\n' +
        '[2] Streamlit > FAQ: https://serve.scilifelab.se/docs/streamlit/\n' +
        '[3] Dash > FAQ: https://serve.scilifelab.se/docs/dash/',
    );
  });

  it('keeps an answer without sources whole', () => {
    expect(splitAnswer('Just a reply.\n')).toEqual({ body: 'Just a reply.', sources: null });
  });

  it('finds a bold or heading "Sources" line', () => {
    expect(splitAnswer('Hi.\n\n**Sources:**\n[1] A').sources).toBe('[1] A');
    expect(splitAnswer('Hi.\n\n## Sources\n[1] A').sources).toBe('[1] A');
  });

  it('does not split at "Sources:" inside a sentence', () => {
    expect(splitAnswer('Sources: see the docs.').sources).toBeNull();
  });

  it('splits at the last "Sources:" line', () => {
    expect(splitAnswer('Hi.\nSources:\nnot this\nSources:\n[1] A')).toEqual({
      body: 'Hi.\nSources:\nnot this',
      sources: '[1] A',
    });
  });

  it('gives no sources for an empty list', () => {
    expect(splitAnswer('Hi.\n\nSources:\n')).toEqual({ body: 'Hi.', sources: null });
  });
});

describe('copyText', () => {
  it('leaves out the sources and their citations', () => {
    expect(copyText(ANSWER)).toBe(
      'Yes, you can use your own domain.\n\n1. Buy the domain.\n2. Contact serve@scilifelab.se.',
    );
  });

  it('keeps brackets that cite no listed source, and Markdown links', () => {
    expect(copyText('See [4] and [1](https://a.org) [1].\n\nSources:\n[1] A')).toBe(
      'See [4] and [1](https://a.org).',
    );
  });

  it('copies an answer without sources as it is', () => {
    expect(copyText('Reply [1].')).toBe('Reply [1].');
  });
});
