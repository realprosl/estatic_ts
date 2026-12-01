// tcp-port-error — abrir dos listeners en el mismo puerto.
// El segundo debe fallar porque el puerto ya está en uso.
import { listen } from "estatic:net";

const first = listen(19110, "127.0.0.1");
const second = listen(19110, "127.0.0.1");
print(first.isOk() && !second.isOk() ? "error:port-in-use" : "ok:port-not-in-use");
if (first.isOk()) first.value().close();
