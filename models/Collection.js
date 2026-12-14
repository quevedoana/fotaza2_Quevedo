
import { Model, DataTypes } from "sequelize";
import sequelize from "../db/config.js";

class Collection extends Model {}

Collection.init(
  {
    idCollection: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    idUser: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        notEmpty: {
          msg: "El nombre de la colección es obligatorio.",
        },
        len: {
          args: [1, 50],
          msg: "El nombre debe tener entre 1 y 50 caracteres.",
        },
      },
    },
  },
  {
    sequelize,
    tableName: "Collections",
    timestamps: true,
  }
);

export default Collection;
