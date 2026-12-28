// Temporizadores y microtareas como librería del runtime:
//
//   import { setTimeout, clearTimeout, setInterval, clearInterval,
//            setImmediate, clearImmediate, queueMicrotask } from "estatic:timers";
//
// Envuelve los temporizadores de libuv con soporte de ref()/unref() y
// microtareas en la cola real de turnos del bucle de eventos.

@include("runtime/lib/timers.hpp")
import { __startTimeout, __startInterval } from "./async";

@cpp_native("ets_timers_lib::yieldMicrotask")
function nativeYieldMicrotask(): Promise<void>;
@cpp_native("ets_timers_lib::refTimer")
function nativeRefTimer(timer: constRef<Timer>): void;
@cpp_native("ets_timers_lib::unrefTimer")
function nativeUnrefTimer(timer: constRef<Timer>): void;
@cpp_native("ets_timers_lib::hasRefTimer")
function nativeHasRefTimer(timer: constRef<Timer>): boolean;

async function runMicrotaskAsync(callback: () => void): Promise<void> {
  await nativeYieldMicrotask();
  callback();
}

export class Timeout {
  readonly __timer: Timer;

  constructor(timer: Timer) {
    this.__timer = timer;
  }

  ref(): Timeout {
    nativeRefTimer(this.__timer);
    return this;
  }

  unref(): Timeout {
    nativeUnrefTimer(this.__timer);
    return this;
  }

  hasRef(): boolean {
    return nativeHasRefTimer(this.__timer);
  }

  close(): void {
    cancelTimer(this.__timer);
  }

  valid(): boolean {
    return this.__timer.valid();
  }
}

export function setTimeout(callback: () => void, delayMs: number = 0): Timeout {
  const ms: number = delayMs < 0 ? 0 : delayMs;
  return new Timeout(__startTimeout(callback, ms));
}

export function clearTimeout(handle: Timeout | undefined): void {
  if (handle !== undefined) cancelTimer(handle.__timer);
}

export function clearTimeout(handle: Timer | undefined): void {
  if (handle !== undefined) cancelTimer(handle);
}

export function setInterval(callback: () => void, intervalMs: number = 1): Timeout {
  const ms: number = intervalMs < 1 ? 1 : intervalMs;
  return new Timeout(__startInterval(callback, ms));
}

export function clearInterval(handle: Timeout | undefined): void {
  if (handle !== undefined) cancelTimer(handle.__timer);
}

export function clearInterval(handle: Timer | undefined): void {
  if (handle !== undefined) cancelTimer(handle);
}

export function setImmediate(callback: () => void): Timeout {
  return new Timeout(__startTimeout(callback, 0));
}

export function clearImmediate(handle: Timeout | undefined): void {
  if (handle !== undefined) cancelTimer(handle.__timer);
}

export function clearImmediate(handle: Timer | undefined): void {
  if (handle !== undefined) cancelTimer(handle);
}

export function queueMicrotask(callback: () => void): void {
  runMicrotaskAsync(callback);
}

export async function delay(ms: number = 0): Promise<void> {
  await sleep(ms < 0 ? 0 : ms);
}

export async function delayValue<T>(ms: number, value: T): Promise<T> {
  await sleep(ms < 0 ? 0 : ms);
  return value;
}
