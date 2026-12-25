// node:dns/promises con --node-imports y --exceptions: lookup, con la primera dirección IPv4.
import { lookup as lookupAddress } from "../dns";
import { Error } from "../../prelude/error";
import { NodeError } from "./error";

export interface LookupAddress { address: string; family: number }
export async function lookup(hostname: string): Promise<LookupAddress> {
  const found: Result<string, Error> = await lookupAddress(hostname); if (found.isOk()) return { address: found.value(), family: 4 };
  const error: NodeError = new NodeError("getaddrinfo ENOTFOUND " + hostname); error.code = "ENOTFOUND"; error.syscall = "getaddrinfo"; throw error;
}
