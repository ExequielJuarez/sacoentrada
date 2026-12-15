// Subida del afiche (opcional) de un evento: campo "imagen".
// Acepta cualquier foto de hasta 25 MB: se achica y se pasa a WEBP (helpers/optimizarImagen).
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { MAX_MB, optimizar } = require("../helpers/optimizarImagen");

const CARPETA = path.join(__dirname, "../../public/img/eventos");

const subir = multer({
  storage: multer.diskStorage({
    destination: CARPETA,
    filename: (req, file, cb) => cb(null, `evento-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.tmp`),
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 200 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) return cb(null, true);
    const error = new Error("tipo");
    error.code = "TIPO_INVALIDO";
    cb(error);
  },
}).single("imagen");

const MENSAJES = {
  LIMIT_FILE_SIZE: `La imagen puede pesar hasta ${MAX_MB} MB`,
  TIPO_INVALIDO: "Lo que subiste no es una imagen",
};

module.exports = (req, res, next) => {
  subir(req, res, async (err) => {
    if (err) req.errorImagen = MENSAJES[err.code] || "No se pudo subir la imagen";
    if (req.file) {
      req.file = await optimizar(req.file);
      if (!req.file && !req.errorImagen) req.errorImagen = "No pudimos leer la foto. Probá con otra (JPG o PNG).";
    }
    next();
  });
};
module.exports.CARPETA = CARPETA;
