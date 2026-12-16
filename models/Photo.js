
import { Model, DataTypes } from "sequelize";
import sequelize from "../db/config.js";

class Photo extends Model {}

Photo.init(
  {
    idPhoto: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      unique: true,
      autoIncrement: true,
    },
    copyright: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    watermarkText: {
      type: DataTypes.STRING(200),
      allowNull: true,
    },
    idPost: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    commentsActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    photo: {
      type: DataTypes.BLOB("long"),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: "photos",
    timestamps: true,
  }
);

export default Photo;
