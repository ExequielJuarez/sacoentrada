// Cargo por servicio que paga el comprador.
// Cubre la comisión fija del sitio por entrada + la parte de la comisión de Mercado Pago (al instante)
// que paga el comprador (MP_PARTE_COMPRADOR, 50% por defecto). El resto de esa comisión la pone el organizador.
//   total = (precio × cantidad + comisión del sitio) ÷ (1 − parte del comprador × tasa de Mercado Pago con IVA)
const sitio = require("./sitio")();

const redondear = (n) => Math.round(n * 100) / 100;

// Tasa efectiva de Mercado Pago: comisión + IVA (ej: 6,19% + 21% = 7,49%)
const tasaMP = () => (sitio.comisionMP * (1 + sitio.ivaMP / 100)) / 100;
// La parte de esa tasa que se le suma al comprador
const tasaComprador = () => tasaMP() * (sitio.parteComprador / 100);

function calcular(precio, cantidad) {
  precio = Number(precio) || 0;
  cantidad = Number(cantidad) || 0;
  const subtotal = redondear(precio * cantidad);
  if (precio <= 0 || cantidad <= 0) return { subtotal, comision: 0, cargo: 0, total: subtotal };
  const comision = redondear(sitio.comisionPorEntrada * cantidad);
  // Se redondea a pesos enteros para arriba
  const total = Math.ceil((subtotal + comision) / (1 - tasaComprador()));
  const comisionMP = redondear(total * tasaMP());
  // Lo que le queda al organizador después de Mercado Pago y del sitio
  const neto = redondear(total - comisionMP - comision);
  return { subtotal, comision, cargo: redondear(total - subtotal), total, comisionMP, neto };
}

module.exports = { calcular, tasaMP, tasaComprador };
