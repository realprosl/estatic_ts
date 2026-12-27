enum State { Idle = "IDLE", Loading = "LOADING", Ready = "READY", Failed = "FAILED" }
type Event = { type: "FETCH"; url: string } | { type: "OK"; data: string } | { type: "ERR"; error: Error } | { type: "RESET" };
type EventType = Event["type"];
const transitions: Record<State, Partial<Record<EventType, State>>> = {
  [State.Idle]: { FETCH: State.Loading },
  [State.Loading]: { OK: State.Ready, ERR: State.Failed },
  [State.Ready]: { RESET: State.Idle, FETCH: State.Loading },
  [State.Failed]: { RESET: State.Idle },
};
type Listener = (from: State, to: State, ev: Event) => void;
class Machine {
  #state: State = State.Idle;
  #listeners = new Set<Listener>();
  readonly visits: { [S in State]: number } = { [State.Idle]: 1, [State.Loading]: 0, [State.Ready]: 0, [State.Failed]: 0 };
  get state(): State { return this.#state; }
  subscribe(l: Listener): () => void { this.#listeners.add(l); return () => { this.#listeners.delete(l); }; }
  send(ev: Event): boolean {
    const next = transitions[this.#state][ev.type];
    if (!next) return false;
    const prev = this.#state;
    this.#state = next;
    this.visits[next]++;
    this.#listeners.forEach((l) => l(prev, next, ev));
    return true;
  }
}
const m = new Machine();
const off = m.subscribe((from, to, ev) => {
  const extra = ev.type === "FETCH" ? ev.url : ev.type === "ERR" ? ev.error.message : ev.type === "OK" ? ev.data.length : "-";
  console.log(`${from} -> ${to} (${extra})`);
});
const events: Event[] = [{ type: "FETCH", url: "/a" }, { type: "ERR", error: new Error("500") }, { type: "FETCH", url: "/b" }, { type: "RESET" }, { type: "FETCH", url: "/c" }, { type: "OK", data: "hola" }];
console.log(events.map((e) => m.send(e)));
off();
m.send({ type: "RESET" });
console.log(m.state, m.visits, Object.values(State));
