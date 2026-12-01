// tcp-multiple — tres idas y vueltas consecutivas, cada una en su puerto.
import { listen, connect, Server, Socket } from "estatic:net";

async function echoOnce(port: number): Promise<void> {
  const server = listen(port, "127.0.0.1");
  if (!server.isOk()) { print("listen failed"); return; }
  const accepted = await server.value().accept();
  if (!accepted.isOk()) { print("accept failed"); return; }
  const data = await accepted.value().read();
  await accepted.value().write("eco:" + (data.isOk() ? data.value() : ""));
  accepted.value().end();
  server.value().close();
}

async function ask(port: number, text: string): Promise<string> {
  const socket = await connect(port, "127.0.0.1");
  if (!socket.isOk()) return "connect failed";
  await socket.value().write(text);
  const reply = await socket.value().read();
  socket.value().end();
  return reply.isOk() ? reply.value() : "";
}

async function roundtrip(port: number, text: string): Promise<string> {
  spawn(echoOnce(port));
  await sleep(50);
  return await ask(port, text);
}

print(await roundtrip(19102, "one"));
print(await roundtrip(19103, "two"));
print(await roundtrip(19104, "three"));
