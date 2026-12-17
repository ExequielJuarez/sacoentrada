// Control de acceso: escanea el QR de la entrada con la cámara (o se escribe el código)
// y le pregunta al servidor si puede pasar. Usa BarcodeDetector si el navegador lo tiene
// (Chrome en Android) y si no, jsQR (iPhone, Firefox…).
(() => {
  const $ = (s) => document.querySelector(s);
  const visor = $("[data-visor]"), video = $("[data-video]"), botonCamara = $("[data-camara]"), ayuda = $("[data-ayuda]");
  const form = $("[data-manual]"), panel = $("[data-resultado]");
  let flujo = null, detector = null, lienzo = null, leyendo = false, ultimo = null, enviando = false;

  const fechaTexto = (f) =>
    new Date(f).toLocaleString("es-AR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(/^./, (l) => l.toUpperCase());

  // ── Cámara ──
  async function abrirCamara() {
    if (!navigator.mediaDevices?.getUserMedia) {
      ayuda.textContent = "Este navegador no deja usar la cámara. Escribí el código abajo.";
      return;
    }
    try {
      botonCamara.disabled = true;
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      video.srcObject = flujo;
      await video.play();
      visor.hidden = false;
      botonCamara.textContent = "Cerrar cámara";
      ayuda.textContent = "Apuntá al código QR de la entrada.";
      if ("BarcodeDetector" in window) {
        try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch { detector = null; }
      }
      if (!detector && !window.jsQR) await cargarJsQR();
      leyendo = true;
      requestAnimationFrame(leer);
    } catch (e) {
      ayuda.textContent = e.name === "NotAllowedError"
        ? "No diste permiso para la cámara. Habilitalo en el candado de la barra de direcciones, o escribí el código abajo."
        : "No se pudo abrir la cámara. Escribí el código abajo.";
      cerrarCamara();
    } finally {
      botonCamara.disabled = false;
    }
  }

  function cerrarCamara() {
    leyendo = false;
    flujo?.getTracks().forEach((t) => t.stop());
    flujo = null;
    visor.hidden = true;
    botonCamara.textContent = "Abrir cámara para escanear";
  }

  const cargarJsQR = () =>
    new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = "/js/vendor/jsQR.js";
      s.onload = ok;
      s.onerror = mal;
      document.head.appendChild(s);
    });

  async function leer() {
    if (!leyendo) return;
    if (video.readyState >= 2 && !enviando && panel.hidden) {
      let texto = null;
      try {
        if (detector) {
          const r = await detector.detect(video);
          texto = r[0]?.rawValue || null;
        } else if (window.jsQR) {
          lienzo ||= document.createElement("canvas");
          const lado = Math.min(video.videoWidth, video.videoHeight, 720);
          const escala = lado / Math.min(video.videoWidth, video.videoHeight);
          lienzo.width = Math.round(video.videoWidth * escala);
          lienzo.height = Math.round(video.videoHeight * escala);
          const ctx = lienzo.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, lienzo.width, lienzo.height);
          const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
          texto = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data || null;
        }
      } catch { /* cuadro ilegible: se prueba con el siguiente */ }
      if (texto) {
        navigator.vibrate?.(60);
        await revisar(texto);
      }
    }
    setTimeout(() => requestAnimationFrame(leer), detector ? 120 : 200);
  }

  // ── Servidor ──
  async function pedir(url, datos) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(datos), credentials: "same-origin" });
    if (r.status === 401 || r.redirected) { location.href = "/ingresar?volver=/panel/control"; throw new Error("sesión"); }
    return r.json();
  }

  async function revisar(codigo, confirmar = false) {
    if (enviando) return;
    enviando = true;
    try {
      const r = await pedir("/panel/control", { codigo, confirmar });
      ultimo = r.codigo || codigo;
      mostrar(r);
      if (typeof r.ingresadas === "number") $("[data-ingresadas]").textContent = r.ingresadas;
    } catch (e) {
      if (e.message !== "sesión") mostrar({ estado: "error-red", mensaje: "Sin conexión. Probá de nuevo." });
    } finally {
      enviando = false;
    }
  }

  // ── Pantalla del resultado (grande y a color, para verla de lejos) ──
  const TITULOS = {
    ok: ["ok", "✓ Adelante"],
    usada: ["error", "✕ Ya usada"],
    "no-pagada": ["error", "✕ No válida"],
    "no-existe": ["error", "✕ No existe"],
    invalido: ["error", "✕ Código inválido"],
    "otra-funcion": ["aviso", "⚠ Otra fecha"],
    "error-red": ["aviso", "⚠ Error"],
  };

  function mostrar(r) {
    const [tipo, titulo] = TITULOS[r.estado] || ["aviso", "⚠"];
    panel.className = `resultado resultado--${tipo}`;
    $("[data-titulo]").textContent = titulo;
    $("[data-mensaje]").textContent = r.mensaje || "";
    const filas = [];
    if (r.nombre) {
      filas.push(["Entradas", r.cantidad, true], ["A nombre de", r.nombre], ["DNI", r.dni], ["Ubicación", r.sector], ["Evento", r.evento], ["Función", fechaTexto(r.fecha)]);
      if (r.ingresoEn && r.estado !== "ok") filas.push(["Entró", fechaTexto(r.ingresoEn)]);
      filas.push(["Código", r.codigo]);
    }
    const dl = $("[data-datos]");
    dl.replaceChildren(...filas.map(([k, v, grande]) => {
      const d = document.createElement("div");
      if (grande) d.className = "resultado__grande";
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = v;
      d.append(dt, dd);
      return d;
    }));
    dl.hidden = !filas.length;
    $("[data-confirmar]").hidden = r.estado !== "otra-funcion";
    $("[data-deshacer]").hidden = !(r.estado === "ok" || r.estado === "usada");
    panel.hidden = false;
    document.body.style.overflow = "hidden";
    $("[data-siguiente]").focus();
  }

  function siguiente() {
    panel.hidden = true;
    document.body.style.overflow = "";
    form.reset();
    // Espera un momento para no volver a leer el mismo QR que sigue delante de la cámara
    enviando = true;
    setTimeout(() => { enviando = false; }, 1200);
  }

  botonCamara.addEventListener("click", () => (flujo ? cerrarCamara() : abrirCamara()));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const codigo = form.codigo.value.trim();
    if (codigo) revisar(codigo);
  });
  $("[data-siguiente]").addEventListener("click", siguiente);
  $("[data-confirmar]").addEventListener("click", () => { panel.hidden = true; revisar(ultimo, true); });
  $("[data-deshacer]").addEventListener("click", async () => {
    if (!confirm("¿Deshacer el ingreso de esta entrada? Va a poder usarse de nuevo.")) return;
    try {
      const r = await pedir("/panel/control/deshacer", { codigo: ultimo });
      if (typeof r.ingresadas === "number") $("[data-ingresadas]").textContent = r.ingresadas;
      siguiente();
    } catch { /* sin conexión: queda como estaba */ }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) siguiente(); });
  // Al salir de la pestaña se apaga la cámara (batería y privacidad)
  document.addEventListener("visibilitychange", () => { if (document.hidden && flujo) cerrarCamara(); });
})();
