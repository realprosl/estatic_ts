// node:timers/promises
export function setTimeout(ms: number = 1): Promise<void> { return sleep(ms); }
export async function setTimeout<T>(ms: number, value: T): Promise<T> { await sleep(ms); return value; }
