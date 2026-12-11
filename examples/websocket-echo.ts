// =====================================================================
// websocket-echo.ts — servidor HTTP + WebSocket (#482, #483)
//
//   $ etsc build examples/websocket-echo.ts
//   $ ./build/websocket-echo.cpp.bin        # abre http://127.0.0.1:8080/
//
// La página que sirve en "/" abre un WebSocket a "/ws" y muestra los
// mensajes. Cada conexión es un id numérico: `wsSend(id, texto)` envía y
// `wsClose(id)` cierra, también desde fuera del handler; `wsBroadcast(ruta, texto)`
// difunde a todos los de una ruta. El mismo código vale con el servidor Drogon: solo
// cambia el import por "estatic:http/drogon".
//
// Seguridad: el servidor rechaza (403) un handshake cuyo Origin no coincide con
// Host. Contra páginas de otro sitio no hace falta más, pero un servidor en
// localhost debería además exigir un token (aquí, ?token=secreto) y comprobar
// la cabecera Host para no ser víctima de DNS rebinding.
// =====================================================================

import http, { websocket, wsSend, wsClose, wsQuery, wsHeader, wsBroadcast } from "estatic:http";

const page: string = `<!doctype html>
<meta charset="utf-8"><title>Estatic WebSocket</title>
<input id="text" placeholder="escribe y pulsa Enter" autofocus>
<pre id="log"></pre>
<script>
const log = document.getElementById("log");
const ws = new WebSocket("ws://" + location.host + "/ws?token=secreto");
ws.onmessage = (event) => { log.textContent += event.data + "\\n"; };
ws.onclose = () => { log.textContent += "(conexión cerrada)\\n"; };
document.getElementById("text").addEventListener("keydown", (event) => {
  if (event.key === "Enter") { ws.send(event.target.value); event.target.value = ""; }
});
</script>`;

const server = http.createServer();

server.get("/", (req: Request, res: Response): void => {
  res.header("Content-Type", "text/html; charset=utf-8").send(page);
});

websocket(server, "/ws",
  (id: number): void => {
    // Un token por sesión y la cabecera Host: cierra lo que no cuadre.
    if (wsQuery(id, "token") != "secreto") { wsClose(id); return; }
    const host: string = wsHeader(id, "host");
    if (host != "127.0.0.1:8080" && host != "localhost:8080") { wsClose(id); return; }
    wsSend(id, "bienvenido, eres el cliente " + id);
  },
  (id: number, text: string): void => {
    if (text == "salir") { wsClose(id); return; }
    // Difusión a todos los de esta ruta. Los callbacks pueden correr a la vez en
    // hilos distintos: por eso se difunde con wsBroadcast y no con una lista
    // de ids compartida.
    wsBroadcast("/ws", id + ": " + text);
  },
  (id: number): void => { print("cliente " + id + " desconectado"); });

server.listen("127.0.0.1", 8080);
