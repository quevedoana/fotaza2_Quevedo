
import {
  Comment,
  CommentReport,
  Photo,
  Post,
  Notification,
} from "../models/index.js";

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

export const agregar = async (req, res) => {
  const { idPost, idPhoto } = req.params;
  const description = req.body.description?.trim().slice(0, 255);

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

// Denunciar un comentario.
export const denunciar = async (req, res) => {
  const { idPost, idComment } = req.params;
  const idUser = Number(req.session.user.idUser);
  const reason = req.body.reason?.trim();
  const description = req.body.description?.trim() || null;

  try {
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

    // No se puede denunciar un comentario propio.
    if (Number(comment.idUser) === idUser) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    if (!reason) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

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
      reason: reason.slice(0, 255),
      description: description ? description.slice(0, 1000) : null,
      status: "pending",
    });

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    console.error("Error al denunciar comentario:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};

// El autor puede eliminar su comentario si recibió al menos una denuncia.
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

    if (Number(comment.idUser) !== idUser) {
      return res.status(403).send("No estás autorizado para eliminar este comentario.");
    }

    const tieneDenuncias = await CommentReport.count({
      where: {
        idComment: comment.idComment,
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

// Solo el autor de la publicación puede abrir o cerrar comentarios.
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

    if (String(foto.Post.idUser) !== String(req.session.user.idUser)) {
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
