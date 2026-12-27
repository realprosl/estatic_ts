class Account {
  private static next: number = 1; static readonly currency: string = "EUR";
  readonly id: number; protected balance: number = 0; private history: number[] = [];
  constructor(protected readonly owner: string) { this.id = Account.next++; }
  deposit(n: number): void { this.balance += n; this.record(n); }
  withdraw(n: number): boolean { if (!this.allows(n)) return false; this.balance -= n; this.record(-n); return true; }
  protected allows(n: number): boolean { return this.balance >= n; }
  private record(n: number): void { this.history.push(n); }
  richer(o: Account): boolean { return this.balance > o.balance; }
  get2(): string { return `${this.owner}#${this.id}: ${this.balance} ${Account.currency} ${this.history.length}`; }
  static total(list: Account[]): number { let t = 0; for (const a of list) t += a.balance; return t; }
}
class Credit extends Account { constructor(owner: string, private limit: number) { super(owner); } protected allows(n: number): boolean { return super.allows(n) || this.balance + this.limit >= n; } }
class Fixed extends Account { private record2: number = 0; protected allows(_n: number): boolean { this.record2++; return false; } tries(): number { return this.record2; } }
class Joint extends Credit { constructor(a: string, b: string) { const both = a + "&" + b; super(both, both.length * 10); this.balance = 5; } first(): string { return this.owner.split("&")[0]; } }
const list = [new Account("ana"), new Credit("luis", 100), new Fixed("eva"), new Joint("a", "b")];
for (const a of list) { a.deposit(50); console.log(a.withdraw(70), a.withdraw(20), a.get2()); }
console.log(Account.total(list), Joint.total(list), list[1].richer(list[0]), Credit.currency); const fixed = list[2]; if (fixed instanceof Fixed) console.log(fixed.tries());
const joint = list[3] as Joint; console.log(joint.first(), joint);
