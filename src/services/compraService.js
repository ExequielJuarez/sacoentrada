// Compra de entradas: controla el cupo dentro de una transacción para no vender de más.
const crypto = require("crypto");
const { Op } = require("sequelize");
const db = require("../model/database/models");
const sitio = require("../helpers/sitio")();
const { esAdmin } = require("../helpers/roles");
const mp = require("../helpers/mercadopago");
const path = require("path");
const ejs = require("ejs");
const correo = require("../helpers/correo");
const fechas = require("../helpers/fechas");
const formatoPesos = (n) => (Number(n) === 0 ? "Gratis" : "$" + Math.round(Number(n)).toLocaleString("es-AR"));

// Minutos que se guarda el lugar mientras la persona paga
const MINUTOS_PARA_PAGAR = 15;
// Lugares ocupados: pagados + los que se están pagando ahora
const ocupaLugar = () => ({ [Op.or]: [{ estado: "confirmada" }, { estado: "pendiente", venceEn: { [Op.gt]: new Date() } }] });

// Código para mostrar en la puerta: SE-7K2M9QX4 (sin letras que se confundan: 0/O, 1/I)
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => "SE-" + Array.from(crypto.randomBytes(8), (b) => LETRAS[b % LETRAS.length]).join("");

const redondear = (n) => Math.round(n * 100) / 100;
const cargos = require("../helpers/cargos");

// usuario = null cuando compra sin cuenta (en ese caso el email es obligatorio)
async function comprar(usuario, eventoId, body) {
  const funcionId = Number(body.funcion);
  const sectorId = Number(body.sector);
  const cantidad = Number(body.cantidad);
  const nombre = String(body.nombre || "").trim().slice(0, 90);
  const dni = String(body.dni || "").replace(/\D/g, "");
  const email = usuario ? usuario.email : String(body.email || "").trim().toLowerCase().slice(0, 120);

  const errores = {};
  if (!funcionId) errores.funcion = { msg: "Elegí una fecha" };
  if (!sectorId) errores.sector = { msg: "Elegí la ubicación" };
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > sitio.maxEntradas) errores.cantidad = { msg: `Podés comprar de 1 a ${sitio.maxEntradas} entradas` };
  if (nombre.length < 3) errores.nombre = { msg: "Escribí nombre y apellido" };
  if (!/^\d{7,9}$/.test(dni)) errores.dni = { msg: "Revisá el DNI (solo números)" };
  if (!usuario && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errores.email = { msg: "Escribí un email válido" };
  if (Object.keys(errores).length) return { errores };

  try {
    const compra = await db.sequelize.transaction(async (t) => {
      // Bloquea el sector: dos compras a la vez del mismo sector esperan su turno
      const sector = await db.Sector.findOne({ where: { id: sectorId, eventoId }, transaction: t, lock: t.LOCK.UPDATE });
      const funcion = await db.Funcion.findOne({ where: { id: funcionId, eventoId, fecha: { [Op.gt]: new Date() } }, transaction: t });
      const evento = await db.Evento.findByPk(eventoId, { transaction: t });
      if (!sector || !funcion || !evento || evento.estado !== "publicado") throw new Error("NO_DISPONIBLE");
      // Si el organizador desconectó su Mercado Pago, no se puede cobrar
      if (Number(sector.precio) > 0 && !mp.puedeCobrar(await db.Usuario.findByPk(evento.organizadorId, { transaction: t }))) throw new Error("SIN_COBRO");

      const vendidas = (await db.Compra.sum("cantidad", { where: { funcionId, sectorId, ...ocupaLugar() }, transaction: t })) || 0;
      const quedan = sector.cupo - vendidas;
      if (quedan < cantidad) throw Object.assign(new Error("SIN_CUPO"), { quedan });

      const precio = Number(sector.precio);
      const { cargo, comision, total } = cargos.calcular(precio, cantidad);
      const gratis = precio === 0;
      return db.Compra.create(
        {
          codigo: nuevoCodigo(),
          usuarioId: usuario ? usuario.id : null,
          email,
          clave: crypto.randomBytes(12).toString("hex"),
          funcionId,
          sectorId,
          cantidad,
          precioUnitario: precio,
          cargoServicio: cargo,
          comisionSitio: comision,
          total,
          nombre,
          dni,
          // Las gratis quedan confirmadas al toque; las pagas esperan a Mercado Pago
          estado: gratis ? "confirmada" : "pendiente",
          venceEn: gratis ? null : new Date(Date.now() + MINUTOS_PARA_PAGAR * 60 * 1000),
          pagadaEn: gratis ? new Date() : null,
        },
        { transaction: t }
      );
    });
    if (compra.estado === "confirmada") avisarPorEmail(compra.id); // entradas gratis
    return { compra };
  } catch (e) {
    if (e.message === "SIN_CUPO") return { error: e.quedan > 1 ? `Solo quedan ${e.quedan} entradas en esa ubicación.` : e.quedan === 1 ? "Solo queda 1 entrada en esa ubicación." : "Esa ubicación se agotó para esa fecha." };
    if (e.message === "NO_DISPONIBLE") return { error: "Esa función ya no está a la venta." };
    if (e.message === "SIN_COBRO") return { error: "Este evento no está recibiendo pagos en este momento. Probá más tarde." };
    throw e;
  }
}

const incluirTodo = [
  { model: db.Funcion, as: "funcion", include: [{ model: db.Evento, as: "evento" }] },
  { model: db.Sector, as: "sector" },
];

// Entradas del cliente, separadas en próximas y pasadas
async function delUsuario(usuarioId) {
  const compras = await db.Compra.findAll({ where: { usuarioId, estado: ["confirmada", "pendiente"] }, include: incluirTodo, order: [[{ model: db.Funcion, as: "funcion" }, "fecha", "ASC"]] });
  const ahora = new Date();
  return {
    proximas: compras.filter((c) => new Date(c.funcion.fecha) > ahora),
    pasadas: compras.filter((c) => new Date(c.funcion.fecha) <= ahora).reverse(),
  };
}

// ¿Es quien compró? Con cuenta: su usuario. Sin cuenta: la compró en este navegador o tiene el link con la clave.
function esComprador(c, usuario, invitado = {}) {
  if (usuario && c.usuarioId && c.usuarioId === usuario.id) return true;
  if (invitado.clave && c.clave && invitado.clave === c.clave) return true; // link del email
  if (c.usuarioId) return false;
  return (invitado.codigos || []).includes(c.codigo);
}

// Una entrada: la ve quien la compró, el organizador del evento o el admin
async function porCodigo(codigo, usuario, invitado) {
  const c = await db.Compra.findOne({ where: { codigo: String(codigo || "").toUpperCase() }, include: incluirTodo });
  if (!c) return null;
  const puede = esComprador(c, usuario, invitado) || (usuario && (esAdmin(usuario) || c.funcion.evento.organizadorId === usuario.id));
  return puede ? c : null;
}

// Compras hechas sin cuenta en este navegador
async function deInvitado(codigos) {
  if (!codigos || !codigos.length) return { proximas: [], pasadas: [] };
  const compras = await db.Compra.findAll({ where: { codigo: codigos, usuarioId: null, estado: ["confirmada", "pendiente"] }, include: incluirTodo, order: [[{ model: db.Funcion, as: "funcion" }, "fecha", "ASC"]] });
  const ahora = new Date();
  return { proximas: compras.filter((c) => new Date(c.funcion.fecha) > ahora), pasadas: compras.filter((c) => new Date(c.funcion.fecha) <= ahora).reverse() };
}

// Al crear cuenta o ingresar, las compras sin cuenta de este navegador pasan a su cuenta
async function asignarAUsuario(codigos, usuarioId) {
  if (!codigos || !codigos.length) return 0;
  const [n] = await db.Compra.update({ usuarioId }, { where: { codigo: codigos, usuarioId: null } });
  return n;
}

// ── Email con la entrada ───────────────────────────────────

// Manda la entrada una sola vez (aunque Mercado Pago avise dos veces)
async function enviarEntrada(compraId) {
  const [, meta] = await db.sequelize.query("UPDATE compras SET email_enviado_en = NOW() WHERE id = ? AND estado = 'confirmada' AND email_enviado_en IS NULL", { replacements: [compraId] });
  if (!(meta?.affectedRows > 0)) return false;
  try {
    const compra = await db.Compra.findByPk(compraId, { include: [...incluirTodo, { model: db.Usuario, as: "usuario", attributes: ["email"] }] });
    const para = compra.email || compra.usuario?.email;
    if (!para) return false;
    const base = mp.config().sitioUrl || `http://localhost:${process.env.PORT || 3000}`;
    const link = `${base}/entradas/${compra.codigo}?k=${compra.clave}`;
    const html = await ejs.renderFile(path.join(__dirname, "../views/emails/entrada.ejs"), { compra, link, sitio, fechas, formatoPesos });
    const ev = compra.funcion.evento;
    const texto = [
      `Tu compra está confirmada: ${ev.titulo}`,
      `${fechas.dia(compra.funcion.fecha)} ${fechas.hora(compra.funcion.fecha)} h · ${ev.lugar}, ${ev.ciudad}`,
      `${compra.cantidad} × ${compra.sector.nombre} · Total ${formatoPesos(compra.total)}`,
      `Código para la puerta: ${compra.codigo} (a nombre de ${compra.nombre}, DNI ${compra.dni})`,
      `Ver tu entrada: ${link}`,
    ].join("\n");
    const adjuntos = [{ filename: `qr-${compra.codigo}.png`, content: await require("../helpers/qr").png(compra.codigo), cid: "qr-entrada" }];
    await correo.enviar({ para, asunto: `Tu entrada para ${ev.titulo} · ${compra.codigo}`, html, texto, adjuntos });
    return true;
  } catch (e) {
    // Si falló, se libera la marca para poder reintentar
    await db.Compra.update({ emailEnviadoEn: null }, { where: { id: compraId } });
    throw e;
  }
}

// Se llama sin esperar: un problema con el correo no frena la compra
const avisarPorEmail = (compraId) => enviarEntrada(compraId).catch((e) => console.error("❌ Email de la entrada:", e.message));

// ── Pago ───────────────────────────────────────────────────

const pendienteVigente = (c) => c.estado === "pendiente" && c.venceEn && new Date(c.venceEn) > new Date();

// A dónde mandar a pagar: link de Mercado Pago (se crea una vez) o la pantalla de prueba
async function linkDePago(compra) {
  if (!mp.activo()) return `/pagos/simulado/${compra.codigo}`;
  if (compra.mpLink && compra.mpLink.includes("sandbox") === mp.config().prueba) return compra.mpLink;

  const evento = compra.funcion.evento;
  const organizador = await db.Usuario.scope("conMP").findByPk(evento.organizadorId);
  const token = await mp.tokenDe(organizador);
  const { sitioUrl, prueba } = mp.config();
  const usuario = compra.usuarioId ? await db.Usuario.findByPk(compra.usuarioId) : null;
  const cargo = Number(compra.cargoServicio);
  // A tu cuenta va solo tu comisión; el resto del cargo es lo que se queda Mercado Pago
  const comisionSitio = compra.comisionSitio === null || compra.comisionSitio === undefined ? cargo : Number(compra.comisionSitio);
  const items = [
    {
      id: `sector-${compra.sectorId}`,
      title: `${evento.titulo} · ${compra.sector.nombre}`.slice(0, 250),
      description: `${require("../helpers/fechas").larga(compra.funcion.fecha)} h · ${evento.lugar}`.slice(0, 250),
      category_id: "tickets",
      quantity: compra.cantidad,
      unit_price: Number(compra.precioUnitario),
      currency_id: "ARS",
    },
  ];
  if (cargo > 0) items.push({ id: "cargo-servicio", title: "Cargo por servicio", quantity: 1, unit_price: cargo, currency_id: "ARS" });

  const vuelta = `${sitioUrl}/entradas/${compra.codigo}/vuelta?k=${compra.clave}`;
  const pref = await mp.crearPreferencia(
    token,
    {
      items,
      payer: usuario ? { email: usuario.email, name: usuario.nombre, surname: usuario.apellido || undefined } : { email: compra.email || undefined },
      external_reference: compra.codigo,
      // Tu comisión: sale del pago y va a la cuenta del sitio; el resto, al organizador
      marketplace_fee: comisionSitio,
      notification_url: `${sitioUrl}/pagos/mercadopago/aviso?compra=${compra.codigo}`,
      back_urls: { success: vuelta, pending: vuelta, failure: vuelta },
      auto_return: "approved",
      // Sin pago en efectivo (Rapipago / Pago Fácil): tarda días y el lugar se guarda solo unos minutos
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }], installments: 12 },
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: new Date(compra.venceEn).toISOString(),
      statement_descriptor: sitio.nombre.slice(0, 13).toUpperCase(),
    },
    `pref-${compra.codigo}`
  );
  const link = prueba && pref.sandbox_init_point ? pref.sandbox_init_point : pref.init_point;
  await compra.update({ mpPreferencia: pref.id, mpLink: link });
  return link;
}

// Aplica el estado de un pago de Mercado Pago a la compra
async function aplicarPago(compra, pago) {
  const s = pago.status;
  if (s === "approved") {
    // Controla que se haya pagado el total (por si alguien arma un pago trucho)
    if (Number(pago.transaction_amount) + 0.01 < Number(compra.total)) {
      console.error(`⚠️  Pago ${pago.id} de ${compra.codigo}: monto ${pago.transaction_amount} menor al total ${compra.total}`);
      return compra;
    }
    if (compra.estado !== "confirmada") {
      await compra.update({ estado: "confirmada", mpPagoId: String(pago.id), pagadaEn: new Date(), venceEn: null });
      avisarPorEmail(compra.id);
    }
  } else if (s === "in_process" || s === "pending" || s === "authorized") {
    // Mercado Pago lo está revisando: se guarda el lugar hasta 2 días más
    if (compra.estado === "pendiente") await compra.update({ mpPagoId: String(pago.id), venceEn: new Date(Date.now() + 2 * 24 * 3600 * 1000) });
  } else if (s === "rejected" || s === "cancelled") {
    // Rechazado: puede probar con otra tarjeta mientras el lugar siga guardado; si no, se libera solo al vencer
    if (compra.estado === "pendiente") await compra.update({ mpPagoId: String(pago.id) });
  } else if (s === "refunded" || s === "charged_back") {
    await compra.update({ estado: "cancelada", mpPagoId: String(pago.id) });
  }
  return compra;
}

// Consulta el pago a Mercado Pago (con la cuenta del organizador) y actualiza la compra
async function sincronizarPago(codigo, pagoId) {
  if (!mp.activo() || !codigo || !pagoId) return null;
  const compra = await db.Compra.findOne({ where: { codigo: String(codigo).toUpperCase() }, include: incluirTodo });
  if (!compra) return null;
  const organizador = await db.Usuario.scope("conMP").findByPk(compra.funcion.evento.organizadorId);
  const pago = await mp.obtenerPago(await mp.tokenDe(organizador), pagoId);
  if (pago.external_reference !== compra.codigo) return null; // ese pago no es de esta compra
  return aplicarPago(compra, pago);
}

// Modo simulado: el comprador aprueba o rechaza el pago a mano
async function simularPago(compra, aprobar) {
  if (mp.activo()) return null;
  return aplicarPago(compra, { id: "SIM-" + Date.now(), status: aprobar ? "approved" : "rejected", transaction_amount: Number(compra.total) });
}

// Libera los lugares de quienes no terminaron de pagar
async function vencerReservas() {
  const [, meta] = await db.sequelize.query("UPDATE compras SET estado = 'vencida' WHERE estado = 'pendiente' AND vence_en IS NOT NULL AND vence_en < NOW()");
  return meta?.affectedRows || 0;
}

module.exports = { enviarEntrada, comprar, delUsuario, deInvitado, asignarAUsuario, esComprador, porCodigo, pendienteVigente, linkDePago, sincronizarPago, simularPago, vencerReservas, MINUTOS_PARA_PAGAR };
