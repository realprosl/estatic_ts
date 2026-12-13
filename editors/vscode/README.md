# Estatic Language Support para VS Code

Extensión sintáctica inicial para `.ts` y `.ets`:

- identificación del lenguaje;
- resaltado TypeScript reutilizado;
- resaltado específico de `mut`;
- comentarios, brackets, indentación y folding;
- snippets de funciones mutables y `Result<T>`.

Para probarla, abra `editors/vscode` con VS Code y ejecute `Extension
Development Host`. Para empaquetar:

```bash
npx @vscode/vsce package
```

Para diagnósticos y autocompletado, ver
[estatic-lsp-proxy](https://github.com/realprosl/estatic-lsp-proxy).
