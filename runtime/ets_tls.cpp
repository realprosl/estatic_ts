// Implementación de runtime/ets_tls.hpp (#377). Con ETS_RUNTIME_PRECOMPILED se compila
// aparte; si no, la incluye la propia cabecera (ver runtime/ets_api.hpp).
#include "runtime/ets_tls.hpp"
#include "runtime/ets_net.hpp"
#include <openssl/err.h>
#include <openssl/ssl.h>
#include <cstdlib>
#include <memory>
#include <string>
#include <unistd.h>
namespace ets {

ETS_API std::string tlsError(const std::string& operation) {
    const unsigned long code = ::ERR_get_error();
    if (code == 0) return operation;
    char buffer[256];
    ::ERR_error_string_n(code, buffer, sizeof(buffer));
    return operation + ": " + buffer;
}

ETS_API Result<TlsContext> createTlsServer(const std::string& certificatePath, const std::string& privateKeyPath) {
    ::OPENSSL_init_ssl(0, nullptr);
    SSL_CTX* context = ::SSL_CTX_new(::TLS_server_method());
    if (!context) return Result<TlsContext>::failure(tlsError("No se puede crear el contexto TLS"));
    ::SSL_CTX_set_min_proto_version(context, TLS1_2_VERSION);
    if (::SSL_CTX_use_certificate_chain_file(context, certificatePath.c_str()) != 1) {
        const auto error = tlsError("No se puede cargar el certificado TLS"); ::SSL_CTX_free(context); return Result<TlsContext>::failure(error);
    }
    if (::SSL_CTX_use_PrivateKey_file(context, privateKeyPath.c_str(), SSL_FILETYPE_PEM) != 1 || ::SSL_CTX_check_private_key(context) != 1) {
        const auto error = tlsError("No se puede cargar la clave privada TLS"); ::SSL_CTX_free(context); return Result<TlsContext>::failure(error);
    }
    return Result<TlsContext>::success(TlsContext{context});
}

// Fichero con las autoridades del sistema. El OpenSSL que compila install.sh no
// sabe dónde las deja cada distribución. SSL_CERT_FILE manda, como en OpenSSL.
static std::string systemCertificates() {
    if (const char* chosen = std::getenv("SSL_CERT_FILE"); chosen && *chosen) return chosen;
    static const char* const candidates[] = {
        "/etc/ssl/certs/ca-certificates.crt",                 // Debian, Ubuntu, Arch
        "/etc/pki/tls/certs/ca-bundle.crt",                   // Fedora, RHEL
        "/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem",  // RHEL
        "/etc/ssl/ca-bundle.pem",                             // openSUSE
        "/etc/ssl/cert.pem",                                  // macOS, Alpine
    };
    for (const char* path : candidates) if (::access(path, R_OK) == 0) return path;
    return "";
}

ETS_API Result<TlsContext> createTlsClient(const std::string& certificates, bool verify) {
    ::OPENSSL_init_ssl(0, nullptr);
    ::ERR_clear_error();
    SSL_CTX* context = ::SSL_CTX_new(::TLS_client_method());
    if (!context) return Result<TlsContext>::failure(tlsError("No se puede crear el contexto TLS"));
    ::SSL_CTX_set_min_proto_version(context, TLS1_2_VERSION);
    if (!verify) { ::SSL_CTX_set_verify(context, SSL_VERIFY_NONE, nullptr); return Result<TlsContext>::success(TlsContext{context}); }
    ::SSL_CTX_set_verify(context, SSL_VERIFY_PEER, nullptr);
    const std::string file = certificates.empty() ? systemCertificates() : certificates;
    const bool loaded = file.empty() ? ::SSL_CTX_set_default_verify_paths(context) == 1 : ::SSL_CTX_load_verify_locations(context, file.c_str(), nullptr) == 1;
    if (!loaded) {
        const auto error = tlsError("No se pueden cargar las autoridades de certificación" + (file.empty() ? std::string() : " de " + file)); ::SSL_CTX_free(context); return Result<TlsContext>::failure(error);
    }
    return Result<TlsContext>::success(TlsContext{context});
}
} // namespace ets
