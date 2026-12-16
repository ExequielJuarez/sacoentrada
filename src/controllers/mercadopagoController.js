// Conexión de la cuenta de Mercado Pago del organizador y avisos de pago de Mercado Pago.
const crypto = require("crypto");
const mp = require("../helpers/mercadopago");
const compras = require("../services/compraService");

module.exports = {
  // Botón "Conectar Mercado Pago" del panel
  conectar(req, res) {
    if (!mp.activo()) {
      // Modo simulado: queda "conectada" para poder probar todo el circuito
      return req.usuario.update({ mpUserId: "SIMULADO", mpConectadoEn: new Date() }).then(() => {
        req.session.flash = "Mercado Pago conectado (modo prueba: no se cobra de verdad)";
        res.redirect("/panel");
      });
    }
    const state = crypto.randomBytes(16).toString("hex");
    req.session.mpState = state;
    req.session.save(() => res.redirect(mp.urlAutorizacion(state)));
  },

  // Mercado Pago vuelve acá después de que el organizador autoriza
  async vuelta(req, res) {
    const esperado = req.session.mpState;
    delete req.session.mpState;
    if (!mp.activo() || !req.query.code || !esperado || req.query.state !== esperado) {
      req.session.flash = "No se pudo conectar Mercado Pago. Probá de nuevo.";
      return res.redirect("/panel");
    }
    try {
      const t = await mp.canjearCodigo(String(req.query.code));
      const dePrueba = await mp.esCuentaDePrueba(t.access_token);
      if (dePrueba && !mp.config().prueba) {
        req.session.flash = "Esa es una cuenta de PRUEBA de Mercado Pago y el sitio ya cobra de verdad. Cerrá sesión en Mercado Pago, entrá con tu cuenta real y conectá de nuevo.";
        return res.redirect("/panel");
      }
      await req.usuario.update({ ...mp.datosToken(t), mpPrueba: dePrueba || mp.config().prueba, mpConectadoEn: new Date() });
      req.session.flash = dePrueba ? "Cuenta de prueba conectada: los pagos son de mentira (Sandbox)" : "¡Listo! Tu cuenta de Mercado Pago quedó conectada: las ventas te llegan ahí";
    } catch (e) {
      console.error("❌ Mercado Pago (conectar):", e.message, e.datos || "");
      req.session.flash = "Mercado Pago no aceptó la conexión. Probá de nuevo.";
    }
    res.redirect("/panel");
  },

  async desconectar(req, res) {
    await req.usuario.update({ mpUserId: null, mpAccessToken: null, mpRefreshToken: null, mpTokenVence: null, mpConectadoEn: null, mpPrueba: null });
    req.session.flash = "Desconectaste Mercado Pago: tus eventos pagos no se pueden vender hasta que la conectes otra vez";
    res.redirect("/panel");
  },

  // Aviso de Mercado Pago (webhook): un pago cambió de estado
  async aviso(req, res) {
    const tipo = req.body?.type || req.query.type || req.query.topic;
    const pagoId = req.body?.data?.id || req.query["data.id"] || (req.query.topic === "payment" ? req.query.id : null);
    if (tipo !== "payment" || !pagoId) return res.sendStatus(200);
    if (!mp.firmaValida(req, pagoId)) return res.sendStatus(401);
    // Se responde enseguida y se procesa aparte (Mercado Pago reintenta si tardamos)
    res.sendStatus(200);
    compras.sincronizarPago(String(req.query.compra || ""), String(pagoId)).catch((e) => console.error("❌ Mercado Pago (aviso):", e.message));
  },
};
