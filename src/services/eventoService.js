// Eventos: cartelera pública, detalle con disponibilidad y alta / edición desde el panel.
const fs = require("fs/promises");
const path = require("path");
const { Op } = require("sequelize");
const db = require("../model/database/models");
const slug = require("../helpers/slug");
const categorias = require("../helpers/categorias");
const { desdeInput } = require("../helpers/fechas");
const { esAdmin } = require("../helpers/roles");
const mp = require("../helpers/mercadopago");

const CARPETA_IMG = path.join(__dirname, "../../public/img/eventos");
const lista = (v) => [].concat(v ?? []);
const texto = (v, largo) => String(v ?? "").trim().slice(0, largo);
const entero = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? Number(v) : NaN);

// ── Lectura ────────────────────────────────────────────────

// Entradas ocupadas por función y sector: { "funcionId-sectorId": n }
// Cuenta las pagadas y las que alguien está pagando ahora (reserva vigente)
async function vendidasDe(eventoId) {
  const filas = await db.sequelize.query(
    `SELECT c.funcion_id AS f, c.sector_id AS s, SUM(c.cantidad) AS n
       FROM compras c JOIN sectores s ON s.id = c.sector_id
      WHERE s.evento_id = ? AND (c.estado = 'confirmada' OR (c.estado = 'pendiente' AND c.vence_en > NOW()))
      GROUP BY c.funcion_id, c.sector_id`,
    { replacements: [eventoId], type: db.Sequelize.QueryTypes.SELECT }
  );
  return Object.fromEntries(filas.map((r) => [`${r.f}-${r.s}`, Number(r.n)]));
}

// Datos que usan las tarjetas: próxima función y precio "desde"
function resumir(e) {
  const plano = e.get({ plain: true });
  const funciones = (plano.funciones || []).sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  const precios = (plano.sectores || []).map((s) => Number(s.precio));
  const pagos = precios.filter((p) => p > 0);
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-AR");
  // "Desde $9.000" · "Gratis" · "Gratis y desde $4.000" (si hay entradas gratis y pagas)
  let precioTexto = null;
  if (precios.length) {
    if (!pagos.length) precioTexto = "Gratis";
    else precioTexto = (pagos.length < precios.length ? "Gratis y desde " : "Desde ") + pesos(Math.min(...pagos));
  }
  return {
    ...plano,
    funciones,
    proxima: funciones[0] ? funciones[0].fecha : null,
    desde: precios.length ? Math.min(...precios) : null,
    precioTexto,
    categoriaNombre: categorias.nombre(plano.categoria),
  };
}

// Cartelera: eventos publicados que tienen alguna función por venir
async function cartelera({ categoria, q, ciudad, destacados, limite } = {}) {
  const where = { estado: "publicado" };
  if (categorias.valida(categoria)) where.categoria = categoria;
  if (ciudad) where.ciudad = ciudad;
  if (destacados) where.destacado = true;
  const busqueda = texto(q, 60);
  if (busqueda) {
    const like = { [Op.like]: `%${busqueda.replace(/[%_\\]/g, "\\$&")}%` };
    where[Op.or] = [{ titulo: like }, { lugar: like }, { ciudad: like }];
  }
  const eventos = await db.Evento.findAll({
    where,
    include: [
      { model: db.Funcion, as: "funciones", where: { fecha: { [Op.gt]: new Date() } }, required: true },
      { model: db.Sector, as: "sectores" },
    ],
  });
  const resumidos = eventos.map(resumir).sort((a, b) => new Date(a.proxima) - new Date(b.proxima));
  return limite ? resumidos.slice(0, limite) : resumidos;
}

// Ciudades con eventos publicados (para el filtro)
async function ciudades() {
  const filas = await db.Evento.findAll({ attributes: [[db.sequelize.fn("DISTINCT", db.sequelize.col("ciudad")), "ciudad"]], where: { estado: "publicado" }, raw: true });
  return filas.map((f) => f.ciudad).sort((a, b) => a.localeCompare(b, "es"));
}

// Cuántos eventos activos hay por categoría (para los accesos de la portada)
async function conteoPorCategoria() {
  const eventos = await cartelera();
  return eventos.reduce((acc, e) => ({ ...acc, [e.categoria]: (acc[e.categoria] || 0) + 1 }), {});
}

// Detalle de un evento. Los no publicados solo los ve su organizador o el admin (vista previa).
async function detalle(slugEvento, usuario) {
  const e = await db.Evento.findOne({
    where: { slug: String(slugEvento || "") },
    include: [
      { model: db.Funcion, as: "funciones", required: false, where: { fecha: { [Op.gt]: new Date() } } },
      { model: db.Sector, as: "sectores" },
      { model: db.Usuario, as: "organizador", attributes: ["id", "nombre", "productora"] },
    ],
    order: [[{ model: db.Sector, as: "sectores" }, "precio", "DESC"]],
  });
  if (!e) return null;
  const propio = usuario && (esAdmin(usuario) || usuario.id === e.organizadorId);
  if (e.estado !== "publicado" && !propio) return null;

  const evento = resumir(e);
  const vendidas = await vendidasDe(e.id);
  // Disponibles por función y sector
  evento.disponibles = {};
  evento.funciones.forEach((f) => {
    evento.sectores.forEach((s) => {
      evento.disponibles[`${f.id}-${s.id}`] = Math.max(0, s.cupo - (vendidas[`${f.id}-${s.id}`] || 0));
    });
    f.disponibles = evento.sectores.reduce((t, s) => t + evento.disponibles[`${f.id}-${s.id}`], 0);
  });
  evento.agotado = evento.funciones.every((f) => f.disponibles === 0);
  evento.vistaPrevia = e.estado !== "publicado";
  return evento;
}

// ── Panel del organizador ─────────────────────────────────

// Eventos de un organizador (o todos, para el admin) con lo vendido
async function delPanel({ organizadorId, estado } = {}) {
  const where = {};
  if (organizadorId) where.organizadorId = organizadorId;
  if (estado) where.estado = estado;
  const eventos = await db.Evento.findAll({
    where,
    include: [
      { model: db.Funcion, as: "funciones" },
      { model: db.Sector, as: "sectores" },
      { model: db.Usuario, as: "organizador", attributes: ["id", "nombre", "apellido", "productora", "email", "mpUserId"] },
    ],
    order: [["creado_en", "DESC"]],
  });
  if (!eventos.length) return [];
  const ventas = await db.sequelize.query(
    `SELECT s.evento_id AS e, SUM(c.cantidad) AS entradas, SUM(c.total - c.cargo_servicio) AS recaudado
       FROM compras c JOIN sectores s ON s.id = c.sector_id
      WHERE c.estado = 'confirmada' AND s.evento_id IN (?)
      GROUP BY s.evento_id`,
    { replacements: [eventos.map((e) => e.id)], type: db.Sequelize.QueryTypes.SELECT }
  );
  const porEvento = Object.fromEntries(ventas.map((v) => [v.e, v]));
  const ahora = new Date();
  return eventos.map((e) => {
    const r = resumir(e);
    const futuras = r.funciones.filter((f) => new Date(f.fecha) > ahora);
    const capacidad = r.sectores.reduce((t, s) => t + s.cupo, 0) * r.funciones.length;
    const v = porEvento[e.id] || {};
    return {
      ...r,
      proxima: futuras[0] ? futuras[0].fecha : null,
      terminado: !futuras.length,
      entradas: Number(v.entradas) || 0,
      recaudado: Number(v.recaudado) || 0,
      capacidad,
    };
  });
}

// Busca un evento que el usuario puede editar (el suyo, o cualquiera si es admin)
async function editable(id, usuario) {
  const e = await db.Evento.findByPk(id, {
    include: [
      { model: db.Funcion, as: "funciones" },
      { model: db.Sector, as: "sectores" },
    ],
    order: [
      [{ model: db.Funcion, as: "funciones" }, "fecha", "ASC"],
      [{ model: db.Sector, as: "sectores" }, "id", "ASC"],
    ],
  });
  if (!e || (!esAdmin(usuario) && e.organizadorId !== usuario.id)) return null;
  return e;
}

// Lee y valida lo que llega del formulario del evento
function validar(body, { existentes = {} } = {}) {
  const datos = {
    titulo: texto(body.titulo, 120),
    categoria: texto(body.categoria, 20),
    descripcion: texto(body.descripcion, 8000),
    lugar: texto(body.lugar, 100),
    direccion: texto(body.direccion, 150),
    ciudad: texto(body.ciudad, 60),
    duracionMin: texto(body.duracionMin, 4),
    edadMinima: texto(body.edadMinima, 2),
  };
  const errores = {};
  if (datos.titulo.length < 3) errores.titulo = { msg: "Escribí el nombre de la obra o el show" };
  if (!categorias.valida(datos.categoria)) errores.categoria = { msg: "Elegí una categoría" };
  if (datos.descripcion.length < 20) errores.descripcion = { msg: "Contá un poco más (al menos 20 letras)" };
  if (datos.lugar.length < 2) errores.lugar = { msg: "Escribí la sala o el teatro" };
  if (datos.ciudad.length < 2) errores.ciudad = { msg: "Escribí la ciudad" };
  if (datos.duracionMin && !(entero(datos.duracionMin) > 0 && entero(datos.duracionMin) <= 600)) errores.duracionMin = { msg: "Minutos entre 1 y 600" };
  if (datos.edadMinima && !(entero(datos.edadMinima) >= 0 && entero(datos.edadMinima) <= 21)) errores.edadMinima = { msg: "Edad entre 0 y 21" };

  // Funciones (fechas): funcion_id[] y funcion_fecha[] van en paralelo
  const ids = lista(body.funcion_id);
  const funciones = lista(body.funcion_fecha)
    .map((v, i) => ({ id: entero(ids[i]) || null, valor: String(v || "").trim(), fecha: desdeInput(v) }))
    .filter((f) => f.valor || f.id);
  if (!funciones.length) errores.funciones = { msg: "Agregá al menos una fecha" };
  else if (funciones.some((f) => !f.fecha)) errores.funciones = { msg: "Revisá las fechas: cada una necesita día y hora" };
  else if (funciones.some((f) => !f.id && f.fecha <= new Date())) errores.funciones = { msg: "Las fechas nuevas tienen que ser a futuro" };
  else if (new Set(funciones.map((f) => +f.fecha)).size !== funciones.length) errores.funciones = { msg: "Hay dos funciones con la misma fecha y hora" };

  // Sectores (tipos de entrada)
  const sIds = lista(body.sector_id), precios = lista(body.sector_precio), cupos = lista(body.sector_cupo);
  const sectores = lista(body.sector_nombre)
    .map((n, i) => ({
      id: entero(sIds[i]) || null,
      nombre: texto(n, 60),
      precioTexto: String(precios[i] ?? "").trim(),
      cupoTexto: String(cupos[i] ?? "").trim(),
    }))
    .filter((s) => s.nombre || s.precioTexto || s.cupoTexto || s.id)
    .map((s) => ({ ...s, precio: Number(s.precioTexto.replace(",", ".")), cupo: entero(s.cupoTexto) }));
  if (!sectores.length) errores.sectores = { msg: "Agregá al menos un tipo de entrada" };
  else if (sectores.some((s) => s.nombre.length < 2)) errores.sectores = { msg: "Cada tipo de entrada necesita un nombre (ej: Platea)" };
  else if (sectores.some((s) => s.precioTexto === "" || !(s.precio >= 0) || s.precio > 10000000)) errores.sectores = { msg: "Revisá los precios (0 = gratis)" };
  else if (sectores.some((s) => !(s.cupo >= 1 && s.cupo <= 100000))) errores.sectores = { msg: "La cantidad de entradas va de 1 a 100.000 por función" };
  else {
    const minimo = sectores.find((s) => s.id && existentes[s.id] && s.cupo < existentes[s.id]);
    if (minimo) errores.sectores = { msg: `"${minimo.nombre}" ya vendió ${existentes[minimo.id]} entradas en una función: el cupo no puede ser menor` };
  }

  return { datos, funciones, sectores, errores };
}

// Lo que se vuelve a mostrar en el formulario cuando hay errores
const paraFormulario = (body, v) => ({
  ...body,
  ...v.datos,
  funciones: v.funciones.map((f) => ({ id: f.id, valor: f.valor })),
  sectores: v.sectores.map((s) => ({ id: s.id, nombre: s.nombre, precio: s.precioTexto, cupo: s.cupoTexto })),
});

async function slugLibre(titulo, excepto) {
  const base = slug(titulo, 120) || "evento";
  for (let n = 1; ; n++) {
    const candidato = n === 1 ? base : `${base}-${n}`;
    const otro = await db.Evento.findOne({ where: { slug: candidato }, attributes: ["id"] });
    if (!otro || otro.id === excepto) return candidato;
  }
}

const borrarImagen = (url) => (url ? fs.unlink(path.join(CARPETA_IMG, path.basename(url))).catch(() => {}) : null);
const columnas = (d) => ({ ...d, direccion: d.direccion || null, duracionMin: d.duracionMin ? Number(d.duracionMin) : null, edadMinima: d.edadMinima ? Number(d.edadMinima) : null });

async function crear(body, file, usuario) {
  const v = validar(body);
  if (Object.keys(v.errores).length) {
    if (file) await borrarImagen(file.filename);
    return { errores: v.errores, datos: paraFormulario(body, v) };
  }
  const evento = await db.sequelize.transaction(async (t) => {
    const e = await db.Evento.create(
      {
        ...columnas(v.datos),
        organizadorId: usuario.id,
        slug: await slugLibre(v.datos.titulo),
        imagen: file ? `/img/eventos/${file.filename}` : null,
        // Lo que publica el admin sale directo; lo de los organizadores espera aprobación
        estado: esAdmin(usuario) ? "publicado" : "pendiente",
      },
      { transaction: t }
    );
    await db.Funcion.bulkCreate(v.funciones.map((f) => ({ eventoId: e.id, fecha: f.fecha })), { transaction: t });
    await db.Sector.bulkCreate(v.sectores.map((s) => ({ eventoId: e.id, nombre: s.nombre, precio: s.precio, cupo: s.cupo })), { transaction: t });
    return e;
  });
  return { evento };
}

// Máximo vendido de cada sector en una misma función: { sectorId: n }
async function maximoVendidoPorSector(eventoId) {
  const vendidas = await vendidasDe(eventoId);
  const max = {};
  for (const [clave, n] of Object.entries(vendidas)) {
    const s = clave.split("-")[1];
    max[s] = Math.max(max[s] || 0, n);
  }
  return max;
}

async function actualizar(evento, body, file, usuario) {
  const maximo = await maximoVendidoPorSector(evento.id);
  const v = validar(body, { existentes: maximo });
  const conVentas = new Set(
    (await db.Compra.findAll({ attributes: ["funcionId", "sectorId"], include: [{ model: db.Sector, as: "sector", attributes: [], where: { eventoId: evento.id } }], raw: true }))
      .flatMap((c) => [`f${c.funcionId}`, `s${c.sectorId}`])
  );
  // No se puede quitar una fecha o un sector que ya tiene entradas vendidas
  const funcionesQuedan = new Set(v.funciones.map((f) => f.id).filter(Boolean));
  const sectoresQuedan = new Set(v.sectores.map((s) => s.id).filter(Boolean));
  if (!v.errores.funciones && evento.funciones.some((f) => !funcionesQuedan.has(f.id) && conVentas.has(`f${f.id}`)))
    v.errores.funciones = { msg: "No podés borrar una fecha que ya tiene entradas vendidas" };
  if (!v.errores.sectores && evento.sectores.some((s) => !sectoresQuedan.has(s.id) && conVentas.has(`s${s.id}`)))
    v.errores.sectores = { msg: "No podés borrar un tipo de entrada que ya se vendió" };

  if (Object.keys(v.errores).length) {
    if (file) await borrarImagen(file.filename);
    return { errores: v.errores, datos: { ...paraFormulario(body, v), id: evento.id, imagen: evento.imagen, estado: evento.estado } };
  }

  const imagenVieja = evento.imagen;
  let imagen = imagenVieja;
  if (file) imagen = `/img/eventos/${file.filename}`;
  else if (body.quitarImagen === "1") imagen = null;

  await db.sequelize.transaction(async (t) => {
    await evento.update(
      {
        ...columnas(v.datos),
        slug: v.datos.titulo !== evento.titulo ? await slugLibre(v.datos.titulo, evento.id) : evento.slug,
        imagen,
        // Si lo habían rechazado y lo corrige, vuelve a revisión
        estado: evento.estado === "rechazado" && !esAdmin(usuario) ? "pendiente" : evento.estado,
      },
      { transaction: t }
    );
    const propias = new Set(evento.funciones.map((f) => f.id));
    for (const f of evento.funciones) if (!funcionesQuedan.has(f.id)) await f.destroy({ transaction: t });
    for (const f of v.funciones) {
      if (f.id && propias.has(f.id)) await db.Funcion.update({ fecha: f.fecha }, { where: { id: f.id }, transaction: t });
      else await db.Funcion.create({ eventoId: evento.id, fecha: f.fecha }, { transaction: t });
    }
    const propios = new Set(evento.sectores.map((s) => s.id));
    for (const s of evento.sectores) if (!sectoresQuedan.has(s.id)) await s.destroy({ transaction: t });
    for (const s of v.sectores) {
      const valores = { nombre: s.nombre, precio: s.precio, cupo: s.cupo };
      if (s.id && propios.has(s.id)) await db.Sector.update(valores, { where: { id: s.id }, transaction: t });
      else await db.Sector.create({ eventoId: evento.id, ...valores }, { transaction: t });
    }
  });
  if (imagenVieja && imagenVieja !== imagen) await borrarImagen(imagenVieja);
  return { evento };
}

// Solo se borra si no vendió nada (si vendió, se pausa)
async function eliminar(evento) {
  const vendio = await db.Compra.count({ where: { estado: ["confirmada", "pendiente"] }, include: [{ model: db.Sector, as: "sector", where: { eventoId: evento.id } }] });
  if (vendio) return { error: "Este evento ya vendió entradas: no se puede borrar. Podés pausarlo para que no se venda más." };
  await evento.destroy();
  await borrarImagen(evento.imagen);
  return { ok: true };
}

// Pausar / reanudar (organizador) y aprobar / rechazar / destacar (admin)
async function cambiarEstado(evento, accion, usuario, motivo) {
  const admin = esAdmin(usuario);
  if (accion === "pausar" && evento.estado === "publicado") return evento.update({ estado: "pausado" });
  if (accion === "reanudar" && evento.estado === "pausado") return evento.update({ estado: "publicado" });
  if (!admin) return null;
  if (accion === "aprobar") {
    const sectores = evento.sectores || (await db.Sector.findAll({ where: { eventoId: evento.id } }));
    const cobra = sectores.some((s) => Number(s.precio) > 0);
    const organizador = await db.Usuario.findByPk(evento.organizadorId);
    if (cobra && !mp.puedeCobrar(organizador)) return { error: "El organizador todavía no conectó su Mercado Pago: sin eso no puede cobrar las entradas." };
    return evento.update({ estado: "publicado", motivoRechazo: null });
  }
  if (accion === "rechazar") return evento.update({ estado: "rechazado", destacado: false, motivoRechazo: texto(motivo, 255) || null });
  if (accion === "destacar") return evento.update({ destacado: !evento.destacado });
  return null;
}

// Ventas de un evento para el organizador
async function ventas(evento) {
  const compras = await db.Compra.findAll({
    include: [
      { model: db.Sector, as: "sector", where: { eventoId: evento.id } },
      { model: db.Funcion, as: "funcion" },
      { model: db.Usuario, as: "usuario", attributes: ["email", "telefono"] },
    ],
    order: [["creado_en", "DESC"]],
  });
  const vendidas = await vendidasDe(evento.id);
  const porFuncion = evento.funciones.map((f) => ({
    fecha: f.fecha,
    sectores: evento.sectores.map((s) => ({ nombre: s.nombre, cupo: s.cupo, vendidas: vendidas[`${f.id}-${s.id}`] || 0 })),
  }));
  const confirmadas = compras.filter((c) => c.estado === "confirmada");
  return {
    compras,
    porFuncion,
    entradas: confirmadas.reduce((t, c) => t + c.cantidad, 0),
    recaudado: confirmadas.reduce((t, c) => t + Number(c.total) - Number(c.cargoServicio), 0),
  };
}

module.exports = { cartelera, ciudades, conteoPorCategoria, detalle, delPanel, editable, crear, actualizar, eliminar, cambiarEstado, ventas };
