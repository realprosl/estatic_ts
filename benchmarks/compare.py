#!/usr/bin/env python3
"""Compara programas de Estatic con su equivalente en C++ escrito a mano.

Uso: compare.py CARPETA [--runs N] [--max-ratio X] [NOMBRE...]

Compila cada par NOMBRE.ts / NOMBRE.cpp de la carpeta con -O2, comprueba que los
dos imprimen lo mismo, los mide alternados y escribe CARPETA/RESULTS.md. Sale con
error si falta un .cpp, si algo no compila, si las salidas difieren o si un ratio
supera --max-ratio.

El compilador es $ETSC (por defecto `etsc`) y el de C++, $CXX (por defecto `g++`).
"""
import argparse
import os
import pathlib
import platform
import subprocess
import sys
import time

root = pathlib.Path(__file__).resolve().parent.parent
scratch = root / "build" / "benchmarks"
cxx = os.environ.get("CXX", "g++")
etsc = os.environ.get("ETSC", "etsc")
# Por debajo de esto, lo que queda tras quitar el arranque es ruido.
NOISE_MS = 0.5


def build(command):
    env = {**os.environ, "ESTC_ROOT": os.environ.get("ESTC_ROOT", str(root))}
    done = subprocess.run(command, capture_output=True, text=True, env=env)
    if done.returncode != 0:
        sys.exit(f"No compila: {' '.join(map(str, command))}\n{done.stdout}{done.stderr}")


def build_pair(source, native, name):
    ets, cpp = scratch / f"{name}-ets", scratch / f"{name}-cpp"
    build([etsc, "build", str(source), "-o", str(scratch / f"{name}.cpp"), "--binary", str(ets), "--cxx-flag", "-O2", "--no-progress"])
    build([cxx, "-O2", "-std=c++20", str(native), "-o", str(cpp)])
    return ets, cpp


def same(left, right):
    """Las mismas líneas; los números se comparan por valor (JavaScript redondea al escribirlos)."""
    def value(line):
        try:
            return float(line)
        except ValueError:
            return line
    return [value(line) for line in left.splitlines()] == [value(line) for line in right.splitlines()]


def measure(pair, runs):
    """Mejor tiempo (ms) de cada binario, alternándolos, y lo que imprimen."""
    best, output = [float("inf")] * 2, ["", ""]
    for _ in range(runs + 2):
        for k, binary in enumerate(pair):
            start = time.perf_counter()
            done = subprocess.run([str(binary)], capture_output=True, text=True)
            elapsed = (time.perf_counter() - start) * 1000
            if done.returncode != 0:
                sys.exit(f"{binary} terminó con {done.returncode}\n{done.stderr}")
            best[k], output[k] = min(best[k], elapsed), done.stdout
    return best, output


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=pathlib.Path)
    parser.add_argument("names", nargs="*")
    parser.add_argument("--runs", type=int, default=15)
    parser.add_argument("--max-ratio", type=float)
    args = parser.parse_args()
    folder = args.folder.resolve()
    scratch.mkdir(parents=True, exist_ok=True)
    sources = sorted(folder.glob("*.ts"))
    if args.names:
        sources = [folder / f"{name}.ts" for name in args.names]
    missing = [s.name for s in sources if not s.exists() or not s.with_suffix(".cpp").exists()]
    if missing:
        sys.exit("Falta el .ts o el .cpp de: " + ", ".join(missing))

    # El arranque se mide aparte: el binario de Estatic inicializa el runtime.
    (scratch / "vacio.ts").write_text('print("");\n')
    (scratch / "vacio-native.cpp").write_text('#include <cstdio>\nint main() { std::printf("\\n"); }\n')
    base, _ = measure(build_pair(scratch / "vacio.ts", scratch / "vacio-native.cpp", "vacio"), args.runs)

    lines = [
        f"# {folder.name}: Estatic frente a C++",
        "",
        f"{platform.system()} {platform.machine()}, `-O2`, mejor de {args.runs} ejecuciones. Arranque: {base[0]:.1f} ms en Estatic y {base[1]:.1f} ms en C++.",
        "El ratio no cuenta el arranque; `-` si lo que queda es demasiado corto para medirlo.",
        "",
        "| Benchmark | Estatic (ms) | C++ (ms) | Ratio |",
        "|---|---:|---:|---:|",
    ]
    slow = []
    for source in sources:
        name = source.stem
        best, output = measure(build_pair(source, source.with_suffix(".cpp"), name), args.runs)
        if not same(*output):
            sys.exit(f"{name}: las salidas difieren\nEstatic: {output[0]}C++: {output[1]}")
        net = [best[k] - base[k] for k in range(2)]
        ratio = net[0] / net[1] if min(net) >= NOISE_MS else None
        if ratio and args.max_ratio and ratio > args.max_ratio:
            slow.append(f"{name} ({ratio:.2f}x)")
        lines.append(f"| {name} | {best[0]:.1f} | {best[1]:.1f} | {f'{ratio:.2f}x' if ratio else '-'} |")
        print(lines[-1], flush=True)
    (folder / "RESULTS.md").write_text("\n".join(lines) + "\n")
    print(f"Resultados en {folder / 'RESULTS.md'}")
    if slow:
        sys.exit("Por encima del límite: " + ", ".join(slow))


main()
