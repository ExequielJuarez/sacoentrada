// Roles de los usuarios:
//   cliente     → compra entradas
//   organizador → además publica eventos y ve sus ventas
//   admin       → aprueba / pausa eventos y ve los usuarios
const ROLES = ["cliente", "organizador", "admin"];

const esAdmin = (u) => Boolean(u) && u.rol === "admin";
const esOrganizador = (u) => Boolean(u) && (u.rol === "organizador" || u.rol === "admin");

module.exports = { ROLES, esAdmin, esOrganizador };
