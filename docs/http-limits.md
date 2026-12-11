# Límites HTTP

## Selección de backend

cpp-httplib es el backend por defecto. `@cpp_drogon` sobre una variable de tipo
`Server` selecciona el wrapper Drogon sin importar cómo se llame la variable.
El tipo puede estar escrito o inferirse del inicializador:

```ets
@cpp_drogon
const api = http.createServer();
```

La selección se hace al generar C++, no por petición. En el programa generado
se incluye un solo wrapper y todas las instancias `Server` usan ese backend;
no se pueden mezclar cpp-httplib y Drogon por instancia. El decorador sobre una
variable que no sea `Server` no selecciona Drogon.

Las pruebas del backend IR (`compiler/ir/cpp.test.ts`) generan, compilan y
ejecutan peticiones reales con ambos wrappers. Requieren los headers y
bibliotecas correspondientes; Drogon puede instalarse en `build/libs/drogon/`.
El CLI de bootstrap respeta esta misma selección.

## cpp-httplib

`ets::Server()` aplica esta política antes de empezar a escuchar:

| Recurso | Valor por defecto |
|---|---|
| Workers | 8, sin crecimiento dinámico |
| Cola de conexiones pendientes | 128 |
| Cuerpo de una petición | 1 MiB (1.048.576 bytes) |
| Timeout de lectura | 5 segundos |
| Timeout de escritura | 5 segundos |
| Espera entre peticiones keep-alive | 2 segundos |
| Peticiones por conexión keep-alive | 100 |

La cola contiene conexiones aceptadas, no cuerpos completos ya parseados. Al
llenarse, cpp-httplib cierra la nueva conexión; no garantiza una respuesta
`503`. El backlog del sistema operativo es independiente. Los workers pueden
quedar ocupados por conexiones keep-alive; ocho workers no equivalen a ocho
usuarios ni a una capacidad medida de peticiones por segundo.

El límite de cuerpo se aplica en el backend, antes de copiarlo al request del
dialecto. Una petición que lo supera recibe `413`. Es un cambio deliberado
respecto al default de 100 MiB de la librería vendoreada: aplicaciones que
suban archivos grandes deberán ajustar el límite.

Los timeouts son los de lectura/escritura del backend, no un deadline absoluto
para la petición ni para el handler. Un handler bloqueante no se cancela al
vencerlos. Tampoco se limita aquí el tamaño de respuestas o el estado que
conserve el código del usuario; esta política no fija un techo total de RSS.

Las cabeceras y la URI conservan los límites de compilación de la copia
vendoreada: 8.192 bytes por línea de cabecera, 100 cabeceras y 8.192 bytes de
URI. No se han añadido controles configurables en runtime para esos campos.

### Configuración

El dialecto aplica los defaults automáticamente. Todavía no hay una API `.ets`
para cambiarlos. Para integración C++ existe un constructor explícito:

```cpp
ets::HttplibServerLimits limits;
limits.workers = 4;
limits.queuedConnections = 32;
limits.bodyBytes = 2 * 1024 * 1024;
ets::Server server(limits);
```

La configuración se copia al construir el servidor; modificar el objeto
original después no cambia el servidor. Cualquier valor cero, o timeout
negativo, se considera inválido y aborta: no se permite activar accidentalmente
el comportamiento ilimitado de la librería. El escape `server.impl()` permite
a C++ avanzado sobreescribir la política y queda bajo su responsabilidad.

### Pruebas

```bash
npm run test:http-limits
# Solo cola, sin abrir sockets:
npm run test:http-limits -- --queue-only
```

La regresión compila con C++20 sin excepciones y utiliza la macro requerida
por cpp-httplib para ese modo. Verifica que la cola rechaza el exceso y drena
lo aceptado. La prueba HTTP abre un puerto efímero de loopback y comprueba los
bordes de un límite de cuerpo de 32 bytes: 32 se aceptan, 33 reciben `413` y
no llegan al handler. No requiere libuv ni Drogon.

Estas pruebas pasaron en este entorno. La variante con ASan/UBSan se incluye en
`npm run test:memory`, pero sigue pendiente completarla en un entorno donde
LeakSanitizer pueda inspeccionar `/proc`.

También existe una regresión del adaptador HTTP:

```bash
npm run test:http-routing
```

Verifica mediante seis peticiones reales en loopback que cada ruta conserva
solo sus propios nombres de parámetros, que GET y POST no los mezclan, que
peticiones sucesivas no heredan valores y que `http.header` funciona con
cualquier combinación de mayúsculas/minúsculas. El servidor se mueve después
de registrar las rutas para comprobar que sus handlers no dependen de una
referencia al objeto original. La prueba reproduce cuatro fallos antes de la
corrección y pasa los seis casos después. No requiere libuv ni Drogon.

## Drogon

Los defaults anteriores son exclusivos del wrapper cpp-httplib. No se ha
modificado ni verificado una política equivalente de conexiones, colas y cuerpo
para Drogon; faltan sus dependencias en este entorno. No debe asumirse
que cambiar de backend mediante decorador conserva esta política de recursos.

El antiguo servidor HTTP experimental se ha eliminado. Los únicos backends
del servidor mantenidos son cpp-httplib y Drogon; no hay un tercer fallback.

## WebSocket (#482, #483)

`estatic:http` (cpp-httplib) y `estatic:http/drogon` exponen la misma API de
WebSocket; el código cambia de backend solo con el import. El dialecto no tiene
un tipo `WebSocket`: **la conexión es un id numérico**, que se puede guardar y
usar fuera del handler.

```ets
import http, { websocket, wsSend, wsClose, wsQuery, wsBroadcast } from "estatic:http";
const server = http.createServer();
websocket(server, "/ws/:room",
  (id: number): void => { if (wsQuery(id, "token") != "secreto") wsClose(id); },
  (id: number, text: string): void => { wsSend(id, "eco: " + text); },
  (id: number): void => { /* cerrada */ });
server.listen("127.0.0.1", 8080);
```

| Función | Qué hace |
|---|---|
| `websocket(server, ruta, onOpen, onMessage, onClose)` | Registra la ruta (admite `:params`); los callbacks reciben el id |
| `wsSend(id, texto)` | Envía un mensaje de texto; `false` si la conexión ya se cerró. Vale desde cualquier hilo |
| `wsClose(id)` | Cierra la conexión (código 1000) |
| `wsBroadcast(ruta, texto)` | Envía a las conexiones de esa ruta (`""` = todas) y devuelve cuántas lo recibieron |
| `wsPath/wsParam/wsQuery/wsHeader(id, ...)` | Datos de la petición de handshake (`""` si no existe o ya se cerró; la cabecera no distingue mayúsculas) |
| `wsCount()` | Conexiones abiertas ahora mismo |

Ejemplo completo: `examples/websocket-echo.ts`.

- **Drogon 1.8 (el del sistema, p. ej. apt de Ubuntu 24.04, 1.8.7).** Con
  `install.sh` esto no ocurre: instala Drogon 1.9 propio (#485). Solo admite rutas WebSocket
  literales: una ruta con `:param` aborta al registrarla con un mensaje claro
  (el registro por regex es de Drogon 1.9). cpp-httplib admite `:param` siempre.
- **Solo texto.** Un mensaje binario cierra la conexión con el código 1003.
- **Concurrencia.** Los callbacks pueden ejecutarse a la vez en hilos distintos
  (cpp-httplib: el worker de cada conexión; Drogon: el hilo de E/S de la
  conexión). No compartas listas de ids ni otro estado mutable entre ellos:
  para difundir usa `wsBroadcast`. `wsSend`, `wsClose` y `wsBroadcast` son
  seguros desde cualquier hilo, y un id cerrado no es un error.
- **Límite de conexiones.** En cpp-httplib cada conexión ocupa un worker
  mientras está abierta, así que el límite por defecto son 4 conexiones con 8
  workers (`HttplibServerLimits::webSocketConnections`; debe quedar por debajo de
  `workers` para seguir atendiendo HTTP normal). La conexión que lo excede
  termina el handshake y se cierra con el código 1008. En Drogon una conexión no
  ocupa un hilo y el límite es de 1024 (`kDrogonWsMaxConnections`). Todavía no
  hay API `.ets` para configurarlos.
- **Origin.** Antes del upgrade se rechaza con `403` un `Origin` que no coincide
  con `Host` (o es `null`); un cliente sin `Origin`, que no es un navegador, pasa.
  Esto frena a las páginas de otro sitio, pero **no sustituye a un token**: un
  servidor en `localhost` debe exigir un token (p. ej. `wsQuery(id, "token")`
  en `onOpen`, cerrando con `wsClose`) y comprobar `wsHeader(id, "host")` para
  no ser víctima de DNS rebinding (donde `Origin` y `Host` coinciden).
- **Tamaño y timeouts.** cpp-httplib acepta mensajes de hasta 16 MiB, hace ping
  cada 30 s y cierra una conexión sin ninguna trama durante 300 s (los valores
  de la librería vendoreada). Drogon usa los suyos.
- **Cierre desde el servidor.** `wsClose` envía la trama de cierre; la
  conexión se libera cuando el cliente responde o vence el timeout.

### Pruebas

```bash
npm run test:http-ws          # cpp-httplib: servidor y clientes reales en loopback
```

Cubre eco, `open/close`, query/cabecera/parámetro, envío desde otro hilo, cierre
desde el servidor, difusión por ruta, límite de conexiones, mensaje binario y
`Origin` ajeno. No requiere libuv ni Drogon.

Con Drogon instalado (`libdrogon`, `libtrantor`, `jsoncpp`), la misma batería:

```bash
g++ -std=c++20 -DCPPHTTPLIB_NO_EXCEPTIONS -I. runtime/tests/test_http_ws_drogon.cpp \
  -ldrogon -ltrantor -ljsoncpp -lpthread -lssl -lcrypto -lz -luuid -ldl -lresolv \
  -o build/http-ws-drogon/test && build/http-ws-drogon/test
```

Pasa con Drogon 1.9.10 compilado desde el código fuente. No forma parte de
`npm test`, porque la CI no instala Drogon.
