// node:stream/promises: pipeline asíncrono sobre streams.

import { Readable, Writable, Transform } from "./stream";

export async function pipeline(source: Readable, destination: Writable): Promise<void> {
  for await (const chunk of source) {
    destination.write(chunk);
  }
  destination.end();
}

export async function pipeline(source: Readable, transform: Transform, destination: Writable): Promise<void> {
  source.pipe(transform.__writable);
  for await (const chunk of transform) {
    destination.write(chunk);
  }
  destination.end();
}
