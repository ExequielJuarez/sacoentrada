// Control de acceso en la puerta (panel del organizador): escanear o escribir el código
const acceso = require("../services/accesoService");

// Las respuestas son JSON y solo se aceptan pedidos con Content-Type JSON:
// un formulario de otro sitio no puede mandarlos (sirve de protección CSRF)
const esJson = (req) => req.is("application/json");

module.exports = {
  async pantalla(req, res) {
    res.render("panel/control", {
      titulo: "Control de acceso",
      estilo: "panel",
      seccion: "control",
      scripts: ["control"],
      ingresadas: await acceso.ingresadasHoy(req.usuario),
    });
  },

  async controlar(req, res) {
    if (!esJson(req)) return res.status(415).json({ estado: "error", mensaje: "Pedido inválido" });
    const r = await acceso.controlar(req.body?.codigo, req.usuario, { confirmar: req.body?.confirmar === true });
    res.json({ ...r, ingresadas: await acceso.ingresadasHoy(req.usuario) });
  },

  async deshacer(req, res) {
    if (!esJson(req)) return res.status(415).json({ estado: "error", mensaje: "Pedido inválido" });
    const ok = await acceso.deshacer(req.body?.codigo, req.usuario);
    res.status(ok ? 200 : 404).json({ ok, ingresadas: await acceso.ingresadasHoy(req.usuario) });
  },
};
