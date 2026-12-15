
import { Interest, Photo, Post, User, Notification } from "../models/index.js";

// Registrar interés en una fotografía
export const registrarInteres = async (req, res) => {
  try {
    const { idPhoto } = req.params;
    const idUser = req.session.user.idUser;

    // Buscar la fotografía y su publicación
    const photo = await Photo.findByPk(idPhoto, {
      include: [
        {
          model: Post,
          as: "Post",
          include: [
            {
              model: User,
              as: "Author",
              attributes: ["idUser", "userName"],
            },
          ],
        },
      ],
    });

    if (!photo || !photo.Post || !photo.Post.active) {
      return res.status(404).send("Fotografía no encontrada.");
    }

    const idAutor = photo.Post.idUser;

    // No permitir que el autor se interese en su propia publicación
    if (Number(idUser) === Number(idAutor)) {
      return res.status(403).send(
        "No podés mostrar interés en tu propia publicación."
      );
    }

    // Evitar intereses duplicados
    const [interest, creado] = await Interest.findOrCreate({
      where: {
        idPhoto: photo.idPhoto,
        idUser,
      },
      defaults: {
        idPhoto: photo.idPhoto,
        idUser,
      },
    });

    if (!creado) {
      return res.redirect(`/publicaciones/${photo.Post.idPost}`);
    }

    // Obtener el usuario que mostró interés
    const usuarioInteresado = await User.findByPk(idUser, {
      attributes: ["idUser", "userName"],
    });

    // Notificar al autor de la publicación
    await Notification.create({
      idUser: idAutor,
      idActor: idUser,
      type: "interest",
      title: "¡Alguien está interesado en tu publicación!",
      message: `@${usuarioInteresado.userName} mostró interés en tu fotografía.`,
      link: `/publicaciones/${photo.Post.idPost}`,
      read: false,
    });

    return res.redirect(`/publicaciones/${photo.Post.idPost}`);
  } catch (err) {
    console.error("Error al registrar interés:", err);
    return res.status(500).send("Error al registrar el interés.");
  }
};
