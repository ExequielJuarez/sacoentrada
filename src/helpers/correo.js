// Envío de emails (la entrada al cliente) por SMTP.
// Si falta SMTP_HOST en el .env, no se envía nada: en tu compu el email se guarda como
// archivo .html en la carpeta "correos-prueba" para que veas cómo queda.
const fs = require("fs/promises");
const path = require("path");
const nodemailer = require("nodemailer");

const config = () => ({
  host: String(process.env.SMTP_HOST || "").trim(),
  port: Number(process.env.SMTP_PORT) || 587,
  user: String(process.env.SMTP_USER || "").trim(),
  pass: String(process.env.SMTP_PASS || ""),
  desde: String(process.env.MAIL_FROM || process.env.SMTP_USER || "").trim(),
});

const activo = () => Boolean(config().host && config().desde);

let transporte = null;
function obtenerTransporte() {
  if (!transporte) {
    const c = config();
    transporte = nodemailer.createTransport({
      host: c.host,
      port: c.port,
      secure: c.port === 465, // 465 = SSL directo; 587 = STARTTLS
      auth: c.user ? { user: c.user, pass: c.pass } : undefined,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return transporte;
}

const CARPETA_PRUEBA = path.join(__dirname, "../../correos-prueba");

async function enviar({ para, asunto, html, texto, adjuntos }) {
  if (!activo()) {
    if (process.env.NODE_ENV === "production") {
      console.warn(`⚠️  Falta configurar SMTP: no se envió el email "${asunto}" a ${para}`);
      return { enviado: false };
    }
    await fs.mkdir(CARPETA_PRUEBA, { recursive: true });
    const archivo = path.join(CARPETA_PRUEBA, `${Date.now()}-${para.replace(/[^a-z0-9@.]/gi, "_")}.html`);
    await fs.writeFile(archivo, html);
    console.log(`📧 (modo prueba) Email "${asunto}" para ${para} → ${path.relative(process.cwd(), archivo)}`);
    return { enviado: false, archivo };
  }
  await obtenerTransporte().sendMail({ from: config().desde, to: para, subject: asunto, html, text: texto, attachments: adjuntos });
  return { enviado: true };
}

module.exports = { activo, enviar };
