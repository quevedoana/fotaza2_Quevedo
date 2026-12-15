
import {
  Notification,
  User,
} from "../models/index.js";

const NOTIFICACIONES_POR_PAGINA = 10;

const tiposNotificacion = {
  comment: "Comentario",
  comment_report: "Denuncia de comentario",
  rating: "Valoración",
  follow: "Nuevo seguidor",
  report: "Denuncia de publicación",
  post_removed: "Publicación dada de baja",
  moderation: "Moderación",
  legacy: "Notificación anterior",
};

export const index = async (req, res) => {
  try {
    const idUser = req.session.user.idUser;

    const totalNotificaciones = await Notification.count({
      where: { idUser },
    });

    const totalPaginas = Math.max(
      1,
      Math.ceil(totalNotificaciones / NOTIFICACIONES_POR_PAGINA)
    );

    const paginaSolicitada = Number.parseInt(req.query.page, 10);

    const paginaActual = Number.isInteger(paginaSolicitada)
      ? Math.min(Math.max(paginaSolicitada, 1), totalPaginas)
      : 1;

    const offset =
      (paginaActual - 1) * NOTIFICACIONES_POR_PAGINA;

    const notifications = await Notification.findAll({
      where: { idUser },
      include: [
        {
          model: User,
          as: "Actor",
          attributes: ["idUser", "userName", "profilePhoto"],
          required: false,
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: NOTIFICACIONES_POR_PAGINA,
      offset,
    });

    const noLeidas = await Notification.count({
      where: {
        idUser,
        read: false,
      },
    });

    const notificacionesPreparadas = notifications.map(
      (notification) => {
        const data = notification.toJSON();

        return {
          ...data,
          tipoTexto:
            tiposNotificacion[data.type] || "Notificación",
          nombreActor: data.Actor
            ? `@${data.Actor.userName}`
            : "Sistema",
        };
      }
    );

    res.render("notifications/index", {
      notifications: notificacionesPreparadas,
      noLeidas,
      paginaActual,
      totalPaginas,
      totalNotificaciones,
    });
  } catch (error) {
    console.error(
      "Error al cargar las notificaciones:",
      error
    );

    res.status(500).send(
      "No se pudieron cargar las notificaciones."
    );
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
      return res.status(404).send(
        "Notificación no encontrada."
      );
    }

    await notification.update({ read: true });

    const pagina = Number.parseInt(req.body.page, 10) || 1;

    res.redirect(`/notificaciones?page=${pagina}`);
  } catch (error) {
    console.error(
      "Error al marcar la notificación:",
      error
    );

    res.status(500).send(
      "No se pudo actualizar la notificación."
    );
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
    console.error(
      "Error al marcar todas las notificaciones:",
      error
    );

    res.status(500).send(
      "No se pudieron actualizar las notificaciones."
    );
  }
};
