// Medición de tiempo de alta resolución como librería del runtime:
//
//   import { performance, hrtimeNs } from "estatic:perf";
//   const t0: number = performance.now();
//   ...
//   const elapsedMs: number = performance.now() - t0;

@include("runtime/lib/perf.hpp")

@cpp_native("ets_perf_lib::timeOrigin")
function nativeTimeOrigin(): number;
@cpp_native("ets_perf_lib::nowMs")
function nativeNowMs(): number;
@cpp_native("ets_perf_lib::hrtimeNs")
function nativeHrtimeNs(): bigint;

export class __PerfState {
  marks: Map<string, number> = new Map<string, number>();
  constructor() {}
}

export class PerformanceEntry {
  readonly name: string;
  readonly entryType: string;
  readonly startTime: number;
  readonly duration: number;

  constructor(name: string, entryType: string, startTime: number, duration: number) {
    this.name = name;
    this.entryType = entryType;
    this.startTime = startTime;
    this.duration = duration;
  }
}

export class Performance {
  readonly timeOrigin: number;
  readonly __state: rc<__PerfState>;

  constructor() {
    this.timeOrigin = nativeTimeOrigin();
    this.__state = new __PerfState();
  }

  /** Milisegundos monotónicos transcurridos desde timeOrigin. */
  now(): number {
    return nativeNowMs();
  }

  /** Registra una marca con el instante actual. */
  mark(name: string): PerformanceEntry {
    const at: number = nativeNowMs();
    this.__state.marks.set(name, at);
    return new PerformanceEntry(name, "mark", at, 0);
  }

  /** Mide la duración entre dos marcas (o desde startMark hasta ahora). */
  measure(name: string, startMark?: string, endMark?: string): PerformanceEntry {
    const startVal: number | undefined = startMark !== undefined ? this.__state.marks.get(startMark) : undefined;
    const endVal: number | undefined = endMark !== undefined ? this.__state.marks.get(endMark) : undefined;
    const start: number = startVal !== undefined ? startVal : 0;
    const end: number = endVal !== undefined ? endVal : nativeNowMs();
    return new PerformanceEntry(name, "measure", start, end - start);
  }

  clearMarks(name?: string): void {
    if (name !== undefined) {
      this.__state.marks.delete(name);
    } else {
      this.__state.marks.clear();
    }
  }
}

/** Reloj monotónico en nanosegundos (compatible con process.hrtime.bigint()). */
export function hrtimeNs(): bigint {
  return nativeHrtimeNs();
}

/** Instante de arranque del proceso en milisegundos desde época Unix. */
export function timeOrigin(): number {
  return nativeTimeOrigin();
}

/** Milisegundos monotónicos desde timeOrigin. */
export function now(): number {
  return nativeNowMs();
}

export const performance: Performance = new Performance();
