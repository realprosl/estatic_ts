// tcp-large-message — envía 64 KiB por TCP y comprueba que llegan todos.
import { listen, connect } from "estatic:net";

async function sendLarge(port: number, size: number): Promise<void> {
  const server = listen(port, "127.0.0.1");
  if (!server.isOk()) return;
  const accepted = await server.value().accept();
  if (accepted.isOk()) {
    await accepted.value().write("x".repeat(size));
    accepted.value().end();
  }
  server.value().close();
}

async function receiveAll(port: number, size: number): Promise<number> {
  spawn(sendLarge(port, size));
  await sleep(50);
  const socket = await connect(port, "127.0.0.1");
  if (!socket.isOk()) return -1;
  let total: number = 0;
  while (total < size) {
    const chunk = await socket.value().read();
    const text: string = chunk.isOk() ? chunk.value() : "";
    if (text.length == 0) break;
    total = total + text.length;
  }
  socket.value().end();
  return total;
}

const received: number = await receiveAll(19101, 65536);
print("size=" + numberToString(received));
