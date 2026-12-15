// Comportamiento común: menú ☰, avisos, mostrar contraseña, confirmaciones, filtros e imprimir.
(function () {
  const $ = (s, c = document) => c.querySelector(s);

  // ── Menú ☰: cajón lateral (celular y tablet) ──
  const boton = $("[data-menu]");
  const cajon = $("#menuPrincipal");
  const abrirMenu = (abrir) => {
    if (!boton || !cajon) return;
    boton.setAttribute("aria-expanded", String(abrir));
    document.body.classList.toggle("menu-abierto", abrir);
    if (abrir) {
      cajon.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => cajon.classList.add("abierto")));
      const cerrar = $(".cajon__cerrar", cajon);
      if (cerrar) cerrar.focus({ preventScroll: true });
    } else if (!cajon.hidden) {
      cajon.classList.remove("abierto");
      setTimeout(() => { if (!cajon.classList.contains("abierto")) cajon.hidden = true; }, 280);
      boton.focus({ preventScroll: true });
    }
  };
  if (boton) boton.addEventListener("click", () => abrirMenu(cajon.hidden));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") abrirMenu(false); });
  matchMedia("(min-width: 1000px)").addEventListener("change", (m) => { if (m.matches) abrirMenu(false); });

  // ── Aviso flotante ──
  const toast = $("#toast");
  let tiempo;
  window.avisar = (mensaje) => {
    if (!toast) return;
    toast.textContent = mensaje;
    toast.classList.add("visible");
    clearTimeout(tiempo);
    tiempo = setTimeout(() => toast.classList.remove("visible"), 4000);
  };
  const flash = $("#flash");
  if (flash) setTimeout(() => window.avisar(flash.dataset.mensaje), 150);

  document.addEventListener("click", (e) => {
    // Cerrar el cajón (fondo oscuro o botón ✕)
    if (e.target.closest("[data-cerrar-menu]")) abrirMenu(false);
    // Mostrar / ocultar contraseña
    const b = e.target.closest("[data-ver-clave]");
    if (b) {
      const input = b.parentElement.querySelector("input");
      const ver = input.type === "password";
      input.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Ver";
      b.setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña");
    }
    // Imprimir (entrada o lista de ventas)
    if (e.target.closest("[data-imprimir]")) window.print();
    // Cerrar el menú de usuario al tocar afuera
    document.querySelectorAll("details.usuario[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); });
  });

  // Formularios que piden confirmación (borrar…) o un motivo (rechazar)
  document.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-confirmar]");
    if (f && !confirm(f.dataset.confirmar)) return e.preventDefault();
    const m = e.target.closest("[data-motivo]");
    if (m) {
      const motivo = prompt("¿Por qué se rechaza? El organizador lo va a ver (opcional):");
      if (motivo === null) return e.preventDefault();
      m.querySelector("[name=motivo]").value = motivo;
    }
  });

  // Filtros que se aplican solos al elegir una opción
  document.querySelectorAll("[data-auto-enviar]").forEach((s) => s.addEventListener("change", () => s.form.submit()));

  // Casillas que muestran u ocultan otro bloque (ej: "Quiero publicar mis eventos")
  document.querySelectorAll("[data-mostrar]").forEach((c) => {
    const bloque = $(c.dataset.mostrar);
    const pintar = () => { bloque.hidden = !c.checked; };
    c.addEventListener("change", pintar);
    pintar();
  });
})();
