// estatic:async: timeout devuelve el resultado si llega a tiempo, o el centinela.
import { timeout } from "estatic:async";

async function slow(ms: number, text: string): Promise<string> {
  await sleep(ms);
  return text;
}

print(await timeout(slow(5, "a tiempo"), 2000, "vencido"));
print(await timeout(slow(3000, "a tiempo"), 20, "vencido"));
