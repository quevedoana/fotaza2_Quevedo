
import { Model, DataTypes } from "sequelize";
import sequelize from "../db/config.js";

class Interest extends Model {}

Interest.init(
  {
    idInterest: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      unique: true,
      autoIncrement: true,
    },
    idPhoto: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    idUser: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: "Interests",
    timestamps: true,
    indexes: [
      {
        name: "interests_id_photo_id_user_unique",
        unique: true,
        fields: ["idPhoto", "idUser"],
      },
    ],
  }
);

export default Interest;
