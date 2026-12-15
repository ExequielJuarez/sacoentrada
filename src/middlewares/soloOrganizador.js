// Panel de eventos: solo organizadores (y el admin). El rol se vuelve a leer de la base en cada pedido.
const { esOrganizador } = require("../helpers/roles");
const soloLogueados = require("./soloLogueados");

module.exports = (req, res, next) =>
  soloLogueados(req, res, () => {
    if (esOrganizador(req.usuario)) return next();
    req.session.flash = "Para publicar eventos activá tu cuenta de organizador.";
    return res.redirect("/mi-cuenta");
  });
