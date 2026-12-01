// tcp-close — leer de una conexión que el otro lado ya cerró devuelve "".
import { listen, connect } from "estatic:net";

async function closeAtOnce(port: number): Promise<void> {
  const server = listen(port, "127.0.0.1");
  if (!server.isOk()) return;
  const accepted = await server.value().accept();
  if (accepted.isOk()) accepted.value().end();
  server.value().close();
}

async function readClosed(port: number): Promise<string> {
  spawn(closeAtOnce(port));
  await sleep(50);
  const socket = await connect(port, "127.0.0.1");
  if (!socket.isOk()) return "connect failed";
  const data = await socket.value().read();
  socket.value().end();
  return data.isOk() ? data.value() : "error";
}

const closed: string = await readClosed(19105);
print("len=" + numberToString(closed.length));
