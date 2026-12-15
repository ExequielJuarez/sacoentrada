// Tipos de entrada de un evento (Platea, Pullman, General…). "cupo" es por función.
module.exports = (sequelize, DataTypes) => {
  const Sector = sequelize.define(
    "Sector",
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      eventoId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      nombre: { type: DataTypes.STRING(60), allowNull: false },
      precio: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      cupo: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    },
    { tableName: "sectores", updatedAt: false }
  );
  Sector.associate = (db) => {
    Sector.belongsTo(db.Evento, { as: "evento", foreignKey: "eventoId" });
    Sector.hasMany(db.Compra, { as: "compras", foreignKey: "sectorId" });
  };
  return Sector;
};
