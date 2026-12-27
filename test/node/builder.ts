type Op = "=" | "<" | ">" | "like";
type Primitive = string | number | boolean | null;
interface Query { readonly table: string; readonly fields: readonly string[]; readonly wheres: readonly [string, Op, Primitive][]; readonly limit?: number; order?: { field: string; dir: "asc" | "desc" } }
class QueryBuilder {
  #q: Query;
  private constructor(q: Query) { this.#q = q; }
  static from(table: string): QueryBuilder { return new QueryBuilder({ table, fields: [], wheres: [] }); }
  #with(patch: Partial<Query>): QueryBuilder { return new QueryBuilder({ ...this.#q, ...patch }); }
  select(...fields: string[]) { return this.#with({ fields: [...this.#q.fields, ...fields] }); }
  where(field: string, op: Op, value: Primitive) { return this.#with({ wheres: [...this.#q.wheres, [field, op, value]] }); }
  orderBy(field: string, dir: "asc" | "desc" = "asc") { return this.#with({ order: { field, dir } }); }
  limit(limit: number) { return this.#with({ limit }); }
  build(): { sql: string; params: Primitive[] } {
    const { table, fields, wheres, limit, order } = this.#q;
    const parts = [`SELECT ${fields.length ? fields.join(", ") : "*"} FROM ${table}`];
    const params: Primitive[] = [];
    if (wheres.length > 0) {
      const conds = wheres.map(([f, op, v]) => { params.push(v); return `${f} ${op.toUpperCase()} $${params.length}`; });
      parts.push("WHERE " + conds.join(" AND "));
    }
    if (order) parts.push(`ORDER BY ${order.field} ${order.dir.toUpperCase()}`);
    if (limit !== undefined) parts.push(`LIMIT ${limit}`);
    return { sql: parts.join(" "), params };
  }
}
const base = QueryBuilder.from("users").where("active", "=", true);
const q = base.select("id", "name").where("age", ">", 18).orderBy("name").limit(10);
console.log(base.build());
console.log(q.build().sql);
console.log(q.build().params);
class Pizza { size = 0; toppings: string[] = []; }
class PizzaBuilder { private p = new Pizza(); size(n: number) { this.p.size = n; return this; } top(t: string) { this.p.toppings.push(t); return this; } build() { return this.p; } }
console.log(new PizzaBuilder().size(30).top("queso").top("atún").build());
