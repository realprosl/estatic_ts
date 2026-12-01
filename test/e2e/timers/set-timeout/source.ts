// setTimeout dispara el callback tras N ms: imprime "scheduled" y, unos 80 ms
// después, "timer-fired". El programa termina cuando no quedan temporizadores.
let t: Timer = setTimeout((): void => {
  print("timer-fired");
}, 80);
print("scheduled");
// Descartar el Timer no lo cancela, como en JavaScript.
setTimeout((): void => { print("discarded-fired"); }, 20);
