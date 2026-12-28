// node:timers: reexporta estatic:timers.
export {
  Timeout,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  setImmediate,
  clearImmediate,
  queueMicrotask,
} from "../timers";
