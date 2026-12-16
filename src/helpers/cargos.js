// Cargo por servicio que paga el comprador.
// Cubre la comisión de Mercado Pago (cobrando al instante) + la comisión fija del sitio por entrada,
// así el organizador recibe el precio de la entrada completo.
//   total = (precio × cantidad + comisión del sitio) ÷ (1 − tasa de Mercado Pago con IVA)
const sitio = require("./sitio")();

const redondear = (n) => Math.round(n * 100) / 100;

// Tasa efectiva de Mercado Pago: comisión + IVA (ej: 6,19% + 21% = 7,49%)
const tasaMP = () => (sitio.comisionMP * (1 + sitio.ivaMP / 100)) / 100;

function calcular(precio, cantidad) {
  precio = Number(precio) || 0;
  cantidad = Number(cantidad) || 0;
  const subtotal = redondear(precio * cantidad);
  if (precio <= 0 || cantidad <= 0) return { subtotal, comision: 0, cargo: 0, total: subtotal };
  const comision = redondear(sitio.comisionPorEntrada * cantidad);
  // Se redondea a pesos enteros para arriba: el organizador nunca queda corto
  const total = Math.ceil((subtotal + comision) / (1 - tasaMP()));
  return { subtotal, comision, cargo: redondear(total - subtotal), total };
}

module.exports = { calcular, tasaMP };
