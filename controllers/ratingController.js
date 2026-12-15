
import {
  Rating,
  Photo,
  Post,
  Notification,
} from "../models/index.js";

export const valorar = async (req, res) => {
  const { idPost, idPhoto } = req.params;

  try {
    const idUser = Number(req.session.user.idUser);
    const score = Number(req.body.score);

    // Validar que la puntuación sea un entero entre 1 y 5.
    if (
      !Number.isInteger(score) ||
      score < 1 ||
      score > 5
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Buscar la foto y su publicación.
    const foto = await Photo.findByPk(idPhoto, {
      include: [
        {
          model: Post,
          as: "Post",
        },
      ],
    });

    // Verificar que la foto pertenezca a la publicación indicada.
    if (
      !foto ||
      !foto.Post ||
      String(foto.Post.idPost) !== String(idPost) ||
      !foto.Post.active
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    const idAutor = Number(foto.Post.idUser);

    // No permitir valorar publicaciones propias.
    if (idAutor === idUser) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Buscar si el usuario ya valoró esta foto.
    const ratingExistente = await Rating.findOne({
      where: {
        idPhoto: foto.idPhoto,
        idUser,
      },
    });

    if (ratingExistente) {
      // Actualizar la valoración sin generar otra notificación.
      await ratingExistente.update({ score });
    } else {
      // Crear una nueva valoración.
      await Rating.create({
        idPhoto: foto.idPhoto,
        idUser,
        score,
      });

      // Notificar al autor solamente en la primera valoración.
      try {
        await Notification.create({
          idUser: idAutor,
          idActor: idUser,
          type: "rating",
          title: "Nueva valoración",
          message: `@${req.session.user.userName} valoró una imagen de tu publicación "${foto.Post.title}" con ${score} estrellas.`,
          link: `/publicaciones/${idPost}`,
          read: false,
        });
      } catch (notificationError) {
        console.error(
          "Error al crear notificación de valoración:",
          notificationError
        );
      }
    }

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (err) {
    console.error("Error al valorar la foto:", err);
    return res.redirect(`/publicaciones/${idPost}`);
  }
};
