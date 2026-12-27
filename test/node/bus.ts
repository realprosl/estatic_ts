type Handler<T> = (payload: T) => void;
interface Events { login: { user: string }; logout: { user: string; ms: number } }
class Bus { private handlers: { [K in keyof Events]?: Handler<Events[K]>[] } = {}; on<K extends keyof Events>(name: K, h: Handler<Events[K]>) { (this.handlers[name] ??= []).push(h); return () => { }; } }
const b = new Bus(); b.on("login", (p) => console.log(p.user)); console.log("ok");
