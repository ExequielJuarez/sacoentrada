const compras = require("../services/compraService");
const eventos = require("../services/eventoService");
const mp = require("../helpers/mercadopago");
const noEncontrado = require("../helpers/noEncontrado");

// Compra del usuario logueado (solo quien la hizo puede pagarla)
async function propia(req) {
  const c = await compras.porCodigo(req.params.codigo, req.usuario);
  return c && c.usuarioId === req.usuario.id ? c : null;
}

// Lleva a pagar. Si Mercado Pago falla, la compra queda pendiente con el botón "Pagar"
async function irAPagar(req, res, compra) {
  try {
    return res.redirect(await compras.linkDePago(compra));
  } catch (e) {
    console.error("❌ Mercado Pago (preferencia):", e.message, e.datos || "");
    req.session.flash = "No pudimos abrir Mercado Pago. Probá de nuevo en un momento.";
    return res.redirect(`/entradas/${compra.codigo}`);
  }
}

const mensajes = {
  confirmada: "¡Pago aprobado! Ya tenés tus entradas",
  rechazado: "El pago fue rechazado. Podés probar con otra tarjeta o medio de pago.",
  revision: "Mercado Pago está revisando tu pago. Te guardamos el lugar y la entrada aparece apenas se apruebe.",
  pendiente: "Todavía no terminaste de pagar. Tu lugar queda guardado unos minutos.",
};

module.exports = {
  async comprar(req, res) {
    const evento = await eventos.detalle(req.params.slug, req.usuario);
    if (!evento) return noEncontrado(req, res);
    const r = await compras.comprar(req.usuario, evento.id, req.body);
    if (r.errores || r.error) {
      // Se vuelve a mostrar el evento con lo que había elegido y el error
      const actualizado = await eventos.detalle(req.params.slug, req.usuario);
      return res.status(422).render("evento", { titulo: evento.titulo, estilo: "sitio", evento: actualizado, errores: r.errores || {}, error: r.error || "Revisá los datos marcados.", datos: req.body });
    }
    if (r.compra.estado === "confirmada") {
      req.session.flash = "¡Listo! Ya tenés tus entradas";
      return res.redirect(`/entradas/${r.compra.codigo}`);
    }
    const compra = await compras.porCodigo(r.compra.codigo, req.usuario);
    return irAPagar(req, res, compra);
  },

  // Botón "Pagar" de una compra que quedó pendiente
  async pagar(req, res) {
    const compra = await propia(req);
    if (!compra) return noEncontrado(req, res);
    if (!compras.pendienteVigente(compra)) {
      req.session.flash = compra.estado === "confirmada" ? "Esta compra ya está pagada" : "Se venció el tiempo para pagar: volvé a elegir tus entradas";
      return res.redirect(`/entradas/${compra.codigo}`);
    }
    return irAPagar(req, res, compra);
  },

  // Mercado Pago vuelve acá cuando la persona termina (o abandona) el pago
  async vuelta(req, res) {
    let compra = await propia(req);
    if (!compra) return noEncontrado(req, res);
    const pagoId = req.query.payment_id || req.query.collection_id;
    const estadoMP = String(req.query.status || req.query.collection_status || "");
    if (mp.activo() && pagoId && pagoId !== "null") {
      try {
        await compras.sincronizarPago(compra.codigo, String(pagoId));
        compra = await propia(req);
      } catch (e) {
        console.error("❌ Mercado Pago (vuelta):", e.message);
      }
    }
    if (compra.estado === "confirmada") req.session.flash = mensajes.confirmada;
    else if (estadoMP === "rejected") req.session.flash = mensajes.rechazado;
    else if (estadoMP === "in_process" || estadoMP === "pending") req.session.flash = mensajes.revision;
    else req.session.flash = mensajes.pendiente;
    res.redirect(`/entradas/${compra.codigo}`);
  },

  // ── Modo simulado (sin credenciales de Mercado Pago en el .env) ──
  async simulado(req, res) {
    const compra = await propia(req);
    if (!compra) return noEncontrado(req, res);
    if (mp.activo() || !compras.pendienteVigente(compra)) return res.redirect(`/entradas/${compra.codigo}`);
    res.render("pago-simulado", { titulo: "Pago de prueba", estilo: "cuenta", compra });
  },

  async simularPago(req, res) {
    const compra = await propia(req);
    if (!compra) return noEncontrado(req, res);
    if (!mp.activo() && compras.pendienteVigente(compra)) {
      const aprobar = req.body.accion === "aprobar";
      await compras.simularPago(compra, aprobar);
      req.session.flash = aprobar ? mensajes.confirmada : mensajes.rechazado;
    }
    res.redirect(`/entradas/${compra.codigo}`);
  },

  async misEntradas(req, res) {
    const { proximas, pasadas } = await compras.delUsuario(req.usuario.id);
    res.render("mis-entradas", { titulo: "Mis entradas", estilo: "cuenta", seccion: "entradas", proximas, pasadas });
  },

  async entrada(req, res) {
    const compra = await compras.porCodigo(req.params.codigo, req.usuario);
    if (!compra) return noEncontrado(req, res);
    res.render("entrada", {
      titulo: compra.estado === "confirmada" ? `Entrada ${compra.codigo}` : "Tu compra",
      estilo: "cuenta",
      seccion: "entradas",
      compra,
      porPagar: compras.pendienteVigente(compra) && compra.usuarioId === req.usuario.id,
    });
  },
};
