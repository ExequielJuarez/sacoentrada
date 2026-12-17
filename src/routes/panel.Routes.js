const express = require("express");
const router = express.Router();

const soloOrganizador = require("../middlewares/soloOrganizador");
const soloAdmin = require("../middlewares/soloAdmin");
const subirImagen = require("../middlewares/subirImagen");
const panel = require("../controllers/panelController");
const mercadopago = require("../controllers/mercadopagoController");
const puerta = require("../controllers/accesoPuertaController");

// Todo el panel es para organizadores (y el admin)
router.use(soloOrganizador);

router.get("/", panel.misEventos);
router.get("/eventos/nuevo", panel.nuevo);
router.post("/eventos", subirImagen, panel.crear);
router.get("/eventos/:id/editar", panel.editar);
router.put("/eventos/:id", subirImagen, panel.actualizar);
router.delete("/eventos/:id", panel.eliminar);
router.post("/eventos/:id/estado", panel.estado);
router.get("/eventos/:id/ventas", panel.ventas);

// ── Control de acceso en la puerta ─────────────────────────
router.get("/control", puerta.pantalla);
router.post("/control", puerta.controlar);
router.post("/control/deshacer", puerta.deshacer);

// ── Cobros: cuenta de Mercado Pago del organizador ─────────
router.get("/mercadopago/conectar", mercadopago.conectar);
router.get("/mercadopago/vuelta", mercadopago.vuelta);
router.post("/mercadopago/desconectar", mercadopago.desconectar);

// ── Solo administradores ───────────────────────────────────
router.get("/moderacion", soloAdmin, panel.moderacion);
router.get("/usuarios", soloAdmin, panel.usuarios);

module.exports = router;
