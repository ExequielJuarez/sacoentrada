// Código QR de la entrada: lleva solo el código (ej. "SE-ABCD2345").
// El que escanea en la puerta lo valida contra el servidor, así que el QR no guarda datos privados.
const QRCode = require("qrcode");

const OPCIONES = { errorCorrectionLevel: "M", margin: 1 };

// SVG para la página de la entrada
const svg = (codigo) => QRCode.toString(codigo, { ...OPCIONES, type: "svg", color: { dark: "#0d0d0dff", light: "#ffffffff" } });

// PNG para el email (Gmail y Outlook no muestran SVG)
const png = (codigo) => QRCode.toBuffer(codigo, { ...OPCIONES, type: "png", width: 360 });

// Dibujo vectorial en el PDF (nítido al imprimir)
function enPdf(doc, codigo, x, y, lado) {
  const { modules } = QRCode.create(codigo, OPCIONES);
  const n = modules.size;
  const borde = 1; // margen blanco en módulos
  const m = lado / (n + borde * 2);
  doc.rect(x, y, lado, lado).fill("#ffffff");
  for (let f = 0; f < n; f++)
    for (let c = 0; c < n; c++)
      if (modules.get(f, c)) doc.rect(x + (c + borde) * m, y + (f + borde) * m, m + 0.02, m + 0.02);
  doc.fill("#0d0d0d");
}

module.exports = { svg, png, enPdf };
