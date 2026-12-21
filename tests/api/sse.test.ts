import { describe, expect, it } from 'vitest';

import { SseParser, readSse, type SseEvent } from '@/lib/api/sse';

const STREAM =
  'event: token\ndata: {"text": "Hel"}\n\n' +
  ': a comment\n' +
  'event: token\r\ndata: {"text": "lo"}\r\n\r\n' +
  'event: done\rdata: {"request_id": 1}\r\r';

const EVENTS: SseEvent[] = [
  { event: 'token', data: '{"text": "Hel"}' },
  { event: 'token', data: '{"text": "lo"}' },
  { event: 'done', data: '{"request_id": 1}' },
];

function parseInPieces(pieces: string[]): SseEvent[] {
  const parser = new SseParser();
  return [...pieces.flatMap((piece) => parser.push(piece)), ...parser.end()];
}

describe('SseParser', () => {
  it('parses a whole stream with \\n, \\r\\n and \\r line ends', () => {
    expect(parseInPieces([STREAM])).toEqual(EVENTS);
  });

  it('gives the same events wherever the stream is split', () => {
    for (let i = 0; i <= STREAM.length; i++) {
      for (let j = i; j <= STREAM.length; j++) {
        const pieces = [STREAM.slice(0, i), STREAM.slice(i, j), STREAM.slice(j)];
        expect(parseInPieces(pieces), `split at ${i}, ${j}`).toEqual(EVENTS);
      }
    }
  });

  it('joins data lines with \\n and defaults the event type to "message"', () => {
    expect(parseInPieces(['data: one\ndata:two\n\n'])).toEqual([
      { event: 'message', data: 'one\ntwo' },
    ]);
  });

  it('drops an event the stream ends before its blank line', () => {
    expect(parseInPieces(['event: done\ndata: {}\n'])).toEqual([]);
  });

  it('ignores events without data', () => {
    expect(parseInPieces(['event: ping\n\n'])).toEqual([]);
  });
});

describe('readSse', () => {
  it('reads the events of a byte stream, with UTF-8 split across chunks', async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text": "Björn ✓"}\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    });
    const events: SseEvent[] = [];
    for await (const event of readSse(body)) events.push(event);
    expect(events).toEqual([{ event: 'token', data: '{"text": "Björn ✓"}' }]);
  });
});
