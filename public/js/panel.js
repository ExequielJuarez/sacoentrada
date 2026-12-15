// Formulario del evento: agregar / quitar fechas y tipos de entrada, y vista previa del afiche.
(function () {
  const form = document.querySelector("[data-form-evento]");
  if (!form) return;

  const renumerar = (lista) => lista.querySelectorAll("[data-numero]").forEach((n, i) => { n.textContent = i + 1; });

  form.addEventListener("click", (e) => {
    const agregar = e.target.closest("[data-agregar-fila]");
    if (agregar) {
      const lista = form.querySelector(`[data-filas="${agregar.dataset.agregarFila}"]`);
      const ultima = lista.lastElementChild;
      const nueva = ultima.cloneNode(true);
      nueva.querySelectorAll("input").forEach((i) => {
        // Las fechas nuevas copian la hora de la anterior (comodidad: misma hora, otro día)
        if (i.type === "datetime-local" && i.value) {
          const d = new Date(i.value);
          d.setDate(d.getDate() + 7);
          const p = (n) => String(n).padStart(2, "0");
          i.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
        } else if (i.type !== "datetime-local") i.value = "";
      });
      lista.appendChild(nueva);
      renumerar(lista);
      const primero = nueva.querySelector("input:not([type=hidden])");
      if (primero) primero.focus();
    }
    const quitar = e.target.closest("[data-quitar-fila]");
    if (quitar) {
      const lista = quitar.closest("[data-filas]");
      if (lista.children.length > 1) quitar.closest("[data-fila]").remove();
      renumerar(lista);
    }
  });

  // Vista previa del afiche elegido
  const archivo = form.querySelector("[data-afiche]");
  const vista = form.querySelector("[data-vista-afiche]");
  if (archivo && vista) {
    archivo.addEventListener("change", () => {
      const f = archivo.files && archivo.files[0];
      if (!f || !f.type.startsWith("image/")) return;
      const img = document.createElement("img");
      img.alt = "Vista previa del afiche";
      img.src = URL.createObjectURL(f);
      vista.replaceChildren(img);
    });
  }

  form.addEventListener("submit", () => {
    const boton = form.querySelector("[type=submit]");
    setTimeout(() => { boton.disabled = true; boton.textContent = "Guardando…"; }, 0);
  });
})();
