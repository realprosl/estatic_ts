// API pública de compiler/lexer/ (#177): lo único que pueden importar las demás capas.
// Generado a partir de los imports reales; añade aquí lo que otra capa necesite.

export { LexerDiagnostic, LexerResult, LexerToken, tokenizeExpanded, decodeEscapes, utf8Width, utf8CodePoint, isIdentifierStartCode, isIdentifierPartCode } from "./lexer";
