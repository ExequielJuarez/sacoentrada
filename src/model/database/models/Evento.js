// Obras, musicales y shows que publican los organizadores
module.exports = (sequelize, DataTypes) => {
  const Evento = sequelize.define(
    "Evento",
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      organizadorId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
      titulo: { type: DataTypes.STRING(120), allowNull: false },
      slug: { type: DataTypes.STRING(140), allowNull: false, unique: true },
      categoria: { type: DataTypes.STRING(20), allowNull: false },
      descripcion: { type: DataTypes.TEXT, allowNull: false },
      lugar: { type: DataTypes.STRING(100), allowNull: false },
      direccion: DataTypes.STRING(150),
      ciudad: { type: DataTypes.STRING(60), allowNull: false },
      duracionMin: DataTypes.SMALLINT.UNSIGNED,
      edadMinima: DataTypes.TINYINT.UNSIGNED,
      imagen: DataTypes.STRING(255),
      estado: { type: DataTypes.ENUM("pendiente", "publicado", "pausado", "rechazado"), allowNull: false, defaultValue: "pendiente" },
      motivoRechazo: DataTypes.STRING(255),
      destacado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { tableName: "eventos" }
  );
  Evento.associate = (db) => {
    Evento.belongsTo(db.Usuario, { as: "organizador", foreignKey: "organizadorId" });
    Evento.hasMany(db.Funcion, { as: "funciones", foreignKey: "eventoId" });
    Evento.hasMany(db.Sector, { as: "sectores", foreignKey: "eventoId" });
  };
  return Evento;
};
