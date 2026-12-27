type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };
type Validator<T> = (input: T) => string | null;
const required: Validator<string> = (s) => (s.trim() ? null : "obligatorio");
const minLen = (n: number): Validator<string> => (s) => s.length >= n ? null : `mínimo ${n} caracteres`;
const matches = (re: RegExp, msg = "formato incorrecto"): Validator<string> => (s) => (re.test(s) ? null : msg);
const range = (min: number, max: number): Validator<number> => (n) => n < min || n > max ? `entre ${min} y ${max}` : null;
const all = <T>(...vs: Validator<T>[]) => (input: T): string[] => vs.map((v) => v(input)).filter((e): e is string => e !== null);

interface User { name: string; email: string; age: number; tags?: string[] }
type Schema<T> = { [K in keyof T]-?: (v: T[K]) => string[] };
const schema: Schema<User> = {
  name: all(required, minLen(2)),
  email: all(required, matches(/^\S+@\S+\.\S+$/, "correo no válido")),
  age: all(range(18, 99)),
  tags: (t) => (t && t.length > 2 ? ["demasiadas etiquetas"] : []),
};
function validate(user: User): Validation<User> {
  const errors = [
    ...schema.name(user.name).map((e) => `name: ${e}`),
    ...schema.email(user.email).map((e) => `email: ${e}`),
    ...schema.age(user.age).map((e) => `age: ${e}`),
    ...schema.tags(user.tags).map((e) => `tags: ${e}`),
  ];
  return errors.length ? { ok: false, errors } : { ok: true, value: user };
}
const samples: User[] = [
  { name: "Ana", email: "ana@x.es", age: 30 },
  { name: " ", email: "nada", age: 12, tags: ["a", "b", "c"] },
];
for (const s of samples) {
  const r = validate(s);
  console.log(r.ok ? `bien: ${r.value.name}` : r.errors);
}
const defaults = { theme: "dark", size: 12, nested: { a: 1 } };
const merged = { ...defaults, size: 14 };
console.log(merged, Object.keys(schema), JSON.stringify(merged));
