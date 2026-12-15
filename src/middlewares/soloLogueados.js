// Solo para usuarios que iniciaron sesión.
// Vuelve a leer la cuenta de la base: si la dieron de baja o la borraron, se cierra la sesión.
const db = require("../model/database/models");
const { datosSesion } = require("../helpers/sesion");

module.exports = async (req, res, next) => {
  const u = req.session.usuarioLogueado;
  if (!u) {
    if (req.accepts(["html", "json"]) === "json") return res.status(401).json({ ok: false, mensaje: "Tu sesión venció." });
    req.session.flash = "Ingresá a tu cuenta para continuar.";
    return res.redirect(`/ingresar?volver=${encodeURIComponent(req.originalUrl)}`);
  }
  const actual = await db.Usuario.findByPk(u.id);
  if (!actual || !actual.activo) {
    delete req.session.usuarioLogueado;
    req.session.flash = "Tu cuenta no está activa.";
    return res.redirect("/");
  }
  req.session.usuarioLogueado = datosSesion(actual);
  req.usuario = actual;
  res.locals.usuarioLocal = req.session.usuarioLogueado;
  next();
};
