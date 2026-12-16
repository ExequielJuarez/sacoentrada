const mp = require("../helpers/mercadopago");
// Panel del organizador: sus eventos, alta / edición y ventas. El admin además modera.
const db = require("../model/database/models");
const eventos = require("../services/eventoService");
const noEncontrado = require("../helpers/noEncontrado");
const { paraInput } = require("../helpers/fechas");
const { esAdmin } = require("../helpers/roles");

const form = (extra = {}) => ({
  titulo: "Publicar evento",
  estilo: "panel",
  seccion: "nuevo",
  modo: "nuevo",
  errores: {},
  errorImagen: null,
  datos: { funciones: [{ valor: "" }], sectores: [{ nombre: "General", precio: "", cupo: "" }] },
  ...extra,
});

// Evento de la base → valores del formulario
const aFormulario = (e) => ({
  ...e.get({ plain: true }),
  duracionMin: e.duracionMin ?? "",
  edadMinima: e.edadMinima ?? "",
  funciones: e.funciones.map((f) => ({ id: f.id, valor: paraInput(f.fecha) })),
  sectores: e.sectores.map((s) => ({ id: s.id, nombre: s.nombre, precio: String(Number(s.precio)), cupo: String(s.cupo) })),
});

async function cargar(req, res) {
  const e = await eventos.editable(req.params.id, req.usuario);
  if (!e) noEncontrado(req, res);
  return e;
}

module.exports = {
  async misEventos(req, res) {
    const lista = await eventos.delPanel({ organizadorId: req.usuario.id });
    const totales = lista.reduce((t, e) => ({ entradas: t.entradas + e.entradas, recaudado: t.recaudado + e.recaudado }), { entradas: 0, recaudado: 0 });
    const cobros = { conectado: mp.puedeCobrar(req.usuario), estado: mp.estadoConexion(req.usuario), simulado: !mp.activo(), sitioEnPrueba: mp.activo() && mp.config().prueba, desde: req.usuario.mpConectadoEn };
    res.render("panel/eventos", { titulo: "Mis eventos", estilo: "panel", seccion: "eventos", lista, totales, moderacion: false, cobros });
  },

  nuevo(req, res) {
    res.render("panel/evento-form", form());
  },

  async crear(req, res) {
    if (req.errorImagen) return res.status(422).render("panel/evento-form", form({ datos: { ...form().datos, ...req.body }, errorImagen: req.errorImagen }));
    const r = await eventos.crear(req.body, req.file, req.usuario);
    if (r.errores) return res.status(422).render("panel/evento-form", form({ datos: r.datos, errores: r.errores }));
    req.session.flash = r.evento.estado === "publicado" ? "Evento publicado: ya está en la cartelera" : "Evento enviado: lo revisamos y te avisamos cuando esté publicado";
    res.redirect("/panel");
  },

  async editar(req, res) {
    const e = await cargar(req, res);
    if (!e) return;
    res.render("panel/evento-form", form({ titulo: "Editar evento", seccion: "eventos", modo: "editar", datos: aFormulario(e) }));
  },

  async actualizar(req, res) {
    const e = await cargar(req, res);
    if (!e) return;
    const vista = (extra) => form({ titulo: "Editar evento", seccion: "eventos", modo: "editar", ...extra });
    if (req.errorImagen) return res.status(422).render("panel/evento-form", vista({ datos: { ...aFormulario(e), ...req.body, funciones: aFormulario(e).funciones, sectores: aFormulario(e).sectores }, errorImagen: req.errorImagen }));
    const r = await eventos.actualizar(e, req.body, req.file, req.usuario);
    if (r.errores) return res.status(422).render("panel/evento-form", vista({ datos: r.datos, errores: r.errores }));
    req.session.flash = r.evento.estado === "pendiente" ? "Cambios guardados: el evento vuelve a revisión" : "Cambios guardados";
    res.redirect(esAdmin(req.usuario) && e.organizadorId !== req.usuario.id ? "/panel/moderacion" : "/panel");
  },

  async eliminar(req, res) {
    const e = await cargar(req, res);
    if (!e) return;
    const r = await eventos.eliminar(e);
    req.session.flash = r.error || "Evento borrado";
    res.redirect(req.get("Referer")?.includes("/panel/moderacion") ? "/panel/moderacion" : "/panel");
  },

  async estado(req, res) {
    const e = await cargar(req, res);
    if (!e) return;
    const ok = await eventos.cambiarEstado(e, req.body.accion, req.usuario, req.body.motivo);
    const textos = { pausar: "Evento pausado: no se venden entradas", reanudar: "Evento a la venta otra vez", aprobar: "Evento aprobado y publicado", rechazar: "Evento rechazado", destacar: e.destacado ? "Ahora aparece en la portada" : "Ya no aparece en la portada" };
    req.session.flash = ok?.error || (ok ? textos[req.body.accion] : "No se pudo hacer ese cambio");
    res.redirect(req.get("Referer")?.includes("/panel/moderacion") ? "/panel/moderacion" : "/panel");
  },

  async ventas(req, res) {
    const e = await cargar(req, res);
    if (!e) return;
    const datos = await eventos.ventas(e);
    res.render("panel/ventas", { titulo: `Ventas · ${e.titulo}`, estilo: "panel", seccion: "eventos", evento: e, ...datos });
  },

  // ── Solo admin ──
  async moderacion(req, res) {
    const estados = ["pendiente", "publicado", "pausado", "rechazado"];
    const estado = estados.includes(req.query.estado) ? req.query.estado : "";
    const lista = await eventos.delPanel({ estado: estado || undefined });
    const pendientes = await db.Evento.count({ where: { estado: "pendiente" } });
    res.render("panel/eventos", { titulo: "Moderación", estilo: "panel", seccion: "moderacion", lista, moderacion: true, estado, estados, pendientes, totales: null, cobros: null, puedeCobrar: mp.puedeCobrar });
  },

  async usuarios(req, res) {
    const lista = await db.Usuario.findAll({ order: [["creado_en", "DESC"]], limit: 500 });
    res.render("panel/usuarios", { titulo: "Usuarios", estilo: "panel", seccion: "usuarios", lista });
  },
};
