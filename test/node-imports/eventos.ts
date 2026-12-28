import { EventEmitter } from "node:events";
import Emisor from "events";

interface User { name: string; age?: number }
const bus = new EventEmitter();
bus.on("user", (u: User) => { console.log("alta", u.name, u.age ?? "sin edad"); });
bus.once("user", (u: User) => { console.log("solo una vez", u.name); });
bus.on("suma", (a: number, b: number) => { console.log(a + b); });
bus.on("suma", (a: number) => { console.log("solo el primero", a); });
bus.on("fin", () => { console.log("fin"); });
console.log(bus.emit("user", { name: "Ana" }), bus.emit("user", { name: "Luis", age: 3 }));
console.log(bus.emit("suma", 2, 3), bus.emit("nadie"), bus.emit("fin", 1), bus.listenerCount("suma"), bus.eventNames());

const show = (text: string) => { console.log("ver", text); };
function other(text: string): void { console.log("otra", text); }
bus.on("texto", show).on("texto", other).on("texto", show);
bus.emit("texto", "uno"); bus.off("texto", show); bus.emit("texto", "dos"); bus.removeListener("texto", show); bus.off("texto", other); console.log(bus.emit("texto", "tres"));
let total = 0; const typed = new Emisor<{ dato: [number]; par: [name: string, list: number[]] }>();
typed.on("dato", (n) => { total += n; }); typed.on("par", (name, list) => { console.log(name, list.length); });
typed.emit("dato", 4); typed.emit("dato", 5); typed.emit("par", "x", [1, 2, 3]); console.log(total); typed.removeAllListeners("dato"); console.log(typed.emit("dato", 1), total);

class Store extends EventEmitter {
  private items: string[] = [];
  constructor(readonly label: string) { super(); }
  add(item: string): void { this.items.push(item); this.emit("added", item, this.items.length); }
}
const store = new Store("s"); store.on("added", (item: string, count: number) => { console.log(store.label.length, item, count); }); store.add("a"); store.add("b"); console.log(store.listenerCount("added"));
const order: string[] = []; bus.on("orden", () => { order.push("b"); }); bus.prependListener("orden", () => { order.push("a"); }); bus.emit("orden"); console.log(order.join(""));
const onceOrder: string[] = []; bus.on("po", () => { onceOrder.push("2"); }); bus.prependOnceListener("po", () => { onceOrder.push("1"); }); console.log(bus.listeners("po").length); bus.emit("po"); bus.emit("po"); console.log(onceOrder.join(""), bus.listeners("po").length);
const re: string[] = []; const late = () => { re.push("late"); };
bus.on("re", () => { re.push("a"); bus.on("re", late); bus.off("re", late); bus.on("re", late); });
bus.on("re", () => { re.push("b"); });
bus.emit("re"); bus.emit("re"); console.log(re.join(","));
try { bus.emit("error", new Error("sin oyentes")); } catch (e) { console.log((e as Error).message); }
try { bus.emit("error", new Error("tres"), 1, 2); } catch (e) { console.log((e as Error).message); }
try { bus.emit("error", new Error("cuatro"), 1, 2, 3); } catch (e) { console.log((e as Error).message); }
bus.on("error", (e: Error) => { console.log("capturado", e.message); }); bus.emit("error", new Error("con oyente"));
