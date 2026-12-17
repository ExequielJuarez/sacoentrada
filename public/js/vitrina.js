// Carrusel de la portada: pasa solo cada 5 segundos, se desliza con el dedo y tiene puntos.
// Se pausa mientras el usuario lo toca, pasa el mouse o está mirando otra pestaña.
(() => {
  const vitrina = document.querySelector("[data-vitrina]");
  if (!vitrina) return;
  const pista = vitrina.querySelector("[data-pista]");
  const slides = [...vitrina.querySelectorAll("[data-slide]")];
  const puntos = [...vitrina.querySelectorAll("[data-punto]")];
  if (slides.length < 2) return;

  const INTERVALO = 5000;
  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let actual = 0, timer = null, pausado = false;

  const ir = (i, suave = true) => {
    actual = (i + slides.length) % slides.length;
    pista.scrollTo({ left: slides[actual].offsetLeft, behavior: suave && !sinMovimiento ? "smooth" : "auto" });
  };

  // Marca el punto y oculta a los lectores de pantalla las diapositivas que no se ven
  const marcar = (i) => {
    puntos.forEach((p, j) => p.setAttribute("aria-current", j === i ? "true" : "false"));
    slides.forEach((s, j) => {
      s.setAttribute("aria-hidden", j === i ? "false" : "true");
      s.querySelectorAll("a, button").forEach((el) => (j === i ? el.removeAttribute("tabindex") : el.setAttribute("tabindex", "-1")));
    });
  };

  const reiniciar = () => {
    clearInterval(timer);
    if (!pausado && !sinMovimiento && !document.hidden) timer = setInterval(() => ir(actual + 1), INTERVALO);
  };

  // Cuál se ve: lo que esté más centrado (sirve también cuando desliza con el dedo)
  const observador = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((e) => {
        if (e.isIntersecting && e.intersectionRatio > 0.6) {
          actual = slides.indexOf(e.target);
          marcar(actual);
        }
      });
    },
    { root: pista, threshold: [0.6] }
  );
  slides.forEach((s) => observador.observe(s));

  puntos.forEach((p) => p.addEventListener("click", () => { ir(Number(p.dataset.punto)); reiniciar(); }));

  const pausar = (si) => { pausado = si; reiniciar(); };
  vitrina.addEventListener("mouseenter", () => pausar(true));
  vitrina.addEventListener("mouseleave", () => pausar(false));
  vitrina.addEventListener("focusin", () => pausar(true));
  vitrina.addEventListener("focusout", (e) => { if (!vitrina.contains(e.relatedTarget)) pausar(false); });
  // Con el dedo: mientras lo desliza no avanza solo; al soltar vuelve a contar desde cero
  pista.addEventListener("touchstart", () => pausar(true), { passive: true });
  pista.addEventListener("touchend", () => pausar(false), { passive: true });
  document.addEventListener("visibilitychange", reiniciar);
  // Al girar el celular o cambiar el tamaño, queda centrado en la misma
  addEventListener("resize", () => ir(actual, false));

  vitrina.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { ir(actual + 1); reiniciar(); }
    if (e.key === "ArrowLeft") { ir(actual - 1); reiniciar(); }
  });

  marcar(0);
  reiniciar();
})();
