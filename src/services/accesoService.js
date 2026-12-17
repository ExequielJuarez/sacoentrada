// Control de acceso en la puerta: el organizador escanea (o escribe) el código de la entrada.
// Una compra = un código = N entradas: al validarla entran todas juntas.
const db = require("../model/database/models");
const { esAdmin } = require("../helpers/roles");

// Acepta "SE-ABCD2345", "se abcd 2345", "ABCD2345" o el texto del QR
function normalizar(texto) {
  const limpio = String(texto || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const resto = limpio.startsWith("SE") && limpio.length === 10 ? limpio.slice(2) : limpio;
  return /^[A-Z0-9]{8}$/.test(resto) ? `SE-${resto}` : null;
}

const incluir = [
  { model: db.Funcion, as: "funcion", include: [{ model: db.Evento, as: "evento", attributes: ["id", "titulo", "organizadorId", "lugar"] }] },
  { model: db.Sector, as: "sector", attributes: ["nombre"] },
];

// Día calendario en hora de Argentina (el servidor puede estar en otra zona horaria)
const diaAR = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

// ¿La entrada es para hoy? Vale todo el día de la función (hora argentina)
// y también hasta 12 h después del inicio, por si la función sigue pasada la medianoche.
function esHoy(fecha, ahora = new Date()) {
  if (diaAR(fecha) === diaAR(ahora)) return true;
  const desdeInicio = ahora.getTime() - new Date(fecha).getTime();
  return desdeInicio >= 0 && desdeInicio < 12 * 3600e3;
}

function resumen(c) {
  return {
    codigo: c.codigo,
    nombre: c.nombre,
    dni: c.dni,
    cantidad: c.cantidad,
    sector: c.sector.nombre,
    evento: c.funcion.evento.titulo,
    fecha: c.funcion.fecha,
    ingresoEn: c.ingresoEn,
  };
}

// Revisa la entrada y, si está todo bien, marca el ingreso.
// confirmar = el organizador aceptó dejarla pasar aunque la función no sea hoy.
async function controlar(texto, usuario, { confirmar = false } = {}) {
  const codigo = normalizar(texto);
  if (!codigo) return { estado: "invalido", mensaje: "Ese código no tiene el formato de una entrada" };
  const c = await db.Compra.findOne({ where: { codigo }, include: incluir });
  // Una entrada de otro organizador se responde igual que una inexistente (no se filtran datos ajenos)
  if (!c || (!esAdmin(usuario) && c.funcion.evento.organizadorId !== usuario.id)) {
    return { estado: "no-existe", codigo, mensaje: "No hay ninguna entrada con ese código en tus eventos" };
  }
  const datos = resumen(c);
  if (c.estado !== "confirmada") {
    const motivo = { pendiente: "todavía no está pagada", vencida: "no se pagó", rechazada: "el pago fue rechazado", cancelada: "fue devuelta" }[c.estado] || c.estado;
    return { estado: "no-pagada", ...datos, mensaje: `Esta entrada ${motivo}` };
  }
  if (c.ingresoEn) return { estado: "usada", ...datos, mensaje: "Esta entrada ya se usó" };
  if (!esHoy(c.funcion.fecha) && !confirmar) return { estado: "otra-funcion", ...datos, mensaje: "La entrada es para otra fecha" };

  // Marca atómica: si dos personas escanean la misma entrada a la vez, entra una sola
  const [n] = await db.Compra.update({ ingresoEn: new Date(), ingresoPor: usuario.id }, { where: { id: c.id, estado: "confirmada", ingresoEn: null } });
  if (!n) {
    await c.reload();
    return { estado: "usada", ...resumen(c), mensaje: "Esta entrada ya se usó" };
  }
  await c.reload();
  return { estado: "ok", ...resumen(c), mensaje: c.cantidad > 1 ? `Pueden pasar ${c.cantidad} personas` : "Puede pasar" };
}

// Por si se marcó por error
async function deshacer(texto, usuario) {
  const codigo = normalizar(texto);
  if (!codigo) return false;
  const c = await db.Compra.findOne({ where: { codigo }, include: incluir });
  if (!c || (!esAdmin(usuario) && c.funcion.evento.organizadorId !== usuario.id)) return false;
  await c.update({ ingresoEn: null, ingresoPor: null });
  return true;
}

// Cuántas entradas ya pasaron hoy, para el contador de la pantalla
async function ingresadasHoy(usuario) {
  const desde = new Date(Date.now() - 18 * 3600e3);
  const filas = await db.Compra.findAll({
    where: { estado: "confirmada", ingresoEn: { [db.Sequelize.Op.gte]: desde } },
    attributes: ["cantidad"],
    include: [{ model: db.Funcion, as: "funcion", attributes: [], include: [{ model: db.Evento, as: "evento", attributes: [], where: esAdmin(usuario) ? {} : { organizadorId: usuario.id } }] }],
  });
  return filas.reduce((t, f) => t + f.cantidad, 0);
}

module.exports = { normalizar, controlar, deshacer, ingresadasHoy, esHoy };
