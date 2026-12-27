import { existsSync, writeFileSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import os from "node:os";

type Command = "add" | "list" | "done" | "help";
interface Todo { id: number; text: string; done: boolean }

const file = path.join(os.tmpdir(), `todo-${process.pid}.json`);
const commands: Record<Command, (args: string[]) => void> = {
  add(args) {
    const todos = load();
    const id = Math.max(0, ...todos.map((t) => t.id)) + 1;
    todos.push({ id, text: args.join(" "), done: false });
    save(todos);
    console.log(`añadida #${id}`);
  },
  list() {
    for (const { id, text, done } of load()) console.log(`${done ? "[x]" : "[ ]"} ${id} ${text}`);
  },
  done([id]) {
    const todos = load();
    const todo = todos.find((t) => t.id === Number(id));
    if (!todo) { console.log("no existe", id); return; }
    todo.done = true;
    save(todos);
  },
  help: () => console.log("uso: todo " + Object.keys(commands).join("|")),
};
function load(): Todo[] {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf-8")) as Todo[]) : [];
}
function save(todos: Todo[]): void {
  writeFileSync(file, JSON.stringify(todos, null, 2));
}
function isCommand(s: string): s is Command {
  return s in commands;
}
function run(argv: string[]) {
  const [cmd = "help", ...args] = argv;
  if (!isCommand(cmd)) { console.log(`orden desconocida: ${cmd}`); return; }
  commands[cmd](args);
}
run(["add", "comprar", "pan"]);
run(["add", "leer"]);
run(["done", "1"]);
run(["done", "9"]);
run(["list"]);
run([]);
run(["borrar"]);
unlinkSync(file);
