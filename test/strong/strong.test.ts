import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { root } from "../../compiler/modules/build.ts";
import { buildNativeCompiler } from "../../compiler/build/native-compiler.ts";

test("test/strong: proyectos multi-módulo (@comptime, @cppgen/@etsgen, colecciones y strings)", async () => {
  const etsc = process.env.ESTATIC_NATIVE_BUILD ?? await buildNativeCompiler();
  const res = spawnSync("bash", ["test/strong/run.sh"], {
    cwd: root,
    encoding: "utf8",
    timeout: 180000,
    env: { ...process.env, ETSC: etsc, ESTC_ROOT: root },
  });
  assert.equal(res.status, 0, res.stdout + "\n" + res.stderr);
  assert.match(res.stdout, /PASS: 4/);
  assert.match(res.stdout, /FAIL: 0/);
});
