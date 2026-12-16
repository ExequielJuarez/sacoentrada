// Clientes, organizadores y administradores
module.exports = (sequelize, DataTypes) => {
  const Usuario = sequelize.define(
    "Usuario",
    {
      id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      nombre: { type: DataTypes.STRING(40), allowNull: false },
      apellido: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "" },
      email: {
        type: DataTypes.STRING(120),
        allowNull: false,
        unique: true,
        set(v) { this.setDataValue("email", String(v).trim().toLowerCase()); },
      },
      telefono: DataTypes.STRING(20),
      password: { type: DataTypes.CHAR(60), allowNull: false },
      rol: { type: DataTypes.ENUM("cliente", "organizador", "admin"), allowNull: false, defaultValue: "cliente" },
      productora: DataTypes.STRING(80),
      activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      // Cuenta de Mercado Pago del organizador (ahí le llega la plata de sus entradas)
      mpUserId: DataTypes.STRING(30),
      mpAccessToken: DataTypes.STRING(255),
      mpRefreshToken: DataTypes.STRING(255),
      mpTokenVence: DataTypes.DATE,
      mpConectadoEn: DataTypes.DATE,
      mpPrueba: DataTypes.BOOLEAN, // la cuenta conectada es de prueba (Sandbox)
    },
    {
      tableName: "usuarios",
      // Las claves de Mercado Pago tampoco se cargan salvo que se pidan
      defaultScope: { attributes: { exclude: ["password", "mpAccessToken", "mpRefreshToken"] } },
      scopes: { conPassword: { attributes: { include: ["password"] } }, conMP: { attributes: { include: ["mpAccessToken", "mpRefreshToken"] } } },
    }
  );
  Usuario.associate = (db) => {
    Usuario.hasMany(db.Evento, { as: "eventos", foreignKey: "organizadorId" });
    Usuario.hasMany(db.Compra, { as: "compras", foreignKey: "usuarioId" });
  };
  return Usuario;
};
