self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("La Melanina · Reserva cancelada", {
    body: "O prazo de 3 horas terminou sem aviso do Pix. A vaga foi liberada. Se já pagou, fale com o estúdio antes de pagar novamente.",
    icon: "/favicon.png",
    tag: "la-melanina-pix",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const site = windows.find((client) => new URL(client.url).pathname === "/");
    return site ? site.focus() : self.clients.openWindow("/");
  })());
});
