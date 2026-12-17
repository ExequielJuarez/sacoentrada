// Compra de entradas: muestra cuántas quedan por sector según la fecha y calcula el total.
(function () {
  const form = document.querySelector("[data-compra]");
  const datosEl = document.getElementById("datosCompra");
  if (!form || !datosEl) return;
  const datos = JSON.parse(datosEl.textContent);
  const pesos = (n) => (n === 0 ? "Gratis" : "$" + Math.round(n).toLocaleString("es-AR"));
  const cantidad = form.querySelector("[name=cantidad]");
  const elegido = (nombre) => (form.querySelector(`[name=${nombre}]:checked`) || {}).value;

  function actualizar() {
    const funcion = elegido("funcion");
    // Disponibilidad de cada sector para la fecha elegida
    form.querySelectorAll("[data-sector]").forEach((op) => {
      const quedan = funcion ? datos.disponibles[`${funcion}-${op.dataset.sector}`] : null;
      const texto = op.querySelector("[data-quedan]");
      const input = op.querySelector("input");
      const sinCupo = quedan === 0;
      op.classList.toggle("opcion--sin-cupo", sinCupo);
      input.disabled = sinCupo;
      if (sinCupo && input.checked) input.checked = false;
      texto.textContent = quedan === null ? "Elegí una fecha" : sinCupo ? "Agotado" : quedan <= 20 ? `¡Quedan ${quedan}!` : "Disponible";
    });

    const sector = elegido("sector");
    const max = funcion && sector ? Math.min(datos.max, datos.disponibles[`${funcion}-${sector}`] || 0) : datos.max;
    cantidad.max = Math.max(1, max);
    let n = Math.round(Number(cantidad.value) || 1);
    n = Math.min(Math.max(1, n), Math.max(1, max));
    if (String(n) !== cantidad.value) cantidad.value = n;

    const precio = sector ? datos.precios[sector] : null;
    const set = (sel, v) => { const el = form.querySelector(sel); if (el) el.textContent = v; };
    if (precio === null || precio === undefined) {
      set("[data-subtotal]", "—"); set("[data-cargo]", "—"); set("[data-total]", "—");
      return;
    }
    // Misma cuenta que el servidor (src/helpers/cargos.js)
    const subtotal = precio * n;
    const hayCargo = datos.fijo > 0 || datos.tasa > 0;
    const total = precio > 0 && hayCargo ? Math.ceil((subtotal + datos.fijo * n) / (1 - datos.tasa)) : subtotal;
    set("[data-subtotal]", `${n} × ${pesos(precio)}`);
    set("[data-cargo]", precio > 0 ? pesos(total - subtotal) : "Sin cargo");
    set("[data-total]", pesos(total));
  }

  form.addEventListener("change", actualizar);
  cantidad.addEventListener("input", actualizar);
  form.querySelectorAll("[data-cant]").forEach((b) =>
    b.addEventListener("click", () => {
      cantidad.value = (Number(cantidad.value) || 1) + Number(b.dataset.cant);
      actualizar();
    })
  );
  // Evita el doble clic en "Comprar"
  form.addEventListener("submit", () => {
    const boton = form.querySelector("[type=submit]");
    setTimeout(() => { boton.disabled = true; boton.textContent = "Procesando…"; }, 0);
  });
  actualizar();
})();

// Barra fija "Comprar" del celular: se esconde cuando la caja de compra ya está a la vista
(function () {
  const barra = document.querySelector("[data-barra-compra]");
  const compra = document.getElementById("comprar");
  if (!barra || !compra || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([e]) => barra.classList.toggle("barra-compra--oculta", e.isIntersecting), { threshold: 0.05 }).observe(compra);
})();
