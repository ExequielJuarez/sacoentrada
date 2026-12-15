// Respuesta de "página no encontrada"
module.exports = function noEncontrado(req, res) {
  if (req.accepts(["html", "json"]) === "json") return res.status(404).json({ ok: false, mensaje: "No encontrado" });
  res.status(404).render("error", { titulo: "Página no encontrada", mensaje: "La página que buscás no existe o cambió de lugar.", codigo: 404 });
};
