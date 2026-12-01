// watchFs (estatic:fs): avisa de los cambios, también en subdirectorios nuevos,
// hasta unwatchFs. El programa termina cuando no queda ninguna vigilancia.
import fs, { watchFs, unwatchFs, FsEvent } from "estatic:fs";

const root: string = "watch-fs-e2e";
fs.rmSync(root, { recursive: true });
fs.mkdirSync(root + "/sub", { recursive: true });

let seen: string[] = [];
const watcher = watchFs(root, (event: FsEvent): void => {
  if (!seen.includes(event.path())) seen.push(event.path());
}, true);
print(watcher.valid());
print(watchFs(root + "/no-existe", (event: FsEvent): void => {}).valid());

// Espera (hasta 5 s) a que llegue el aviso de `path`.
async function waitFor(path: string): Promise<boolean> {
  for (let k: number = 0; k < 250; k = k + 1) {
    if (seen.includes(path)) return true;
    await sleep(20);
  }
  return false;
}

async function changes(): Promise<void> {
  fs.writeFileSync(root + "/a.txt", "1");
  print(await waitFor("a.txt"));
  fs.writeFileSync(root + "/sub/b.txt", "2");
  print(await waitFor("sub/b.txt"));
  fs.mkdirSync(root + "/new");
  print(await waitFor("new"));
  fs.writeFileSync(root + "/new/c.txt", "3");
  print(await waitFor("new/c.txt"));
  unwatchFs(watcher);
  unwatchFs(watcher);
  print(watcher.valid());
  fs.writeFileSync(root + "/after.txt", "4");
  await sleep(100);
  print(seen.includes("after.txt"));
  fs.rmSync(root, { recursive: true });
}

spawn(changes());
