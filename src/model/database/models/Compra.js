// Entradas que compró un cliente (una compra = N entradas de un sector para una función)
module.exports = (sequelize, DataTypes) => {
  const Compra = sequelize.define(
    "Compra",
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      codigo: { type: DataTypes.STRING(16), allowNull: false, unique: true },
      usuarioId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true }, // null = compró sin cuenta
      funcionId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      sectorId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      cantidad: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
      precioUnitario: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      cargoServicio: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      nombre: { type: DataTypes.STRING(90), allowNull: false },
      dni: { type: DataTypes.STRING(12), allowNull: false },
      // pendiente = esperando el pago (guarda el lugar hasta venceEn) · confirmada = pagada
      estado: { type: DataTypes.ENUM("pendiente", "confirmada", "rechazada", "vencida", "cancelada"), allowNull: false, defaultValue: "pendiente" },
      venceEn: DataTypes.DATE,
      mpPreferencia: DataTypes.STRING(80),
      mpLink: DataTypes.STRING(500),
      mpPagoId: DataTypes.STRING(30),
      pagadaEn: DataTypes.DATE,
      email: DataTypes.STRING(120),
      clave: DataTypes.CHAR(24),
      emailEnviadoEn: DataTypes.DATE,
      comisionSitio: DataTypes.DECIMAL(12, 2), // lo que va al admin; el resto del cargo cubre a Mercado Pago
      ingresoEn: DataTypes.DATE, // cuándo entró (se escaneó en la puerta)
      ingresoPor: DataTypes.INTEGER.UNSIGNED,
    },
    { tableName: "compras", updatedAt: false }
  );
  Compra.associate = (db) => {
    Compra.belongsTo(db.Usuario, { as: "usuario", foreignKey: "usuarioId" });
    Compra.belongsTo(db.Funcion, { as: "funcion", foreignKey: "funcionId" });
    Compra.belongsTo(db.Sector, { as: "sector", foreignKey: "sectorId" });
  };
  return Compra;
};
