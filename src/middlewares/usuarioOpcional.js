// Carga la cuenta si inició sesión, pero deja pasar igual a quien no tiene cuenta (compras sin registrarse).
const db = require("../model/database/models");
const { datosSesion } = require("../helpers/sesion");

module.exports = async (req, res, next) => {
  const u = req.session.usuarioLogueado;
  if (!u) return next();
  const actual = await db.Usuario.findByPk(u.id);
  if (!actual || !actual.activo) {
    delete req.session.usuarioLogueado;
    res.locals.usuarioLocal = null;
    return next();
  }
  req.session.usuarioLogueado = datosSesion(actual);
  req.usuario = actual;
  res.locals.usuarioLocal = req.session.usuarioLogueado;
  next();
};
