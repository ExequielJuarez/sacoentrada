// Datos del sitio que se muestran en las páginas (salen del .env)
module.exports = () => ({
  nombre: process.env.SITIO_NOMBRE || "SacoEntrada",
  whatsapp: String(process.env.SITIO_WHATSAPP || "").replace(/\D/g, ""),
  email: process.env.SITIO_EMAIL || "",
  cargoServicio: Math.min(50, Math.max(0, Number(process.env.CARGO_SERVICIO ?? 10) || 0)),
  maxEntradas: Math.min(20, Math.max(1, Number(process.env.MAX_ENTRADAS) || 10)),
});
