
import { Comment, Photo, Post } from "../models/index.js";

const buscarFoto = (idPhoto) =>
  Photo.findByPk(idPhoto, {
    include: [{ model: Post, as: "Post" }],
  });

export const agregar = async (req, res) => {
  const { idPost, idPhoto } = req.params;
  const description = req.body.description?.trim().slice(0, 255);

  try {
    const foto = await buscarFoto(idPhoto);

    // Verificamos que la foto exista y pertenezca a la publicación indicada.
    if (
      !foto ||
      !foto.Post ||
      String(foto.Post.idPost) !== String(idPost) ||
      !foto.commentsActive ||
      !description
    ) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    await Comment.create({
      description,
      idUser: req.session.user.idUser,
      idPhoto: foto.idPhoto,
    });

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
