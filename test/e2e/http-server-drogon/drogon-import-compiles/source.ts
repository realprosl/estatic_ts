// http-server-drogon/drogon-import-compiles — Issues #153 y #292.
//
// El import de estatic:http/drogon elige el servidor Drogon y enlaza con
// -ldrogon. Si libdrogon-dev no está instalado, el bucket se omite (runner.ts).
// No arranca el servidor: solo comprueba que compila y enlaza.
import http from "estatic:http/drogon";

let server: Server = http.createServer()

server.get("/", (req: Request, res: Response): void => {
  res.status(200)
     .header("Content-Type", "text/plain; charset=utf-8")
     .send("hola desde drogon")
})

server.get("/hola/:nombre", (req: Request, res: Response): void => {
  res.status(200)
     .header("Content-Type", "text/plain; charset=utf-8")
     .send("hola " + http.param(req, "nombre"))
})

server.post("/echo", (req: Request, res: Response): void => {
  res.status(201)
     .header("Content-Type", "text/plain; charset=utf-8")
     .send("recibido: " + req.body)
})

print("compiled-with-drogon-import")
