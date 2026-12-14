
import { Notification } from "../models/index.js";

export const index = async (req, res) => {
  try {
    const idUser = req.session.user.idUser;

    const notifications = await Notification.findAll({
      where: { idUser },
      order: [["createdAt", "DESC"]],
    });

    const noLeidas = notifications.filter(
      (notification) => !notification.read
    ).length;

    res.render("notifications/index", {
      notifications,
      noLeidas,
    });
  } catch (error) {
    console.error("Error al cargar las notificaciones:", error);
    res.status(500).send("No se pudieron cargar las notificaciones.");
  }
};

export const marcarLeida = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      where: {
        idNotification: req.params.id,
        idUser: req.session.user.idUser,
      },
    });

    if (!notification) {
      return res.status(404).send("Notificación no encontrada.");
    }

    await notification.update({ read: true });

    res.redirect("/notificaciones");
  } catch (error) {
    console.error("Error al marcar la notificación:", error);
    res.status(500).send("No se pudo actualizar la notificación.");
  }
};

export const marcarTodasLeidas = async (req, res) => {
  try {
    await Notification.update(
      { read: true },
      {
        where: {
          idUser: req.session.user.idUser,
          read: false,
        },
      }
    );

    res.redirect("/notificaciones");
  } catch (error) {
    console.error("Error al marcar todas las notificaciones:", error);
    res.status(500).send("No se pudieron actualizar las notificaciones.");
  }
};
