// Servidor TLS (estatic:tls): un certificado que no existe da un Result con
// error. El handshake real lo cubre compiler/ir/cpp.test.ts.
import tls from "estatic:tls";

const server = tls.createServer({ cert: "no-existe-cert.pem", key: "no-existe-key.pem" });
print(server.isOk() ? "fail:created" : "tls-error-ok");
