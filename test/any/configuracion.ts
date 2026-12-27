// configuración con JSON.parse
interface Server { host: string; port: number; tags?: string[] }
const text = '{"name":"app","server":{"host":"h","port":80,"tags":["a","b"]},"flags":{"debug":true,"level":null},"list":[1,2,{"x":3}]}';
const cfg = JSON.parse(text);
console.log(cfg.name, cfg.server.port + 1, cfg.flags.debug, cfg.list.length, cfg.list[2].x);
console.log(cfg);
const server: Server = cfg.server;
server.port = 8080;
console.log(cfg.server.port, cfg.server === server, server.tags);
cfg.server.host = "nuevo";
console.log(server.host, cfg.missing, cfg.missing?.deep.er);
cfg.extra = { a: 1, b: [1, "dos", null] };
delete cfg.flags;
console.log(JSON.stringify(cfg), Object.keys(cfg));
for (const [k, v] of Object.entries(cfg)) console.log(k, typeof v);
for (const k in cfg.extra) console.log(k);
let total: any = 0; for (const n of [1, 2, 3]) total += n; console.log(total, total * 2, total + "x");
const { name, server: { host }, nada = 5 } = cfg; console.log(name, host, nada);
