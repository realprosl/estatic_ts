// La global fetch: la de estatic:fetch, que aquí lanza si la red falla, y cuya respuesta tiene json().
import request, { RequestInit, Response } from "../fetch";
export async function fetch(url: string, init?: RequestInit): Promise<Response> {
  const answer: Result<Response, Error> = await request(url, init);
  if (answer.isErr()) throw new Error("fetch failed: " + answer.error().message);
  return answer.value();
}
