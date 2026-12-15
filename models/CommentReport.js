
import { Model, DataTypes } from "sequelize";
import sequelize from "../db/config.js";

class CommentReport extends Model {}

CommentReport.init(
  {
    idCommentReport: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
    },
    idComment: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    idUser: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    reason: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "accepted", "rejected"),
      allowNull: false,
      defaultValue: "pending",
    },
  },
  {
    sequelize,
    tableName: "CommentReports",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["idComment", "idUser"],
      },
    ],
  }
);

export default CommentReport;
