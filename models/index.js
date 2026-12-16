
import sequelize from "../db/config.js";
import User from "./User.js";
import Post from "./Post.js";
import Comment from "./Comment.js";
import CommentReport from "./CommentReport.js";
import Follower from "./Follower.js";
import Collection from "./Collection.js";
import Interest from "./Interest.js";
import Photo from "./Photo.js";
import Rating from "./Rating.js";
import Tag from "./Tag.js";
import Report from "./Report.js";
import Notification from "./Notification.js";
import Message from "./Message.js";

// USUARIOS Y PUBLICACIONES
User.hasMany(Post, { foreignKey: "idUser", as: "Posts" });
Post.belongsTo(User, { foreignKey: "idUser", as: "Author" });

// PUBLICACIONES Y ETIQUETAS
Post.belongsToMany(Tag, {
  through: "PostTags",
  foreignKey: "idPost",
  otherKey: "idTag",
  as: "Tags",
});

Tag.belongsToMany(Post, {
  through: "PostTags",
  foreignKey: "idTag",
  otherKey: "idPost",
  as: "Posts",
});

// PUBLICACIONES Y FOTOS
Post.hasMany(Photo, { foreignKey: "idPost", as: "Photos" });
Photo.belongsTo(Post, { foreignKey: "idPost", as: "Post" });

// FOTOS Y COMENTARIOS
Photo.hasMany(Comment, { foreignKey: "idPhoto", as: "Comments" });
Comment.belongsTo(Photo, { foreignKey: "idPhoto", as: "Photo" });

User.hasMany(Comment, { foreignKey: "idUser", as: "Comments" });
Comment.belongsTo(User, { foreignKey: "idUser", as: "Author" });

// DENUNCIAS DE COMENTARIOS
Comment.hasMany(CommentReport, {
  foreignKey: "idComment",
  as: "Reports",
});

CommentReport.belongsTo(Comment, {
  foreignKey: "idComment",
  as: "Comment",
});

User.hasMany(CommentReport, {
  foreignKey: "idUser",
  as: "CommentReportsMade",
});

CommentReport.belongsTo(User, {
  foreignKey: "idUser",
  as: "Reporter",
});

// FOTOS Y VALORACIONES
Photo.hasMany(Rating, { foreignKey: "idPhoto", as: "Ratings" });
Rating.belongsTo(Photo, { foreignKey: "idPhoto", as: "Photo" });

User.hasMany(Rating, { foreignKey: "idUser", as: "Ratings" });
Rating.belongsTo(User, { foreignKey: "idUser", as: "User" });

// INTERESES
Photo.hasMany(Interest, {
  foreignKey: "idPhoto",
  as: "Interests",
});

Interest.belongsTo(Photo, {
  foreignKey: "idPhoto",
  as: "Photo",
});

User.hasMany(Interest, {
  foreignKey: "idUser",
  as: "Interests",
});

Interest.belongsTo(User, {
  foreignKey: "idUser",
  as: "User",
});

// SEGUIDORES
User.belongsToMany(User, {
  through: Follower,
  as: "Following",
  foreignKey: "followerId",
  otherKey: "followeeId",
});

User.belongsToMany(User, {
  through: Follower,
  as: "Followers",
  foreignKey: "followeeId",
  otherKey: "followerId",
});

// COLECCIONES Y USUARIOS
User.hasMany(Collection, {
  foreignKey: "idUser",
  as: "Collections",
});

Collection.belongsTo(User, {
  foreignKey: "idUser",
  as: "Owner",
});

// COLECCIONES Y PUBLICACIONES
Collection.belongsToMany(Post, {
  through: "CollectionPosts",
  foreignKey: "idCollection",
  otherKey: "idPost",
  as: "Posts",
});

Post.belongsToMany(Collection, {
  through: "CollectionPosts",
  foreignKey: "idPost",
  otherKey: "idCollection",
  as: "Collections",
});

// DENUNCIAS POR FOTOGRAFÍA
Photo.hasMany(Report, {
  foreignKey: "idPhoto",
  as: "Reports",
});

Report.belongsTo(Photo, {
  foreignKey: "idPhoto",
  as: "Photo",
});

// RELACIÓN CON LA PUBLICACIÓN
Post.hasMany(Report, {
  foreignKey: "idPost",
  as: "Reports",
});

Report.belongsTo(Post, {
  foreignKey: "idPost",
  as: "Post",
});

// RELACIÓN CON EL USUARIO QUE DENUNCIA
User.hasMany(Report, {
  foreignKey: "idUser",
  as: "Reports",
});

Report.belongsTo(User, {
  foreignKey: "idUser",
  as: "Reporter",
});

// NOTIFICACIONES
User.hasMany(Notification, {
  foreignKey: "idUser",
  as: "Notifications",
});

Notification.belongsTo(User, {
  foreignKey: "idUser",
  as: "User",
});

User.hasMany(Notification, {
  foreignKey: "idActor",
  as: "NotificationsGenerated",
});

Notification.belongsTo(User, {
  foreignKey: "idActor",
  as: "Actor",
});

// MENSAJES PRIVADOS
User.hasMany(Message, {
  foreignKey: "senderId",
  as: "MessagesSent",
});

Message.belongsTo(User, {
  foreignKey: "senderId",
  as: "Sender",
});

User.hasMany(Message, {
  foreignKey: "receiverId",
  as: "MessagesReceived",
});

Message.belongsTo(User, {
  foreignKey: "receiverId",
  as: "Receiver",
});

// CONEXIÓN
export async function connectDatabase() {
  await sequelize.authenticate();
  console.log("Conexión a la base de datos establecida");

  await sequelize.sync();
  console.log("Modelos sincronizados correctamente");
}

export {
  User,
  Post,
  Comment,
  CommentReport,
  Follower,
  Collection,
  Interest,
  Photo,
  Rating,
  Tag,
  Report,
  Notification,
  Message,
};
