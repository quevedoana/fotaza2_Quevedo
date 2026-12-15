
import {
  Follower,
  User,
  Notification,
} from "../models/index.js";

export const seguir = async (req, res) => {
  try {
    const { id } = req.params;

    const followerId = Number(req.session.user.idUser);
    const followeeId = Number(id);

    if (followerId === followeeId) {
      return res.redirect(req.get("Referer") || `/perfil/${id}`);
    }

    const usuarioSeguido = await User.findByPk(followeeId);

    if (!usuarioSeguido || !usuarioSeguido.active) {
      return res.redirect(req.get("Referer") || `/perfil/${id}`);
    }

    const existe = await Follower.findOne({
      where: {
        followerId,
        followeeId,
      },
    });

    if (!existe) {
      await Follower.create({
        followerId,
        followeeId,
      });

      // Notificar al usuario que recibió un nuevo seguidor.
      try {
        await Notification.create({
          idUser: followeeId,
          idActor: followerId,
          type: "follow",
          title: "Nuevo seguidor",
          message: `@${req.session.user.userName} comenzó a seguirte.`,
          link: `/perfil/${followerId}`,
          read: false,
        });
      } catch (notificationError) {
        console.error(
          "Error al crear notificación de seguimiento:",
          notificationError
        );
      }
    }

    return res.redirect(req.get("Referer") || `/perfil/${id}`);
  } catch (err) {
    console.error("Error al seguir usuario:", err);
    return res.redirect(req.get("Referer") || `/perfil/${req.params.id}`);
  }
};

export const dejarDeSeguir = async (req, res) => {
  try {
    const { id } = req.params;

    await Follower.destroy({
      where: {
        followerId: Number(req.session.user.idUser),
        followeeId: Number(id),
      },
    });

    return res.redirect(req.get("Referer") || `/perfil/${id}`);
  } catch (err) {
    console.error("Error al dejar de seguir:", err);
    return res.redirect(req.get("Referer") || `/perfil/${req.params.id}`);
  }
};
