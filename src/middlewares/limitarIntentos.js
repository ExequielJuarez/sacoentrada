// Freno contra la fuerza bruta por IP (login, códigos por email, registro).
// El freno que ya había iba en la sesión, y un atacante lo saltea borrando la cookie:
// este cuenta por dirección IP, en memoria del servidor.
//   limitarIntentos({ max: 10, ventanaMs: 15 min }) → después de "max" intentos fallidos
//   en la ventana, responde 429 hasta que pase el tiempo.
const registros = new Map(); // clave → { cantidad, desde }

// Limpieza cada 10 minutos para que el mapa no crezca sin fin
setInterval(() => {
  const ahora = Date.now();
  for (const [clave, r] of registros) if (ahora - r.desde > r.ventanaMs) registros.delete(clave);
}, 10 * 60 * 1000).unref();

module.exports = ({ max = 10, ventanaMs = 15 * 60 * 1000, nombre = "general" } = {}) =>
  (req, res, next) => {
    if (req.method !== "POST") return next();
    const clave = `${nombre}:${req.ip}`;
    const ahora = Date.now();
    let r = registros.get(clave);
    if (!r || ahora - r.desde > ventanaMs) {
      r = { cantidad: 0, desde: ahora, ventanaMs };
      registros.set(clave, r);
    }
    if (r.cantidad < max) {
      // Solo cuentan los intentos fallidos (respuesta 4xx): entrar bien no gasta intentos
      res.on("finish", () => { if (res.statusCode >= 400 && res.statusCode !== 429) r.cantidad += 1; });
      return next();
    }

    const minutos = Math.ceil((r.desde + ventanaMs - ahora) / 60000);
    const mensaje = `Demasiados intentos desde tu conexión. Probá de nuevo en ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
    res.set("Retry-After", String(minutos * 60));
    if (req.accepts(["html", "json"]) === "json") return res.status(429).json({ ok: false, mensaje });
    res.status(429).render("error", { titulo: "Demasiados intentos", mensaje, codigo: 429 });
  };
