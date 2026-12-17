require("dotenv").config({ quiet: true });
const express = require("express");
const path = require("path");
const methodOverride = require("method-override");
const session = require("express-session");

const app = express();
const db = require("./model/database/models");
const indexRouter = require("./routes/index.Routes");
const panelRouter = require("./routes/panel.Routes");

const puerto = Number(process.env.PORT) || 3000;
// Por defecto escucha en todas las interfaces: así también se abre desde el celular (mismo Wi-Fi)
const host = process.env.HOST || "0.0.0.0";

// Cabeceras de seguridad básicas
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=()", // cámara: escanear entradas en la puerta
  });
  if (req.secure) res.set("Strict-Transport-Security", "max-age=15552000");
  next();
});

app.use(express.static(path.join(__dirname, "../public")));
app.get("/js/vendor/jsQR.js", (req, res) => res.sendFile(require.resolve("jsqr/dist/jsQR.js"), { maxAge: "7d" }));
app.get("/favicon.ico", (req, res) => res.redirect(301, "/img/favicon.svg"));
app.use(express.urlencoded({ extended: false, limit: "200kb" }));
app.use(express.json({ limit: "200kb" }));
// Los formularios usan ?_method=PUT / DELETE
app.use(methodOverride("_method"));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("trust proxy", 1);

if (!process.env.SESSION_SECRET && process.env.NODE_ENV === "production") {
  console.warn("⚠️  Falta SESSION_SECRET en las variables de entorno: usá una clave larga y secreta.");
}

app.use(
  session({
    secret: process.env.SESSION_SECRET || "clave-solo-para-desarrollo-local",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: "auto", httpOnly: true, sameSite: "lax" },
  })
);

// Helpers disponibles en todas las vistas
const fechas = require("./helpers/fechas");
app.locals.sitio = require("./helpers/sitio")();
app.locals.fechas = fechas;
app.locals.categorias = require("./helpers/categorias");
app.locals.formatoPesos = (n) => (Number(n) === 0 ? "Gratis" : "$" + Math.round(Number(n)).toLocaleString("es-AR"));
app.locals.calcularCargo = require("./helpers/cargos").calcular;
app.locals.tasaComprador = require("./helpers/cargos").tasaComprador;
app.locals.fijoComprador = require("./helpers/cargos").fijoComprador;
app.locals.hayCargo = require("./helpers/cargos").hayCargo;
app.locals.minutosPagar = require("./services/compraService").MINUTOS_PARA_PAGAR;
Object.assign(app.locals, require("./helpers/roles"));

app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.usuarioLocal = req.session.usuarioLogueado || null;
  // Mensaje de un solo uso (se muestra como aviso y se borra)
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

app.use("/panel", panelRouter);
app.use("/", indexRouter);

app.use(require("./helpers/noEncontrado"));

app.use((err, req, res, next) => {
  console.error("❌", err);
  if (req.accepts(["html", "json"]) === "json") return res.status(500).json({ ok: false, mensaje: "Error del servidor, probá de nuevo" });
  res.status(500).render("error", { titulo: "Algo salió mal", mensaje: "Tuvimos un problema. Probá de nuevo en unos minutos.", codigo: 500 }, (error, html) =>
    res.send(error ? "<h1>Algo salió mal</h1><p>Probá de nuevo en unos minutos.</p>" : html)
  );
});

// Arranca solo si hay conexión con la base de datos
db.sequelize
  .authenticate()
  .then(() => require("./helpers/migraciones").aplicar(db.sequelize))
  .then(() => require("./helpers/adminFijo").asegurar(db.sequelize))
  .then(() => {
    // Cada minuto libera los lugares de quienes empezaron a pagar y no terminaron
    const { vencerReservas } = require("./services/compraService");
    setInterval(() => vencerReservas().catch((e) => console.error("❌ Reservas:", e.message)), 60 * 1000).unref();
  })
  .then(() => {
    console.log(`✅ Conectado a la base de datos "${db.sequelize.config.database}"`);
    app.listen(puerto, host, () => {
      console.log(`🚀 ${app.locals.sitio.nombre} corriendo en el puerto ${puerto}`);
      require("./helpers/red").avisoDeArranque(puerto, host).forEach((linea) => console.log(linea));
    });
  })
  .catch((error) => {
    console.error("❌ No se pudo conectar con la base de datos:", error.message);
    console.error("   Revisá DB_HOST, DB_USER, DB_PASSWORD y DB_NAME en el .env y que MySQL esté encendido.");
    console.error("   Para crear las tablas: npm run db:instalar");
    process.exit(1);
  });
