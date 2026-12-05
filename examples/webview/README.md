# Ejemplos de estatic:webview

Requisitos (Linux):

    sudo apt install g++ pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev

## App con la web embebida

    cd examples/webview/embed
    etsc build embed.ts --config estatic.config.json
    cd ../app
    ../embed/build/embed dist assets.ts
    etsc build main.ts --config estatic.config.json
    ./build/app

## Callbacks async

    cd examples/webview/async
    etsc build main.ts --config estatic.config.json
    ./build/app

## Con Angular

1. `ng new mi-app` y copia `angular/*.ts.txt` a `mi-app/src/app/` quitando el
  `.txt`. En su `main.ts`,
   arranca `AppComponent` con `bootstrapApplication(AppComponent)` importándolo de
   `./app/app.component`.
2. `ng build`
3. `embed dist/mi-app/browser assets.ts` y compila `app/main.ts` con ese
   `assets.ts`. Sin embeber: quita `loadAssets()` y usa
   `serveDirectory("dist/mi-app/browser")`. Con recarga en vivo: `ng serve` y
   `useUrl("http://localhost:4200")`.

Los ficheros de Angular llevan `.txt` porque son TypeScript de Angular, no
dialecto de Estatic (`etsc fmt` no los entiende); no se compilan en la CI.
