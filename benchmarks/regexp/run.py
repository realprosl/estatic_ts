#!/usr/bin/env python3
"""Compara el motor regex de Estatic (PikeVM, @comptime, @etsgen AOT) frente a C++ std::regex y Node.js (V8)."""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DIR = Path(__file__).resolve().parent


def find_etsc() -> str:
    for candidate in [
        os.environ.get("ESTATIC_NATIVE_BUILD", ""),
        str(ROOT / "build/compiler/etsc-dev"),
        str(ROOT / "build/compiler/etsc/etsc"),
        "etsc",
    ]:
        if candidate and Path(candidate).is_file():
            return candidate
    return "etsc"


def parse_metrics(output: str) -> dict[str, tuple[float, str]]:
    out = {}
    for line in output.splitlines():
        m = re.match(r"^(\w+):\s+([0-9.]+)\s+ms\s+\((.+)\)$", line.strip())
        if m:
            out[m.group(1)] = (float(m.group(2)), m.group(3))
    return out


def best_of(cmd: list[str], runs: int = 3, env=None) -> dict[str, tuple[float, str]]:
    best: dict[str, tuple[float, str]] = {}
    for _ in range(runs):
        res = subprocess.run(cmd, capture_output=True, text=True, check=True, env=env)
        cur = parse_metrics(res.stdout)
        for k, (ms, chk) in cur.items():
            if k not in best or ms < best[k][0]:
                best[k] = (ms, chk)
    return best


def main() -> None:
    etsc = find_etsc()
    env = {**os.environ, "ESTC_ROOT": str(ROOT)}
    with tempfile.TemporaryDirectory(prefix="ets-regex-bench-") as tmp:
        cpp_bin = os.path.join(tmp, "bench_std_regex")
        ets_bin = os.path.join(tmp, "bench_estatic")
        ets_cpp = os.path.join(tmp, "bench_estatic.cpp")

        print("[1/3] Compilando C++ std::regex (-O2)...")
        subprocess.run(
            ["g++", "-std=c++20", "-O2", str(DIR / "bench_std_regex.cpp"), "-o", cpp_bin],
            check=True,
        )
        print(f"[2/3] Compilando Estatic (--release --auto-ref) con {etsc}...")
        subprocess.run(
            [etsc, str(DIR / "bench_estatic.ts"), "--build", "--release", "--auto-ref", "--no-progress", "-o", ets_cpp, "--binary", ets_bin],
            check=True,
            env=env,
        )
        print("[3/3] Ejecutando (mejor de 3)...")
        cpp = best_of([cpp_bin], runs=3)
        node = best_of(["node", str(DIR / "bench_node.mjs")], runs=3)
        ets = best_of([ets_bin], runs=3)

    rows = [
        ("Email 100k (`^[^@\\s]+@[^@\\s]+\\.\\w+$`)", "email_100k", "pike_email_100k", "comptime_email_100k", "aot_email_100k"),
        ("Fechas 25k (`(?<y>\\d{4})-(?<m>\\d{2})-(?<d>\\d{2})`)", "dates_25k", "pike_dates_25k", None, "aot_dates_25k"),
        ("Prefijo + captura (`function\\s+(\\w+)`)", "keyword_scan", "pike_keyword_scan", None, "aot_keyword_scan"),
        ("Replace literal (`/error/g` -> `WARN`)", "literal_replace", "pike_literal_replace", None, None),
        ("ReDoS `/(a+)+b/` sobre `a`*22 + `c`", "redos_22", "pike_redos_22", None, None),
    ]

    print("\n| Benchmark | C++ `std::regex` | Node (V8) | Estatic PikeVM | Estatic `@comptime` | Estatic `@etsgen` AOT | Speedup vs `std::regex` |")
    print("|---|---:|---:|---:|---:|---:|---:|")
    for label, k_ref, k_pike, k_ct, k_aot in rows:
        t_cpp, chk_cpp = cpp[k_ref]
        t_node, chk_node = node[k_ref]
        t_pike, chk_pike = ets[k_pike]
        assert chk_cpp == chk_node == chk_pike, f"Checksum mismatch on {label}: cpp={chk_cpp}, node={chk_node}, pike={chk_pike}"
        s_ct = f"{ets[k_ct][0]:.2f} ms" if k_ct and k_ct in ets else "—"
        if k_ct and k_ct in ets:
            assert ets[k_ct][1] == chk_cpp
        s_aot = f"{ets[k_aot][0]:.2f} ms" if k_aot and k_aot in ets else "—"
        if k_aot and k_aot in ets:
            assert ets[k_aot][1] == chk_cpp
        best_ets = min([v for v in [t_pike, ets[k_ct][0] if k_ct and k_ct in ets else None, ets[k_aot][0] if k_aot and k_aot in ets else None] if v is not None])
        speedup = t_cpp / best_ets if best_ets > 0 else float("inf")
        print(f"| {label} | {t_cpp:.2f} ms | {t_node:.2f} ms | {t_pike:.2f} ms | {s_ct} | {s_aot} | **{speedup:.1f}×** |")

    if "pike_redos_100" in ets:
        print(f"\nExtra ReDoS (`a`*100 + `c` — imposible en `std::regex`/V8): Estatic PikeVM = {ets['pike_redos_100'][0]:.2f} ms ({ets['pike_redos_100'][1]})")


if __name__ == "__main__":
    main()
