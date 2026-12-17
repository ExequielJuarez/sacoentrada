// Páginas públicas: portada, cartelera, detalle del evento y "Publicá tu evento"
const eventos = require("../services/eventoService");
const categorias = require("../helpers/categorias");
const noEncontrado = require("../helpers/noEncontrado");
const { esOrganizador } = require("../helpers/roles");

module.exports = {
  async inicio(req, res) {
    const [destacados, proximos, conteo] = await Promise.all([
      eventos.cartelera({ destacados: true, limite: 6 }),
      eventos.cartelera({ limite: 8 }),
      eventos.conteoPorCategoria(),
    ]);
    // Carrusel de la portada: primero los destacados, y se completa con los próximos (hasta 6)
    const vistos = new Set();
    const vitrina = [...destacados, ...proximos].filter((e) => !vistos.has(e.id) && vistos.add(e.id)).slice(0, 6);
    res.render("inicio", { titulo: "Entradas para teatro, musicales y shows", estilo: "sitio", scripts: ["vitrina"], subnavAbajo: true, vitrina, proximos, conteo });
  },

  async cartelera(req, res) {
    const filtros = {
      categoria: categorias.valida(req.query.categoria) ? req.query.categoria : "",
      q: String(req.query.q || "").trim().slice(0, 60),
      ciudad: String(req.query.ciudad || "").trim().slice(0, 60),
    };
    const [lista, ciudades] = await Promise.all([eventos.cartelera(filtros), eventos.ciudades()]);
    const titulo = filtros.categoria ? categorias.nombre(filtros.categoria) : "Cartelera";
    res.render("cartelera", { titulo, estilo: "sitio", lista, ciudades, filtros, seccion: "cartelera" });
  },

  async evento(req, res) {
    const evento = await eventos.detalle(req.params.slug, req.session.usuarioLogueado);
    if (!evento) return noEncontrado(req, res);
    res.render("evento", { titulo: evento.titulo, estilo: "sitio", evento, errores: {}, error: null, datos: { nombre: req.session.usuarioLogueado ? `${req.session.usuarioLogueado.nombre} ${req.session.usuarioLogueado.apellido}`.trim() : "" } });
  },

  publicar(req, res) {
    if (esOrganizador(req.session.usuarioLogueado)) return res.redirect("/panel/eventos/nuevo");
    res.render("publicar", { titulo: "Publicá tu evento", estilo: "sitio", seccion: "publicar" });
  },
};
