// node:dns con --node-imports y --exceptions: lookup con callback y promises.

import { lookup as lookupAsync, LookupAddress } from "./dns_promises";
import { NodeError } from "./error";

export { LookupAddress };

export class __DnsPromises {
  constructor() {}
  lookup(hostname: string): Promise<LookupAddress> { return lookupAsync(hostname); }
}

export const promises: __DnsPromises = new __DnsPromises();

async function runLookup(hostname: string, callback: (err: NodeError | null, address: string, family: number) => void): Promise<void> {
  try {
    const res: LookupAddress = await lookupAsync(hostname);
    callback(null, res.address, res.family);
  } catch (e) {
    const err: NodeError = new NodeError(e.message);
    err.code = "ENOTFOUND";
    err.syscall = "getaddrinfo";
    callback(err, "", 0);
  }
}

export function lookup(hostname: string, callback: (err: NodeError | null, address: string, family: number) => void): void {
  runLookup(hostname, callback);
}
