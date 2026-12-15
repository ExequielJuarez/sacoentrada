// Ingresar, registrarse, salir y Mi cuenta
const cuenta = require("../services/cuentaService");
const { iniciarSesion, destinoSeguro } = require("../helpers/sesion");

const vistaCuenta = (req, extra = {}) => ({ titulo: "Mi cuenta", estilo: "cuenta", seccion: "cuenta", usuario: req.usuario, errores: {}, erroresOrg: {}, ...extra });

module.exports = {
  ingresar(req, res) {
    res.render("ingresar", { titulo: "Ingresar", estilo: "cuenta", errorGeneral: null, datos: {}, volver: destinoSeguro(req.query.volver) });
  },

  async entrar(req, res) {
    const { usuario, error } = await cuenta.autenticar(req.body.email, req.body.password);
    if (error) {
      return res.status(401).render("ingresar", { titulo: "Ingresar", estilo: "cuenta", errorGeneral: error, datos: { email: req.body.email, recordar: req.body.recordar }, volver: destinoSeguro(req.body.volver) });
    }
    const volver = req.body.volver && req.body.volver !== "/" ? req.body.volver : usuario.rol === "cliente" ? "/" : "/panel";
    iniciarSesion(req, res, usuario, { recordar: req.body.recordar === "1", volver });
  },

  registrarse(req, res) {
    res.render("registrarse", { titulo: "Crear cuenta", estilo: "cuenta", errores: {}, datos: { organizador: req.query.tipo === "organizador" ? "1" : "" }, volver: destinoSeguro(req.query.volver) });
  },

  async registrar(req, res) {
    const r = await cuenta.registrar(req.body);
    if (r.errores) return res.status(422).render("registrarse", { titulo: "Crear cuenta", estilo: "cuenta", errores: r.errores, datos: { ...r.datos, organizador: r.datos.organizador ? "1" : "" }, volver: destinoSeguro(req.body.volver) });
    const volver = req.body.volver && req.body.volver !== "/" ? req.body.volver : r.usuario.rol === "organizador" ? "/panel/eventos/nuevo" : "/cartelera";
    iniciarSesion(req, res, r.usuario, { volver, saludo: `¡Bienvenido/a, ${r.usuario.nombre}! Tu cuenta está lista.` });
  },

  salir(req, res) {
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.redirect("/");
    });
  },

  miCuenta(req, res) {
    res.render("mi-cuenta", vistaCuenta(req));
  },

  async cambiarClave(req, res) {
    const r = await cuenta.cambiarClave(req.usuario.id, req.body);
    if (r.errores) return res.status(422).render("mi-cuenta", vistaCuenta(req, { errores: r.errores }));
    req.session.flash = "Contraseña actualizada";
    res.redirect("/mi-cuenta");
  },

  async hacerseOrganizador(req, res) {
    const r = await cuenta.hacerseOrganizador(req.usuario, req.body.productora);
    if (r.errores) return res.status(422).render("mi-cuenta", vistaCuenta(req, { erroresOrg: r.errores }));
    req.session.usuarioLogueado.rol = req.usuario.rol;
    req.session.flash = "¡Listo! Ya podés publicar tus eventos";
    res.redirect("/panel/eventos/nuevo");
  },
};
