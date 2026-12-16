// PDF de la entrada para descargar (tamaño A6, cómodo en el celular y para imprimir).
// Usa las fuentes que trae el PDF (Helvetica / Courier): no depende de fuentes del servidor.
const PDFDocument = require("pdfkit");
const fechas = require("./fechas");
const sitio = require("./sitio")();

const pesos = (n) => (Number(n) === 0 ? "Gratis" : "$" + Math.round(Number(n)).toLocaleString("es-AR"));
const MARCA = "#c8073f";
const NEGRO = "#0d0d0d";
const GRIS = "#6b6b6b";
const FONDO = "#f1f2f4";

// Barras decorativas a partir del código (las mismas que se ven en la página)
const anchosBarras = (codigo) =>
  [...codigo.replace("SE-", "")].flatMap((ch) => {
    const n = ch.charCodeAt(0);
    return [(n % 3) + 1, ((n >> 2) % 3) + 1, ((n >> 4) % 2) + 2].map((a) => a * 0.9);
  });
const SEPARACION = 2.2;

function barras(doc, codigo, centroX, y, alto) {
  const anchos = anchosBarras(codigo);
  let x = centroX - anchos.reduce((t, a) => t + a + SEPARACION, -SEPARACION) / 2;
  for (const a of anchos) {
    doc.rect(x, y, a, alto).fill(NEGRO);
    x += a + SEPARACION;
  }
}

function generar(compra, salida) {
  const ev = compra.funcion.evento;
  const doc = new PDFDocument({ size: "A6", margin: 0, info: { Title: `Entrada ${compra.codigo} · ${ev.titulo}`, Author: sitio.nombre } });
  doc.pipe(salida);
  const W = doc.page.width; // ~298 pt
  const M = 18;
  const ancho = W - M * 2;

  // Cabecera negra
  doc.rect(0, 0, W, 54).fill(NEGRO);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MARCA).text(`${sitio.nombre.toUpperCase()} · ENTRADA`, M, 14, { width: ancho, characterSpacing: 1 });
  doc.font("Helvetica-Bold").fontSize(15).fillColor("#ffffff").text(ev.titulo, M, 28, { width: ancho, height: 22, ellipsis: true, lineBreak: false });

  // Lugar
  let y = 66;
  doc.font("Helvetica-Bold").fontSize(10).fillColor(NEGRO).text(ev.lugar, M, y, { width: ancho });
  y = doc.y + 1;
  doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text(`${ev.direccion ? ev.direccion + " · " : ""}${ev.ciudad}`, M, y, { width: ancho });
  y = doc.y + 10;

  // Datos en grilla
  const celda = (etiqueta, valor, cx, cy) => {
    doc.font("Helvetica-Bold").fontSize(7).fillColor(GRIS).text(etiqueta.toUpperCase(), cx, cy, { characterSpacing: 0.6 });
    doc.font("Helvetica-Bold").fontSize(12).fillColor(NEGRO).text(valor, cx, cy + 10, { width: ancho / 2 - 14 });
  };
  doc.roundedRect(M, y, ancho, 78, 8).fill(FONDO);
  celda("Fecha", fechas.dia(compra.funcion.fecha), M + 12, y + 10);
  celda("Hora", `${fechas.hora(compra.funcion.fecha)} h`, M + ancho / 2 + 4, y + 10);
  celda("Ubicación", compra.sector.nombre, M + 12, y + 44);
  celda("Entradas", String(compra.cantidad), M + ancho / 2 + 4, y + 44);
  y += 92;

  // Línea de corte
  doc.moveTo(M, y).lineTo(W - M, y).dash(4, { space: 3 }).lineWidth(1).strokeColor("#c9c9c9").stroke().undash();
  y += 12;

  // Código
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(GRIS).text("CÓDIGO PARA LA PUERTA", M, y, { width: ancho, align: "center", characterSpacing: 1 });
  y += 12;
  doc.font("Courier-Bold").fontSize(24).fillColor(MARCA).text(compra.codigo, M, y, { width: ancho, align: "center", characterSpacing: 2 });
  y += 30;
  barras(doc, compra.codigo, W / 2, y, 34);
  y += 42;
  doc.font("Helvetica").fontSize(9).fillColor(NEGRO).text(`A nombre de ${compra.nombre} · DNI ${compra.dni}`, M, y, { width: ancho, align: "center" });
  y = doc.y + 10;

  // Total y aviso
  doc.font("Helvetica").fontSize(8.5).fillColor(GRIS).text(`${compra.cantidad} × ${pesos(compra.precioUnitario)}${Number(compra.cargoServicio) ? " + cargo " + pesos(compra.cargoServicio) : ""}`, M, y, { width: ancho, align: "center" });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(NEGRO).text(`Total pagado: ${pesos(compra.total)}`, M, doc.y + 2, { width: ancho, align: "center" });
  doc.font("Helvetica").fontSize(7.5).fillColor(GRIS).text("Mostrá este código (en el celular o impreso) y tu DNI en la puerta.", M, doc.page.height - 30, { width: ancho, align: "center" });

  doc.end();
}

module.exports = { generar };
