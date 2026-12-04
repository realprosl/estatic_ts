// Ventana de escritorio con una vista web (webview/webview 0.12.0, sobre
// WebKitGTK) y puente JavaScript ↔ Estatic. Solo Linux.
//
//   import { configure, serveDirectory, run, quit } from "estatic:webview";
//   serveDirectory("dist"); configure("Mi app", 900, 650, false);
//   run((name: string, payload: string): string => "hola " + payload);
//
// En la página: const respuesta = await window.estatic("saludar", "Ana");
// Con la variable ESTATIC_WEBVIEW_BROWSER=1 no abre ventana: sirve la página en
// 127.0.0.1 e imprime la URL para abrirla en un navegador.
// Compilar necesita: sudo apt install pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev

@include("ets_webview_async.hpp")
@include("ets_webview.hpp")
@cpp_native("estatic_webview::configure") function nativeConfigure(title: string, width: number, height: number, debug: boolean): void;
@cpp_native("estatic_webview::addAssetChunk") function nativeAddAssetChunk(path: string, base64: string): void;
@cpp_native("estatic_webview::serveDirectory") function nativeServeDirectory(directory: string): boolean;
@cpp_native("estatic_webview::useUrl") function nativeUseUrl(url: string): void;
@cpp_native("estatic_webview::usePort") function nativeUsePort(port: number): void;
@cpp_native("estatic_webview::encodeBase64") function nativeEncodeBase64(data: string): string;
@cpp_native("estatic_webview::listFiles") function nativeListFiles(directory: string): string;
@cpp_native("estatic_webview::fileBase64") function nativeFileBase64(path: string): string;
@cpp_native("estatic_webview::writeFile") function nativeWriteFile(path: string, text: string): boolean;
@cpp_native("estatic_webview::quit") function nativeQuit(): void;
@cpp_native("estatic_webview::run") function nativeRun(handler: (name: string, payload: string) => string): boolean;

// Título y tamaño de la ventana; debug activa las herramientas de desarrollo.
export function configure(title: string, width: number, height: number, debug: boolean): void { nativeConfigure(title, width, height, debug); }
// Sirve una carpeta con index.html (p. ej. dist/mi-app/browser).
export function serveDirectory(directory: string): boolean { return nativeServeDirectory(directory); }
// Fichero embebido (lo usa el módulo que genera tools/embed.ts).
export function addAssetChunk(path: string, base64: string): void { nativeAddAssetChunk(path, base64); }
// Abre una URL externa, p. ej. http://localhost:4200 de ng serve. Solo URLs de confianza.
export function useUrl(url: string): void { nativeUseUrl(url); }
// Puerto fijo del servidor local (0 = uno libre).
export function usePort(port: number): void { nativeUsePort(port); }
// Utilidades de tools/embed.ts.
export function listFiles(directory: string): string { return nativeListFiles(directory); }
export function fileBase64(path: string): string { return nativeFileBase64(path); }
export function writeFile(path: string, text: string): boolean { return nativeWriteFile(path, text); }
export function encodeBase64(data: string): string { return nativeEncodeBase64(data); }
// Abre la ventana y bloquea hasta cerrarla. handler responde a window.estatic.
export function run(handler: (name: string, payload: string) => string): boolean { return nativeRun(handler); }
export function quit(): void { nativeQuit(); }

// Como run, pero el callback es async: puede usar await sin congelar la ventana.
// Llámala desde código síncrono. No da paralelismo: todo corre en un hilo.
@cpp_native("estatic_webview::runAsync") function nativeRunAsync(handler: (name: string, payload: string) => Promise<string>): boolean;
export function runAsync(handler: (name: string, payload: string) => Promise<string>): boolean { return nativeRunAsync(handler); }
