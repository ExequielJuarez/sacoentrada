// Cambios a la base que se aplican solos al arrancar, sin borrar datos.
// Agrega las columnas que falten (sirve en MySQL 8 y en MariaDB).
const COLUMNAS = {
  usuarios: {
    mp_user_id: "VARCHAR(30) NULL COMMENT 'cuenta de Mercado Pago conectada (organizadores)'",
    mp_access_token: "VARCHAR(255) NULL",
    mp_refresh_token: "VARCHAR(255) NULL",
    mp_token_vence: "DATETIME NULL",
    mp_conectado_en: "DATETIME NULL",
    mp_prueba: "TINYINT(1) NULL COMMENT '1 = conectó una cuenta de prueba (Sandbox)'",
  },
  compras: {
    vence_en: "DATETIME NULL COMMENT 'hasta cuándo se guarda el lugar si no paga'",
    mp_preferencia: "VARCHAR(80) NULL",
    mp_link: "VARCHAR(500) NULL COMMENT 'link de pago de Mercado Pago'",
    mp_pago_id: "VARCHAR(30) NULL",
    pagada_en: "DATETIME NULL",
    email: "VARCHAR(120) NULL COMMENT 'email de quien compró (con o sin cuenta)'",
    clave: "CHAR(24) NULL COMMENT 'para ver la entrada sin cuenta (va en el link)'",
    email_enviado_en: "DATETIME NULL COMMENT 'cuándo se mandó la entrada por email'",
    comision_sitio: "DECIMAL(12,2) NULL COMMENT 'parte del cargo que va al sitio (marketplace_fee)'",
    ingreso_en: "DATETIME NULL COMMENT 'cuándo se escaneó en la puerta'",
    ingreso_por: "INT UNSIGNED NULL COMMENT 'quién la escaneó (usuario)'",
  },
};

const ESTADOS_COMPRA = "ENUM('pendiente', 'confirmada', 'rechazada', 'vencida', 'cancelada') NOT NULL DEFAULT 'pendiente'";

async function aplicar(sequelize) {
  const { QueryTypes } = sequelize.Sequelize;
  for (const [tabla, columnas] of Object.entries(COLUMNAS)) {
    const existentes = new Set(
      (await sequelize.query("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", { replacements: [tabla], type: QueryTypes.SELECT })).map((f) => f.c)
    );
    for (const [columna, definicion] of Object.entries(columnas)) {
      if (!existentes.has(columna)) await sequelize.query(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
    }
  }
  // Estados de pago de las compras (las que ya estaban siguen como 'confirmada')
  const [col] = await sequelize.query("SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'compras' AND COLUMN_NAME = 'estado'", { type: QueryTypes.SELECT });
  if (col && !String(col.t).includes("pendiente")) await sequelize.query(`ALTER TABLE compras MODIFY estado ${ESTADOS_COMPRA}`);
  // Se puede comprar sin cuenta: usuario_id pasa a ser opcional
  const [usu] = await sequelize.query("SELECT IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'compras' AND COLUMN_NAME = 'usuario_id'", { type: QueryTypes.SELECT });
  if (usu && usu.n === "NO") await sequelize.query("ALTER TABLE compras MODIFY usuario_id INT UNSIGNED NULL COMMENT 'NULL = compró sin cuenta'");
}

module.exports = { aplicar };
