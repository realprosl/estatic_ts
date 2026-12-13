# Pruebas del event loop (libuv)

libuv es el único backend. Este directorio tiene pruebas y benchmarks en C++ que
validan el runtime por separado; `make` los compila (ver `Makefile`). Las pruebas
TLS necesitan certificados: `tests/tls/generate_test_certs.sh`.
