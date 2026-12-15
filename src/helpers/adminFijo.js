// Usuario administrador del sitio (aprueba los eventos que publican los organizadores).
// Se crea al instalar la base (npm run db:instalar) y al arrancar la app si no hay ningún admin.
// Para entrar: admin@sacoentrada.local y contraseña "admin1234" (o la de ADMIN_PASSWORD en el .env).
const bcrypt = require("bcryptjs");

const ADMIN = {
  email: "admin@sacoentrada.local",
  password: "admin1234",
  nombre: "Administración",
  apellido: "",
  rol: "admin",
};

// En producción es obligatorio poner ADMIN_PASSWORD: la de fábrica está escrita en el código público
function claveInicial() {
  const propia = process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 8 ? process.env.ADMIN_PASSWORD : null;
  if (!propia && process.env.NODE_ENV === "production") throw new Error("Falta ADMIN_PASSWORD (mínimo 8 caracteres) en las variables de entorno para crear el admin.");
  return propia || ADMIN.password;
}

// SQL que lo crea si falta (no pisa la contraseña si ya existe)
function sqlCrear() {
  return {
    sql: `INSERT INTO usuarios (nombre, apellido, email, password, rol)
          VALUES (?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE rol = VALUES(rol)`,
    valores: [ADMIN.nombre, ADMIN.apellido, ADMIN.email, bcrypt.hashSync(claveInicial(), 10), ADMIN.rol],
  };
}

// Al arrancar la app: si no queda ningún admin, se crea (para no quedar afuera)
async function asegurar(sequelize) {
  const [[fila]] = await sequelize.query("SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'admin' AND activo = 1");
  if (Number(fila.n) > 0) {
    if (process.env.NODE_ENV === "production") {
      const [[a]] = await sequelize.query("SELECT password FROM usuarios WHERE email = ?", { replacements: [ADMIN.email] });
      if (a && bcrypt.compareSync(ADMIN.password, a.password)) {
        console.warn("⚠️  El admin sigue con la contraseña de fábrica (admin1234). Cambiala desde Mi cuenta.");
      }
    }
    return;
  }
  const { sql, valores } = sqlCrear();
  await sequelize.query(sql, { replacements: valores });
  console.log(`🔐 Usuario admin creado (${ADMIN.email})`);
}

module.exports = { ADMIN, sqlCrear, asegurar };
