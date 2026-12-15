// Cada fecha y hora en que se presenta un evento
module.exports = (sequelize, DataTypes) => {
  const Funcion = sequelize.define(
    "Funcion",
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      eventoId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      fecha: { type: DataTypes.DATE, allowNull: false },
    },
    { tableName: "funciones", updatedAt: false }
  );
  Funcion.associate = (db) => {
    Funcion.belongsTo(db.Evento, { as: "evento", foreignKey: "eventoId" });
    Funcion.hasMany(db.Compra, { as: "compras", foreignKey: "funcionId" });
  };
  return Funcion;
};
