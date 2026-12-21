/**
 * Parse a Server-Sent Events (SSE) stream read with fetch.
 *
 * POST /api/support/answer answers with text/event-stream. EventSource can only
 * send GET requests, so the response body is read with fetch and parsed here,
 * following https://html.spec.whatwg.org/multipage/server-sent-events.html:
 * lines end with \n, \r\n or \r; "field: value" lines build an event; a blank line
 * sends it; lines starting with ":" are comments. Only `event` and `data` are used.
 */

export interface SseEvent {
  /** The event type; "message" when the stream gives none. */
  event: string;
  /** The data lines of the event, joined with \n. */
  data: string;
}

/** Parses SSE text fed to it in pieces of any size. */
export class SseParser {
  private buffer = '';
  private eventType = '';
  private dataLines: string[] = [];

  /** Add the next piece of the stream; return the events it completes. */
  push(chunk: string): SseEvent[] {
    this.buffer += chunk;
    const events: SseEvent[] = [];
    for (;;) {
      const end = /\r\n|\r|\n/.exec(this.buffer);
      if (!end) break;
      // A \r at the end of the buffer may be the first half of a \r\n: wait for more.
      if (end[0] === '\r' && end.index === this.buffer.length - 1) break;
      const line = this.buffer.slice(0, end.index);
      this.buffer = this.buffer.slice(end.index + end[0].length);
      const event = this.processLine(line);
      if (event) events.push(event);
    }
    return events;
  }

  /** The stream has ended: return a last event if its blank line ended in a lone
   * \r held back by push(); an event without its blank line is dropped (as the spec says). */
  end(): SseEvent[] {
    const events: SseEvent[] = [];
    if (this.buffer !== '') {
      const event = this.processLine(this.buffer.replace(/\r$/, ''));
      if (event) events.push(event);
    }
    this.buffer = '';
    this.eventType = '';
    this.dataLines = [];
    return events;
  }

  private processLine(line: string): SseEvent | null {
    if (line === '') return this.dispatch();
    if (line.startsWith(':')) return null;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') this.eventType = value;
    else if (field === 'data') this.dataLines.push(value);
    return null;
  }

  private dispatch(): SseEvent | null {
    const event =
      this.dataLines.length > 0
        ? { event: this.eventType || 'message', data: this.dataLines.join('\n') }
        : null;
    this.eventType = '';
    this.dataLines = [];
    return event;
  }
}

/** The events of an SSE response body, in order, as they arrive. */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      yield* parser.push(decoder.decode(value, { stream: true }));
    }
    finished = true;
    yield* parser.push(decoder.decode());
    yield* parser.end();
  } finally {
    // The caller stopped early (or reading failed): close the connection.
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
