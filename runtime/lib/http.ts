// Servidor HTTP ligero (cpp-httplib, una cabecera) como librería del runtime (#292):
//
//   import http, { param } from "estatic:http";
//   const server = http.createServer();
//   server.get("/users/:id", (req: Request, res: Response): void => { res.status(200).send("hola " + param(req, "id")); });
//   server.listen("127.0.0.1", 8080);
//   const r = await http.fetch("http://...");   // el cliente, también en estatic:fetch
//
// Para mucho tráfico, el mismo código con import ... from "estatic:http/drogon".
// Cada programa enlaza solo el servidor que importa.

@include("runtime/lib/http.hpp")
import fetchUrl, { RequestInit, Response as FetchResponse } from "./fetch";
import { Error } from "../prelude/error";

@cpp_native("ets_http_lib::createServer") function nativeCreateServer(): Server;
@cpp_native("ets_http_lib::param") function nativeParam(request: Request, name: string): string;
@cpp_native("ets_http_lib::query") function nativeQuery(request: Request, name: string): string;
@cpp_native("ets_http_lib::header") function nativeHeader(request: Request, name: string): string;

// Un servidor nuevo; se configura con server.get/post/put/patch/delete(ruta,
// (req: Request, res: Response): void => …) y se arranca con server.listen.
export function createServer(): Server { return nativeCreateServer(); }
// Parámetro de la ruta (/users/:id), de la query (?q=) o cabecera de la petición.
export function param(request: Request, name: string): string { return nativeParam(request, name); }
export function query(request: Request, name: string): string { return nativeQuery(request, name); }
export function header(request: Request, name: string): string { return nativeHeader(request, name); }

// WebSocket (#482, #483). La conexión es un id numérico: el dialecto no tiene un
// tipo WebSocket, y un id se puede guardar, enviar a otro hilo o usar fuera del
// handler (difusión, empujar diagnósticos).
@cpp_native("ets_http_lib::websocket") function nativeWebsocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void;
@cpp_native("ets_http_lib::wsSend") function nativeWsSend(id: number, text: string): boolean;
@cpp_native("ets_http_lib::wsClose") function nativeWsClose(id: number): void;
@cpp_native("ets_http_lib::wsPath") function nativeWsPath(id: number): string;
@cpp_native("ets_http_lib::wsParam") function nativeWsParam(id: number, name: string): string;
@cpp_native("ets_http_lib::wsQuery") function nativeWsQuery(id: number, name: string): string;
@cpp_native("ets_http_lib::wsHeader") function nativeWsHeader(id: number, name: string): string;
@cpp_native("ets_http_lib::wsBroadcast") function nativeWsBroadcast(path: string, text: string): number;
@cpp_native("ets_http_lib::wsCount") function nativeWsCount(): number;

@cpp_native("ets::httpClientGetAsync") function nativeGet(url: string): Promise<Result<HttpClientResponse, string>>;
@cpp_native("ets::httpClientPostAsync") function nativePost(url: string, body: string, contentType: string): Promise<Result<HttpClientResponse, string>>;

// Los nombres del antiguo builtin http (express/server y el cliente get/post).
export function express(): Server { return nativeCreateServer(); }
export function server(): Server { return nativeCreateServer(); }
export function get(url: string): Promise<Result<HttpClientResponse, string>> { return nativeGet(url); }
export function post(url: string, body: string, contentType: string = "text/plain"): Promise<Result<HttpClientResponse, string>> { return nativePost(url, body, contentType); }

export function fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>> { return fetchUrl(url, init); }

// Registra un WebSocket en `path` (admite :params). onOpen/onMessage/onClose
// reciben el id de la conexión; los mensajes son de texto (uno binario cierra la
// conexión). Misma API en estatic:http y estatic:http/drogon.
export function websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void { nativeWebsocket(server, path, onOpen, onMessage, onClose); }
// Envía un mensaje de texto; false si la conexión ya está cerrada. Vale desde cualquier hilo.
export function wsSend(id: number, text: string): boolean { return nativeWsSend(id, text); }
// Cierra la conexión (código 1000).
export function wsClose(id: number): void { nativeWsClose(id); }
// Ruta, parámetro de ruta, query y cabecera de la petición de handshake ("" si no existe o ya se cerró).
export function wsPath(id: number): string { return nativeWsPath(id); }
export function wsParam(id: number, name: string): string { return nativeWsParam(id, name); }
export function wsQuery(id: number, name: string): string { return nativeWsQuery(id, name); }
export function wsHeader(id: number, name: string): string { return nativeWsHeader(id, name); }
// Envía `text` a todas las conexiones abiertas cuya ruta de petición sea `path` ("" = todas) y devuelve
// a cuántas llegó. Es la forma segura de difundir: los callbacks pueden correr a la vez en hilos distintos,
// así que no compartas listas de ids entre ellos.
export function wsBroadcast(path: string, text: string): number { return nativeWsBroadcast(path, text); }
// Conexiones abiertas ahora mismo.
export function wsCount(): number { return nativeWsCount(); }

export default class http {
  static createServer(): Server { return createServer(); }
  static param(request: Request, name: string): string { return param(request, name); }
  static query(request: Request, name: string): string { return query(request, name); }
  static header(request: Request, name: string): string { return header(request, name); }
  static websocket(server: constRef<Server>, path: string, onOpen: (id: number) => void, onMessage: (id: number, text: string) => void, onClose: (id: number) => void): void { websocket(server, path, onOpen, onMessage, onClose); }
  static wsSend(id: number, text: string): boolean { return wsSend(id, text); }
  static wsClose(id: number): void { wsClose(id); }
  static wsPath(id: number): string { return wsPath(id); }
  static wsParam(id: number, name: string): string { return wsParam(id, name); }
  static wsQuery(id: number, name: string): string { return wsQuery(id, name); }
  static wsHeader(id: number, name: string): string { return wsHeader(id, name); }
  static wsBroadcast(path: string, text: string): number { return wsBroadcast(path, text); }
  static wsCount(): number { return wsCount(); }
  static express(): Server { return express(); }
  static server(): Server { return server(); }
  static get(url: string): Promise<Result<HttpClientResponse, string>> { return get(url); }
  static post(url: string, body: string, contentType: string = "text/plain"): Promise<Result<HttpClientResponse, string>> { return post(url, body, contentType); }
  static fetch(url: string, init?: RequestInit): Promise<Result<FetchResponse, Error>> { return fetchUrl(url, init); }
}
