// Mercado Pago en modo marketplace: cada organizador conecta SU cuenta y cobra directo.
// El sitio se queda con el cargo por servicio (marketplace_fee) en el mismo pago.
//
// Si faltan MP_CLIENT_ID, MP_CLIENT_SECRET o SITIO_URL en el .env, el sitio funciona en
// "modo simulado": el pago se aprueba o rechaza a mano en una pantalla de prueba.
const crypto = require("crypto");

const API = "https://api.mercadopago.com";
const AUTORIZAR = "https://auth.mercadopago.com.ar/authorization";

const config = () => ({
  clientId: String(process.env.MP_CLIENT_ID || "").trim(),
  clientSecret: String(process.env.MP_CLIENT_SECRET || "").trim(),
  sitioUrl: String(process.env.SITIO_URL || "").trim().replace(/\/+$/, ""),
  prueba: ["1", "true", "si", "sí"].includes(String(process.env.MP_PRUEBA || "").toLowerCase()),
  webhookSecret: String(process.env.MP_WEBHOOK_SECRET || "").trim(),
});

// ¿Hay credenciales reales? Si no, modo simulado.
const activo = () => {
  const c = config();
  return Boolean(c.clientId && c.clientSecret && c.sitioUrl);
};

const urlVuelta = () => `${config().sitioUrl}/panel/mercadopago/vuelta`;

// ¿El organizador puede cobrar? (en modo simulado alcanza con haber tocado "Conectar")
// Con credenciales: la cuenta conectada tiene que ser del mismo modo que el sitio
// (de prueba si MP_PRUEBA=1, real si no). Si no coincide, tiene que conectar de nuevo.
function puedeCobrar(u) {
  if (!u || !u.mpUserId) return false;
  if (!activo()) return true;
  // Las conexiones hechas antes de guardar este dato se toman como cuentas reales
  return u.mpUserId !== "SIMULADO" && Boolean(u.mpPrueba ?? false) === config().prueba;
}

// Qué pasa con la conexión del organizador, para mostrarlo en el panel
function estadoConexion(u) {
  if (!u || !u.mpUserId) return "sin";
  if (puedeCobrar(u)) return "ok";
  return "otro-modo"; // conectó en modo prueba y el sitio ya cobra de verdad (o al revés)
}

async function pedir(ruta, { token, metodo = "GET", cuerpo, idempotencia } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencia) headers["X-Idempotency-Key"] = idempotencia;
  const r = await fetch(API + ruta, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(15000) });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`Mercado Pago respondió ${r.status}: ${datos.message || datos.error || "error"}`);
    e.status = r.status;
    e.datos = datos;
    throw e;
  }
  return datos;
}

// 1) Link para que el organizador autorice al sitio a cobrar en su nombre
function urlAutorizacion(state) {
  const p = new URLSearchParams({ client_id: config().clientId, response_type: "code", platform_id: "mp", state, redirect_uri: urlVuelta() });
  return `${AUTORIZAR}?${p}`;
}

// 2) Mercado Pago vuelve con un código: se cambia por las claves del organizador
async function canjearCodigo(code) {
  const c = config();
  const cuerpo = { client_id: c.clientId, client_secret: c.clientSecret, grant_type: "authorization_code", code, redirect_uri: urlVuelta() };
  if (c.prueba) cuerpo.test_token = "true";
  return pedir("/oauth/token", { metodo: "POST", cuerpo });
}

// Las claves duran unos 6 meses: se renuevan solas antes de vencer
async function renovar(refreshToken) {
  const c = config();
  const cuerpo = { client_id: c.clientId, client_secret: c.clientSecret, grant_type: "refresh_token", refresh_token: refreshToken };
  if (c.prueba) cuerpo.test_token = "true";
  return pedir("/oauth/token", { metodo: "POST", cuerpo });
}

// Datos para guardar en el usuario a partir de la respuesta de /oauth/token
// Las claves de cuentas de prueba empiezan con "TEST-"; con test_token también son de prueba
const datosToken = (t) => ({
  mpPrueba: config().prueba || String(t.access_token || "").startsWith("TEST-"),
  mpUserId: String(t.user_id),
  mpAccessToken: t.access_token,
  mpRefreshToken: t.refresh_token,
  mpTokenVence: new Date(Date.now() + (Number(t.expires_in) || 15552000) * 1000),
});

// Devuelve una clave vigente del organizador (la renueva si vence en menos de 7 días)
async function tokenDe(organizador) {
  if (!organizador.mpAccessToken) throw new Error("El organizador no tiene Mercado Pago conectado");
  const vence = organizador.mpTokenVence ? new Date(organizador.mpTokenVence).getTime() : 0;
  if (organizador.mpRefreshToken && vence - Date.now() < 7 * 24 * 3600 * 1000) {
    const nuevo = await renovar(organizador.mpRefreshToken);
    await organizador.update(datosToken(nuevo));
  }
  return organizador.mpAccessToken;
}

// ¿La cuenta conectada es de prueba? Mercado Pago marca esas cuentas con la etiqueta "test_user"
async function esCuentaDePrueba(token) {
  if (String(token || "").startsWith("TEST-")) return true;
  try {
    const yo = await pedir("/users/me", { token });
    return (yo.tags || []).includes("test_user") || /^TEST/i.test(String(yo.nickname || ""));
  } catch {
    return false;
  }
}

const crearPreferencia = (token, cuerpo, idempotencia) => pedir("/checkout/preferences", { token, metodo: "POST", cuerpo, idempotencia });
const obtenerPago = (token, id) => pedir(`/v1/payments/${encodeURIComponent(id)}`, { token });

// Verifica la firma del aviso (si configuraste MP_WEBHOOK_SECRET en el .env).
// De todos modos el pago siempre se vuelve a consultar a Mercado Pago antes de confirmar.
function firmaValida(req, dataId) {
  const secreto = config().webhookSecret;
  const firma = req.get("x-signature");
  if (!secreto || !firma) return true;
  const partes = Object.fromEntries(firma.split(",").map((p) => p.trim().split("=")));
  if (!partes.ts || !partes.v1) return false;
  let plantilla = `id:${String(dataId).toLowerCase()};`;
  if (req.get("x-request-id")) plantilla += `request-id:${req.get("x-request-id")};`;
  plantilla += `ts:${partes.ts};`;
  const esperado = crypto.createHmac("sha256", secreto).update(plantilla).digest("hex");
  return esperado.length === partes.v1.length && crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(partes.v1));
}

module.exports = { config, activo, puedeCobrar, estadoConexion, esCuentaDePrueba, urlAutorizacion, canjearCodigo, datosToken, tokenDe, crearPreferencia, obtenerPago, firmaValida };
