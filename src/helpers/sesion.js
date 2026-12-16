// Inicio de sesión: crea una sesión nueva (evita fijación de sesión) y redirige.
const RECORDAR_MS = 30 * 24 * 60 * 60 * 1000;

// Solo permitimos volver a rutas internas (evita redirecciones a otros sitios)
function destinoSeguro(url) {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") && !url.includes("\\") && !/[\r\n]/.test(url) ? url : "/";
}

// Lo que se guarda del usuario en la sesión
const datosSesion = (u) => ({ id: u.id, nombre: u.nombre, apellido: u.apellido, email: u.email, rol: u.rol });

function iniciarSesion(req, res, usuario, { recordar = false, volver = "/", saludo } = {}) {
  // Compras hechas sin cuenta en este navegador: pasan a la cuenta que ingresa
  const invitadas = req.session.comprasInvitado || [];
  const asignar = invitadas.length ? require("../services/compraService").asignarAUsuario(invitadas, usuario.id).catch((e) => console.error("❌ Asignar compras:", e.message)) : Promise.resolve();
  asignar.then(() => req.session.regenerate((err) => {
    if (err) {
      req.session.flash = "No pudimos iniciar sesión, probá de nuevo.";
      return res.redirect("/");
    }
    req.session.usuarioLogueado = datosSesion(usuario);
    if (recordar) req.session.cookie.maxAge = RECORDAR_MS;
    req.session.flash = saludo || `¡Hola, ${usuario.nombre}!`;
    req.session.save(() => res.redirect(destinoSeguro(volver)));
  }));
}

module.exports = { destinoSeguro, datosSesion, iniciarSesion };
