const compras = require("../services/compraService");
const eventos = require("../services/eventoService");
const mp = require("../helpers/mercadopago");
const noEncontrado = require("../helpers/noEncontrado");
const entradaPdf = require("../helpers/entradaPdf");
const qr = require("../helpers/qr");
const correo = require("../helpers/correo");

// Datos para reconocer a quien compró sin cuenta: compras de este navegador o la clave del link (?k=)
function invitado(req) {
  return { codigos: req.session.comprasInvitado || [], clave: typeof req.query.k === "string" ? req.query.k : null };
}

// Recuerda en este navegador una compra sin cuenta
function recordar(req, codigo) {
  const lista = req.session.comprasInvitado || [];
  if (!lista.includes(codigo)) req.session.comprasInvitado = [...lista, codigo].slice(-30);
}

// Compra de quien la hizo (solo esa persona puede pagarla)
async function propia(req) {
  const c = await compras.porCodigo(req.params.codigo, req.usuario, invitado(req));
  if (!c || !compras.esComprador(c, req.usuario, invitado(req))) return null;
  if (!c.usuarioId) recordar(req, c.codigo);
  return c;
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
    const r = await compras.comprar(req.usuario || null, evento.id, req.body);
    if (r.errores || r.error) {
      // Se vuelve a mostrar el evento con lo que había elegido y el error
      const actualizado = await eventos.detalle(req.params.slug, req.usuario);
      return res.status(422).render("evento", { titulo: evento.titulo, estilo: "sitio", evento: actualizado, errores: r.errores || {}, error: r.error || "Revisá los datos marcados.", datos: req.body });
    }
    if (!req.usuario) recordar(req, r.compra.codigo);
    if (r.compra.estado === "confirmada") {
      req.session.flash = "¡Listo! Ya tenés tus entradas";
      return res.redirect(`/entradas/${r.compra.codigo}`);
    }
    const compra = await compras.porCodigo(r.compra.codigo, req.usuario, invitado(req));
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

  // Descargar la entrada en PDF (solo si está pagada; mismos permisos que para verla)
  async descargar(req, res) {
    const compra = await compras.porCodigo(req.params.codigo, req.usuario, invitado(req));
    if (!compra) return noEncontrado(req, res);
    if (compra.estado !== "confirmada") return res.redirect(`/entradas/${compra.codigo}`);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="entrada-${compra.codigo}.pdf"`,
      "Cache-Control": "private, no-store",
    });
    entradaPdf.generar(compra, res);
  },

  async misEntradas(req, res) {
    if (!req.usuario) {
      // Sin cuenta: se muestran las compras hechas en este navegador
      const codigos = req.session.comprasInvitado || [];
      if (!codigos.length) {
        req.session.flash = "Ingresá a tu cuenta para ver tus entradas.";
        return res.redirect("/ingresar?volver=/mis-entradas");
      }
      const { proximas, pasadas } = await compras.deInvitado(codigos);
      return res.render("mis-entradas", { titulo: "Mis entradas", estilo: "cuenta", seccion: "entradas", proximas, pasadas, sinCuenta: true });
    }
    const { proximas, pasadas } = await compras.delUsuario(req.usuario.id);
    res.render("mis-entradas", { titulo: "Mis entradas", estilo: "cuenta", seccion: "entradas", proximas, pasadas, sinCuenta: false });
  },

  async entrada(req, res) {
    const compra = await compras.porCodigo(req.params.codigo, req.usuario, invitado(req));
    if (!compra) return noEncontrado(req, res);
    const deInvitado = !compra.usuarioId && compras.esComprador(compra, req.usuario, invitado(req));
    if (deInvitado) recordar(req, compra.codigo);
    res.render("entrada", {
      titulo: compra.estado === "confirmada" ? `Entrada ${compra.codigo}` : "Tu compra",
      estilo: "cuenta",
      seccion: "entradas",
      compra,
      porPagar: compras.pendienteVigente(compra) && compras.esComprador(compra, req.usuario, invitado(req)),
      // Link para volver a ver la entrada sin cuenta (desde otro celular o más adelante)
      // Si entró con el link (?k=), la descarga lleva la misma clave
      linkDescarga: `/entradas/${compra.codigo}/descargar${typeof req.query.k === "string" ? "?k=" + encodeURIComponent(req.query.k) : ""}`,
      linkPrivado: deInvitado ? `${req.protocol}://${req.get("host")}/entradas/${compra.codigo}?k=${compra.clave}` : null,
      // El QR se muestra solo con la entrada pagada (es lo que se escanea en la puerta)
      qrSvg: compra.estado === "confirmada" ? await qr.svg(compra.codigo) : null,
      // A qué email se mandó la entrada (solo se le muestra al comprador, y si el correo está configurado)
      emailEntrada:
        compra.estado === "confirmada" && correo.activo() && compras.esComprador(compra, req.usuario, invitado(req))
          ? compra.email || (req.usuario && compra.usuarioId === req.usuario.id ? req.usuario.email : null)
          : null,
    });
  },
};
