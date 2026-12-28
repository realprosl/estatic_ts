/** Public JSON produced by the native frontend. No rendering or Node dependency. */
export interface DiagnosticPosition { offset: number; line: number; column: number; }
export interface DiagnosticSpan { start: DiagnosticPosition; end: DiagnosticPosition; }
export type NativeDiagnosticPhase = 'loader'|'resolver'|'lexer'|'parser'|'binder'|'checker';
export type NativeDiagnosticSeverity = 'error'|'warning'|'note';
export interface NativeDiagnostic {
  schema: 'ets-diagnostic-1';
  phase: NativeDiagnosticPhase;
  code: string;
  severity: NativeDiagnosticSeverity;
  message: string;
  file: string;
  span: DiagnosticSpan;
  generated: null|{
    sourceId: string;
    span: DiagnosticSpan;
    /** Compatibility aliases for span.start. */
    offset: number; line: number; column: number;
  };
  /** Compatibility aliases for span.start. */
  offset: number; line: number; column: number;
}
export interface LspPosition { line: number; character: number; }
export interface LspRange { start: LspPosition; end: LspPosition; }
export interface LspRelatedInformation { file: string; range: LspRange; message: string; }
export interface LspCodeSuggestion { file: string; range: LspRange; replacement: string; message: string; }
export interface LspDiagnostic {
  code: string;
  severity: 'error'|'warning';
  message: string;
  primaryLabel?: string;
  range: LspRange;
  help: string[];
  notes: string[];
  related: LspRelatedInformation[];
  suggestions: LspCodeSuggestion[];
  explain: string;
}
