
import {
  Comment,
  Photo,
  Post,
  Notification,
} from "../models/index.js";

const buscarFoto = (idPhoto) =>
  Photo.findByPk(idPhoto, {
    include: [{ model: Post, as: "Post" }],
  });

export const agregar = async (req, res) => {
  const { idPost, idPhoto } = req.params;
  const description = req.body.description?.trim().slice(0, 255);

  try {
    const foto = await buscarFoto(idPhoto);

    // Verificar que la foto exista y pertenezca a la publicación indicada.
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

    // Notificar al autor cuando otra persona comenta su publicación.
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
