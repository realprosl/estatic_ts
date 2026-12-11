# Precompilados de etsc

Rama generada por `seed-prebuilt.yml` desde main@3a2f1e2.
No se fusiona con main: se sobrescribe con un único commit en cada actualización.
`native-cpp/fetch-prebuilt.sh` (llamado por `install.sh`) la descarga.

- `compiler`: ast backend checker ir parser 
- `darwin-arm64`: compiler etsc inputs.sha256 
- `linux-x86_64`: compiler etsc inputs.sha256 

`by-inputs/<plataforma>/<huella>/`: las últimas compilaciones por huella de fuentes (más reciente primero en index.txt).
