// estatic:async: retry repite mientras el resultado sea el centinela.
import { retry } from "estatic:async";

let attempts: number = 0;
async function flaky(): Promise<number> {
  attempts = attempts + 1;
  await sleep(1);
  return attempts < 3 ? -1 : attempts * 10;
}

print(await retry(flaky, 5, 2, -1));
print(attempts);
