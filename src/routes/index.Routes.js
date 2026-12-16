const express = require("express");
const router = express.Router();

const sitio = require("../controllers/sitioController");
const acceso = require("../controllers/accesoController");
const compra = require("../controllers/compraController");
const mercadopago = require("../controllers/mercadopagoController");
const soloInvitados = require("../middlewares/soloInvitados");
const soloLogueados = require("../middlewares/soloLogueados");
const usuarioOpcional = require("../middlewares/usuarioOpcional");
const limitarIntentos = require("../middlewares/limitarIntentos");

const frenoLogin = limitarIntentos({ nombre: "login", max: 15, ventanaMs: 15 * 60 * 1000 });
const frenoRegistro = limitarIntentos({ nombre: "registro", max: 20, ventanaMs: 60 * 60 * 1000 });

// ── Público ────────────────────────────────────────────────
router.get("/", sitio.inicio);
router.get("/cartelera", sitio.cartelera);
router.get("/eventos/:slug", sitio.evento);
router.get("/publicar", sitio.publicar);

// ── Compra (con cuenta o sin cuenta) ───────────────────────
const frenoCompra = limitarIntentos({ nombre: "compra", max: 30, ventanaMs: 15 * 60 * 1000 });
router.post("/eventos/:slug/comprar", frenoCompra, usuarioOpcional, compra.comprar);
router.get("/mis-entradas", usuarioOpcional, compra.misEntradas);
router.get("/entradas/:codigo", usuarioOpcional, compra.entrada);
router.get("/entradas/:codigo/descargar", usuarioOpcional, compra.descargar);
router.post("/entradas/:codigo/pagar", usuarioOpcional, compra.pagar);
router.get("/entradas/:codigo/vuelta", usuarioOpcional, compra.vuelta);
router.get("/pagos/simulado/:codigo", usuarioOpcional, compra.simulado);
router.post("/pagos/simulado/:codigo", usuarioOpcional, compra.simularPago);

// ── Avisos de Mercado Pago (los manda Mercado Pago, sin sesión) ──
router.post("/pagos/mercadopago/aviso", mercadopago.aviso);

// ── Cuenta ─────────────────────────────────────────────────
router.get("/ingresar", soloInvitados, acceso.ingresar);
router.post("/ingresar", frenoLogin, acceso.entrar);
router.get("/registrarse", soloInvitados, acceso.registrarse);
router.post("/registrarse", frenoRegistro, acceso.registrar);
router.post("/salir", acceso.salir);
router.get("/mi-cuenta", soloLogueados, acceso.miCuenta);
router.post("/mi-cuenta/clave", soloLogueados, acceso.cambiarClave);
router.post("/mi-cuenta/organizador", soloLogueados, acceso.hacerseOrganizador);

module.exports = router;
