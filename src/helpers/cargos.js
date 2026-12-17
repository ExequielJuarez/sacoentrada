// Cuánto paga el comprador y cómo se reparte la plata.
// Por defecto el comprador paga SOLO el precio de la entrada: la comisión de Mercado Pago y la del sitio
// salen de lo que cobra el organizador. Se puede pasar parte al comprador con el .env:
//   MP_PARTE_COMPRADOR = % de la comisión de Mercado Pago que se le suma al comprador (0 a 100)
//   COMISION_LA_PAGA   = "comprador" para sumarle también la comisión del sitio
//   total = (precio × cantidad + comisión del sitio si la paga el comprador) ÷ (1 − parte del comprador × tasa MP)
const sitio = require("./sitio")();

const redondear = (n) => Math.round(n * 100) / 100;

// Tasa efectiva de Mercado Pago: comisión + IVA (ej: 6,19% + 21% = 7,49%)
const tasaMP = () => (sitio.comisionMP * (1 + sitio.ivaMP / 100)) / 100;
// La parte de esa tasa que se le suma al comprador
const tasaComprador = () => tasaMP() * (sitio.parteComprador / 100);
// Comisión del sitio por entrada que se le suma al comprador (0 si la paga el organizador)
const fijoComprador = () => (sitio.comisionLaPaga === "comprador" ? sitio.comisionPorEntrada : 0);
// ¿Hay algún cargo para el comprador? (para mostrar o no "cargo por servicio")
const hayCargo = () => tasaComprador() > 0 || fijoComprador() > 0;

function calcular(precio, cantidad) {
  precio = Number(precio) || 0;
  cantidad = Number(cantidad) || 0;
  const subtotal = redondear(precio * cantidad);
  if (precio <= 0 || cantidad <= 0) return { subtotal, comision: 0, cargo: 0, total: subtotal, comisionMP: 0, neto: subtotal };
  const total = hayCargo() ? Math.ceil((subtotal + fijoComprador() * cantidad) / (1 - tasaComprador())) : subtotal;
  const comisionMP = redondear(total * tasaMP());
  // La comisión del sitio nunca puede ser más de lo que queda después de Mercado Pago
  // (en entradas muy baratas el organizador no puede quedar en negativo)
  const comision = Math.max(0, Math.min(redondear(sitio.comisionPorEntrada * cantidad), Math.floor((total - comisionMP) * 100) / 100));
  // Lo que le queda al organizador después de Mercado Pago y del sitio
  const neto = redondear(total - comisionMP - comision);
  return { subtotal, comision, cargo: redondear(total - subtotal), total, comisionMP, neto };
}

module.exports = { calcular, tasaMP, tasaComprador, fijoComprador, hayCargo };
