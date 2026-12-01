// setInterval se repite hasta que su propio callback lo cancela; cancelTimer es
// idempotente y deja el Timer no válido.
let n: number = 0;
let handles: Timer[] = [];
handles.push(setInterval((): void => {
  n = n + 1;
  print(n);
  if (n == 3) { cancelTimer(handles[0]); cancelTimer(handles[0]); print(handles[0].valid()); }
}, 10));
let cancelled: Timer = setTimeout((): void => { print("no"); }, 5);
cancelTimer(cancelled);
print(cancelled.valid());
