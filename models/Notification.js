import { Model, DataTypes } from "sequelize";
import sequelize from "../db/config.js";

class Notification extends Model {}

Notification.init(
  {
    idNotification: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    idUser: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    idActor: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    type: {
      type: DataTypes.ENUM(
        "comment",
        "comment_report",
        "rating",
        "follow",
        "interest",
        "report",
        "post_removed",
        "moderation",
        "legacy"
      ),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    link: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    read: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: "Notifications",
    timestamps: true,
  }
);

export default Notification;