// La global structuredClone.
@include("runtime/lib/node/clone.hpp")
@cpp_native("ets_node::structured_clone") function cloneNative<T>(value: T): T;
export function structuredClone<T>(value: T): T { return cloneNative<T>(value); }
