// La versión con promesas de node/fs.hpp: la misma operación, en el grupo de hilos de libuv.
#pragma once
#include "runtime/ets_api.hpp"
#include "runtime/ets_async.hpp"
#include "runtime/lib/node/fs.hpp"

namespace ets_node {
inline ets::Task<Outcome> runAsync(std::string operation, Texts args) {
    co_return co_await ets::runBlocking([operation = std::move(operation), args = std::move(args)] { return run(operation, args); });
}
}  // namespace ets_node
