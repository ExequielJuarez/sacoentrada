// Achica y convierte a WEBP las fotos que se suben desde el panel.
// Así se puede subir una foto pesada (del celular, de 10 MB) y en la cartelera queda liviana:
// máximo 1600 px de lado, girada según la cámara (EXIF) y en WEBP de buena calidad.
const fs = require("fs/promises");
const path = require("path");
const sharp = require("sharp");

// Tipos de imagen que se aceptan al subir (se convierten todos a WEBP)
const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif", "image/bmp", "image/tiff"];
const MAX_MB = 25;
const LADO = 1600;

// Recibe un archivo de multer (en disco) y lo reemplaza por su versión WEBP.
// Devuelve el archivo actualizado, o null si no era una imagen que se pueda leer.
async function optimizar(file) {
  const destino = file.path.replace(/\.[^.\\/]+$/, "") + ".webp";
  try {
    const datos = await sharp(file.path, { failOn: "none", animated: false })
      .rotate()
      .resize({ width: LADO, height: LADO, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    await fs.writeFile(destino, datos);
    if (destino !== file.path) await fs.unlink(file.path).catch(() => {});
    file.path = destino;
    file.filename = path.basename(destino);
    file.mimetype = "image/webp";
    file.size = datos.length;
    return file;
  } catch {
    await fs.unlink(file.path).catch(() => {});
    return null;
  }
}

// Optimiza todos; los que no se pudieron leer se descartan. Devuelve { archivos, fallaron }
async function optimizarTodos(files = []) {
  const resultado = await Promise.all(files.map(optimizar));
  return { archivos: resultado.filter(Boolean), fallaron: resultado.some((f) => !f) };
}

module.exports = { TIPOS_IMAGEN, MAX_MB, optimizar, optimizarTodos };
