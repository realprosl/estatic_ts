// Globales fetch, Headers, Request, Response, Blob y FormData en --node-imports + --exceptions.
// Envuelve estatic:fetch lanzando errores como Node/WHATWG (incluyendo res.json()).

import request, {
  fetchRequest,
  Headers,
  Blob,
  BlobOptions,
  FormData,
  Request,
  RequestInit,
  Response as RawResponse,
  ResponseInit,
} from "../fetch";
import JSON from "../json";
import { SyntaxError } from "../../prelude/error";

export { Headers, Blob, BlobOptions, FormData, Request, RequestInit, ResponseInit };

async function parseJsonThrowing<T>(data: string): Promise<T> {
  const parsed: Result<T, Error> = JSON.parse<T>(data);
  if (!parsed.isOk()) throw new SyntaxError(parsed.error().message);
  return parsed.value();
}

export class Response {
  readonly __inner: RawResponse;

  constructor(body: string = "", init?: ResponseInit) {
    this.__inner = new RawResponse(body, init);
  }

  constructor(inner: RawResponse) {
    this.__inner = inner;
  }

  get status(): number { return this.__inner.status; }
  get statusText(): string { return this.__inner.statusText; }
  get ok(): boolean { return this.__inner.ok; }
  get url(): string { return this.__inner.url; }
  get headers(): Headers { return this.__inner.headers; }
  get body(): string { return this.__inner.body; }

  text(): Promise<string> { return this.__inner.text(); }
  bytes(): Promise<Uint8Array> { return this.__inner.bytes(); }
  arrayBuffer(): Promise<ArrayBuffer> { return this.__inner.arrayBuffer(); }
  blob(): Promise<Blob> { return this.__inner.blob(); }

  json<T = JsonValue>(): Promise<T> {
    return parseJsonThrowing<T>(this.__inner.body);
  }

  clone(): Response {
    return new Response(this.__inner.clone());
  }

  static fromJson<T>(data: T, init?: ResponseInit): Response {
    return new Response(RawResponse.fromJson<T>(data, init));
  }

  static redirect(url: string, status: number = 302): Response {
    return new Response(RawResponse.redirect(url, status));
  }
}

export async function fetch(url: string, init?: RequestInit): Promise<Response> {
  const answer: Result<RawResponse, Error> = await request(url, init);
  if (!answer.isOk()) throw new Error("fetch failed: " + answer.error().message);
  return new Response(answer.value());
}

export async function fetch(req: Request, init?: RequestInit): Promise<Response> {
  const answer: Result<RawResponse, Error> = await fetchRequest(req, init);
  if (!answer.isOk()) throw new Error("fetch failed: " + answer.error().message);
  return new Response(answer.value());
}
