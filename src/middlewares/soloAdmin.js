// Solo deja pasar a administradores.
const { esAdmin } = require("../helpers/roles");
const soloLogueados = require("./soloLogueados");

module.exports = (req, res, next) =>
  soloLogueados(req, res, () => {
    if (esAdmin(req.usuario)) return next();
    return require("../helpers/noEncontrado")(req, res);
  });
