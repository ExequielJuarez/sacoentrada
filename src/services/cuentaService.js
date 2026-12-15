// Registro, login y cambios de la cuenta
const bcrypt = require("bcryptjs");
const db = require("../model/database/models");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const limpiar = (v, largo) => String(v ?? "").trim().slice(0, largo);

async function registrar(body) {
  const datos = {
    nombre: limpiar(body.nombre, 40),
    apellido: limpiar(body.apellido, 40),
    email: limpiar(body.email, 120).toLowerCase(),
    telefono: String(body.telefono || "").replace(/\D/g, "").slice(0, 20),
    organizador: body.organizador === "1",
    productora: limpiar(body.productora, 80),
  };
  const errores = {};
  if (datos.nombre.length < 2) errores.nombre = { msg: "Escribí tu nombre" };
  if (datos.apellido.length < 2) errores.apellido = { msg: "Escribí tu apellido" };
  if (!EMAIL.test(datos.email)) errores.email = { msg: "Revisá el email" };
  else if (await db.Usuario.findOne({ where: { email: datos.email } })) errores.email = { msg: "Ya hay una cuenta con ese email. Ingresá con tu contraseña." };
  if (String(body.password || "").length < 8) errores.password = { msg: "Usá al menos 8 caracteres" };
  if (datos.organizador && datos.productora.length < 2) errores.productora = { msg: "Escribí el nombre de tu sala, compañía o productora" };
  if (Object.keys(errores).length) return { errores, datos };

  const usuario = await db.Usuario.create({
    nombre: datos.nombre,
    apellido: datos.apellido,
    email: datos.email,
    telefono: datos.telefono || null,
    productora: datos.organizador ? datos.productora : null,
    rol: datos.organizador ? "organizador" : "cliente",
    password: bcrypt.hashSync(String(body.password), 10),
  });
  return { usuario };
}

async function autenticar(email, password) {
  const u = await db.Usuario.scope("conPassword").findOne({ where: { email: limpiar(email, 120).toLowerCase() } });
  if (!u || !bcrypt.compareSync(String(password || ""), u.password)) return { error: "El email o la contraseña no son correctos." };
  if (!u.activo) return { error: "Tu cuenta está dada de baja." };
  return { usuario: u };
}

async function cambiarClave(id, body) {
  const u = await db.Usuario.scope("conPassword").findByPk(id);
  const errores = {};
  if (!u || !bcrypt.compareSync(String(body.actual || ""), u.password || "")) errores.actual = { msg: "La contraseña actual no es correcta" };
  if (String(body.nueva || "").length < 8) errores.nueva = { msg: "Usá al menos 8 caracteres" };
  else if (body.nueva !== body.repetir) errores.repetir = { msg: "Las contraseñas no coinciden" };
  if (Object.keys(errores).length) return { errores };
  await u.update({ password: bcrypt.hashSync(body.nueva, 10) });
  return { ok: true };
}

// Un cliente pasa a ser organizador (para publicar sus eventos)
async function hacerseOrganizador(usuario, productora) {
  const p = limpiar(productora, 80);
  if (p.length < 2) return { errores: { productora: { msg: "Escribí el nombre de tu sala, compañía o productora" } } };
  await usuario.update({ rol: usuario.rol === "admin" ? "admin" : "organizador", productora: p });
  return { ok: true };
}

module.exports = { registrar, autenticar, cambiarClave, hacerseOrganizador };
