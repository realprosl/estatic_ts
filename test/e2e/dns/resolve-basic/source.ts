// dns.lookup (estatic:dns) sobre uv_getaddrinfo: una IP literal, localhost y un
// host inválido (Result con error).
import dns from "estatic:dns";

async function resolve(host: string): Promise<string> {
  const r = await dns.lookup(host);
  return r.isOk() ? r.value() : "";
}

async function main(): Promise<void> {
  const ip: string = await resolve("127.0.0.1");
  print(ip == "127.0.0.1" ? "ok:resolved-127.0.0.1" : "fail:expected-127.0.0.1 got=" + ip);
  const ip2: string = await resolve("localhost");
  print(ip2 == "127.0.0.1" ? "ok:resolved-localhost" : "fail:localhost got=" + ip2);
  const ip3: string = await resolve("this-host-does-not-exist-zzz.invalid");
  print(ip3 == "" ? "ok:invalid-host-empty" : "fail:invalid got=" + ip3);
}

await main();
