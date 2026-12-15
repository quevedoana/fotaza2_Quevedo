
import {
  Comment,
  CommentReport,
  Photo,
  Post,
  Notification,
} from "../models/index.js";

const MOTIVOS_PERMITIDOS = [
  "Contenido inapropiado",
  "Acoso o violencia",
  "Spam o publicidad",
  "Insultos u ofensas",
  "Otro",
];

const buscarFoto = (idPhoto) =>
  Photo.findByPk(idPhoto, {
    include: [{ model: Post, as: "Post" }],
  });

const buscarComentario = (idComment) =>
  Comment.findByPk(idComment, {
    include: [
      {
        model: Photo,
        as: "Photo",
        include: [{ model: Post, as: "Post" }],
      },
    ],
  });

const obtenerTexto = (valor) =>
  typeof valor === "string" ? valor.trim() : "";

// AGREGAR COMENTARIO
export const agregar = async (req, res) => {
  const { idPost, idPhoto } = req.params;
  const description = obtenerTexto(req.body.description).slice(0, 255);

  try {
    const foto = await buscarFoto(idPhoto);

    if (
      !foto ||
      !foto.Post ||
      String(foto.Post.idPost) !== String(idPost) ||
      !foto.commentsActive ||
      !foto.Post.active ||
      !description
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    const idUser = Number(req.session.user.idUser);
    const idAutor = Number(foto.Post.idUser);

    await Comment.create({
      description,
      idUser,
      idPhoto: foto.idPhoto,
    });

    if (idUser !== idAutor) {
      try {
        await Notification.create({
          idUser: idAutor,
          idActor: idUser,
          type: "comment",
          title: "Nuevo comentario",
          message: `@${req.session.user.userName} comentó tu publicación "${foto.Post.title}".`,
          link: `/publicaciones/${idPost}`,
          read: false,
        });
      } catch (notificationError) {
        console.error(
          "Error al crear notificación de comentario:",
          notificationError
        );
      }
    }

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    console.error("Error al agregar comentario:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};

// DENUNCIAR COMENTARIO
export const denunciar = async (req, res) => {
  const { idPost, idComment } = req.params;
  const idUser = Number(req.session.user.idUser);

  const reason = obtenerTexto(req.body.reason);
  const description = obtenerTexto(req.body.description);

  try {
    if (!MOTIVOS_PERMITIDOS.includes(reason)) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    if (description.length > 1000) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    const comment = await buscarComentario(idComment);

    if (
      !comment ||
      !comment.Photo ||
      !comment.Photo.Post ||
      String(comment.Photo.Post.idPost) !== String(idPost) ||
      !comment.Photo.Post.active
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // No permitir denunciar comentarios propios.
    if (Number(comment.idUser) === idUser) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Evitar denuncias duplicadas.
    const denunciaExistente = await CommentReport.findOne({
      where: {
        idComment: comment.idComment,
        idUser,
      },
    });

    if (denunciaExistente) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    await CommentReport.create({
      idComment: comment.idComment,
      idUser,
      reason,
      description: description || null,
      status: "pending",
    });

    // Notificar al autor de la PUBLICACIÓN.
    const idAutorPublicacion = Number(comment.Photo.Post.idUser);

    if (idAutorPublicacion !== idUser) {
      try {
        await Notification.create({
          idUser: idAutorPublicacion,
          idActor: idUser,
          type: "comment_report",
          title: "Denunciaron un comentario en tu publicación",
          message: `@${req.session.user.userName} denunció un comentario en tu publicación "${comment.Photo.Post.title}".`,
          link: `/publicaciones/${idPost}`,
          read: false,
        });
      } catch (notificationError) {
        console.error(
          "Error al crear notificación de denuncia de comentario:",
          notificationError
        );
      }
    }

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    if (err.name === "SequelizeUniqueConstraintError") {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    console.error("Error al denunciar comentario:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};

// ELIMINAR COMENTARIO DENUNCIADO
export const eliminarDenunciado = async (req, res) => {
  const { idPost, idComment } = req.params;
  const idUser = Number(req.session.user.idUser);

  try {
    const comment = await buscarComentario(idComment);

    if (
      !comment ||
      !comment.Photo ||
      !comment.Photo.Post ||
      String(comment.Photo.Post.idPost) !== String(idPost)
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Solamente el autor de la publicación puede eliminarlo.
    if (Number(comment.Photo.Post.idUser) !== idUser) {
      return res
        .status(403)
        .send("No estás autorizado para eliminar este comentario.");
    }

    const tieneDenuncias = await CommentReport.count({
      where: {
        idComment: comment.idComment,
        status: "pending",
      },
    });

    if (tieneDenuncias === 0) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    await comment.destroy();

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    console.error("Error al eliminar comentario denunciado:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};

// CAMBIAR ESTADO DE LOS COMENTARIOS
const cambiarEstado = (activo) => async (req, res) => {
  const { idPost, idPhoto } = req.params;

  try {
    const foto = await buscarFoto(idPhoto);

    if (
      !foto ||
      !foto.Post ||
      String(foto.Post.idPost) !== String(idPost)
    ) {
      return res.status(404).send("Foto o publicación no encontrada");
    }

    if (
      String(foto.Post.idUser) !== String(req.session.user.idUser)
    ) {
      return res.status(403).send("No autorizado");
    }

    await foto.update({ commentsActive: activo });

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    console.error("Error al cambiar estado de comentarios:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};

export const cerrar = cambiarEstado(false);
export const abrir = cambiarEstado(true);
