const byId = (id) => document.getElementById(id);
byId("greet").addEventListener("click", async () => {
  byId("out").textContent = await window.estatic("greet", byId("name").value);
});
byId("quit").addEventListener("click", () => window.estatic("quit", ""));
