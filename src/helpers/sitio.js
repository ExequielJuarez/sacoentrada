// Datos del sitio que se muestran en las páginas (salen del .env)
module.exports = () => ({
  nombre: process.env.SITIO_NOMBRE || "SacoEntrada",
  whatsapp: String(process.env.SITIO_WHATSAPP || "").replace(/\D/g, ""),
  email: process.env.SITIO_EMAIL || "",
  // Comisión del sitio en pesos por cada entrada paga (va a la cuenta del admin)
  comisionPorEntrada: Math.max(0, Number(process.env.COMISION_POR_ENTRADA ?? 5) || 0),
  // Comisión de Mercado Pago cobrando "al instante" (en %, sin IVA) y el IVA que se le suma
  comisionMP: Math.min(20, Math.max(0, Number(process.env.MP_COMISION ?? 6.19) || 0)),
  ivaMP: Math.min(50, Math.max(0, Number(process.env.MP_IVA ?? 21) || 0)),
  // Qué parte de la comisión de Mercado Pago paga el comprador (en %); el resto lo pone el organizador
  parteComprador: Math.min(100, Math.max(0, Number(process.env.MP_PARTE_COMPRADOR ?? 50) || 0)),
  maxEntradas: Math.min(20, Math.max(1, Number(process.env.MAX_ENTRADAS) || 10)),
});
