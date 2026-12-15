
import {
  Report,
  Post,
  User,
  Notification,
} from "../models/index.js";

import sequelize from "../db/config.js";

const MIN_DENUNCIAS = 4;

// Mostrar publicaciones que alcanzaron cuatro denunciantes diferentes
// y que todavía tienen al menos una denuncia pendiente.
export const index = async (req, res) => {
  try {
    const posts = await Post.findAll({
      include: [
        {
          model: User,
          as: "Author",
          attributes: [
            "idUser",
            "userName",
            "fullName",
            "profilePhoto",
            "active",
          ],
        },
        {
          model: Report,
          as: "Reports",
          include: [
            {
              model: User,
              as: "Reporter",
              attributes: ["idUser", "userName"],
            },
          ],
          order: [["createdAt", "ASC"]],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const publicacionesDenunciadas = posts
      .map((post) => {
        const data = post.toJSON();

        const todasLasDenuncias = data.Reports || [];

        const reportesPendientes = todasLasDenuncias.filter(
          (report) => report.status === "pending"
        );

        const denunciantes = [
          ...new Set(
            todasLasDenuncias.map((report) =>
              Number(report.idUser)
            )
          ),
        ];

        return {
          ...data,
          Reports: reportesPendientes,
          cantidadDenuncias: todasLasDenuncias.length,
          cantidadDenunciasPendientes: reportesPendientes.length,
          cantidadDenunciantes: denunciantes.length,
        };
      })
      .filter(
        (post) =>
          post.active &&
          post.cantidadDenunciantes >= MIN_DENUNCIAS &&
          post.cantidadDenunciasPendientes > 0
      );

    return res.render("moderation/index", {
      posts: publicacionesDenunciadas,
    });
  } catch (error) {
    console.error(
      "Error al cargar las publicaciones denunciadas:",
      error
    );

    return res.status(500).send(
      "Error al cargar las denuncias."
    );
  }
};

// Crear una denuncia.
export const crear = async (req, res) => {
  try {
    const { idPost } = req.params;
    const reason = req.body.reason?.trim();
    const description = req.body.description?.trim() || null;
    const idUser = Number(req.session.user.idUser);

    if (!reason) {
      return res.status(400).send(
        "Tenés que seleccionar un motivo."
      );
    }

    const post = await Post.findByPk(idPost);

    if (!post || !post.active) {
      return res.status(404).send(
        "Publicación no encontrada."
      );
    }

    if (Number(post.idUser) === idUser) {
      return res.status(403).send(
        "No podés denunciar tu propia publicación."
      );
    }

    const existingReport = await Report.findOne({
      where: {
        idPost: Number(idPost),
        idUser,
      },
    });

    if (existingReport) {
      return res.status(409).send(
        "Ya denunciaste esta publicación."
      );
    }

    // Consultamos todas las denuncias anteriores.
    const denunciasAnteriores = await Report.findAll({
      where: {
        idPost: Number(idPost),
      },
      attributes: ["idUser", "status"],
    });

    const denunciantesAnteriores = new Set(
      denunciasAnteriores.map((report) =>
        Number(report.idUser)
      )
    );

    const cantidadDenunciantesAnterior =
      denunciantesAnteriores.size;

    // Comprobamos si ya había alguna denuncia pendiente.
    const habiaDenunciasPendientes =
      denunciasAnteriores.some(
        (report) => report.status === "pending"
      );

    // Registramos la nueva denuncia.
    await Report.create({
      idPost: Number(idPost),
      idUser,
      reason,
      description,
      status: "pending",
    });

    // Notificar al autor cuando comienza un nuevo período
    // de revisión de su publicación.
    if (!habiaDenunciasPendientes) {
      try {
        await Notification.create({
          idUser: post.idUser,
          title: "Tu publicación recibió una denuncia",
          message: `Tu publicación "${post.title}" recibió una denuncia. Mientras haya denuncias pendientes, no podrás editarla.`,
          link: `/publicaciones/${post.idPost}`,
          read: false,
        });
      } catch (notificationError) {
        console.error(
          "Error al crear notificación para el autor:",
          notificationError
        );
      }
    }

    // Comprobar si esta denuncia hizo que la publicación
    // alcanzara el mínimo de cuatro denunciantes diferentes.
    const alcanzaElMinimo =
      cantidadDenunciantesAnterior + 1 >= MIN_DENUNCIAS;

    // Notificar a los moderadores si se alcanza el mínimo
    // por primera vez o si comienza una nueva revisión.
    const debeNotificarModeradores =
      alcanzaElMinimo &&
      (
        cantidadDenunciantesAnterior < MIN_DENUNCIAS ||
        !habiaDenunciasPendientes
      );

    if (debeNotificarModeradores) {
      try {
        const moderadores = await User.findAll({
          where: {
            role: "moderator",
            active: true,
          },
          attributes: ["idUser"],
        });

        if (moderadores.length > 0) {
          const notificaciones = moderadores.map(
            (moderador) => ({
              idUser: moderador.idUser,
              title: "Nueva publicación para revisar",
              message: `La publicación "${post.title}" alcanzó cuatro denunciantes diferentes y necesita revisión.`,
              link: "/moderacion",
              read: false,
            })
          );

          await Notification.bulkCreate(notificaciones);
        }
      } catch (notificationError) {
        console.error(
          "Error al notificar a los moderadores:",
          notificationError
        );
      }
    }

    return res.redirect(`/publicaciones/${idPost}`);
  } catch (error) {
    console.error("Error al crear la denuncia:", error);

    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).send(
        "Ya denunciaste esta publicación."
      );
    }

    return res.status(500).send(
      "Error al enviar la denuncia."
    );
  }
};

// Dar de baja una publicación.
export const darDeBaja = async (req, res) => {
  try {
    const { idPost } = req.params;

    const post = await Post.findByPk(idPost);

    if (!post) {
      return res.status(404).send(
        "Publicación no encontrada."
      );
    }

    if (!post.active) {
      return res.status(400).send(
        "Esta publicación ya fue dada de baja."
      );
    }

    const todasLasDenuncias = await Report.findAll({
      where: {
        idPost: Number(idPost),
      },
      attributes: ["idUser", "status"],
    });

    const denunciantes = new Set(
      todasLasDenuncias.map((report) =>
        Number(report.idUser)
      )
    );

    const tieneDenunciasPendientes = todasLasDenuncias.some(
      (report) => report.status === "pending"
    );

    if (
      denunciantes.size < MIN_DENUNCIAS ||
      !tieneDenunciasPendientes
    ) {
      return res.status(400).send(
        "La publicación no cumple las condiciones para ser dada de baja."
      );
    }

    const autor = await User.findByPk(post.idUser);

    if (!autor) {
      return res.status(404).send(
        "No se encontró al autor."
      );
    }

    await sequelize.transaction(async (transaction) => {
      await post.update(
        { active: false },
        { transaction }
      );

      await Report.update(
        { status: "accepted" },
        {
          where: {
            idPost: Number(idPost),
            status: "pending",
          },
          transaction,
        }
      );

      const publicacionesDadasDeBaja = await Post.count({
        where: {
          idUser: autor.idUser,
          active: false,
        },
        transaction,
      });

      if (publicacionesDadasDeBaja >= 3) {
        await autor.update(
          { active: false },
          { transaction }
        );
      }

      await Notification.create(
        {
          idUser: autor.idUser,
          title: "Publicación dada de baja",
          message: `Tu publicación "${post.title}" fue dada de baja por incumplir las normas de la comunidad.`,
          link: `/publicaciones/${post.idPost}`,
          read: false,
        },
        { transaction }
      );
    });

    return res.redirect("/moderacion");
  } catch (error) {
    console.error(
      "Error al dar de baja la publicación:",
      error
    );

    return res.status(500).send(
      "Error al dar de baja la publicación."
    );
  }
};

// Desestimar UNA denuncia individual.
export const desestimar = async (req, res) => {
  try {
    const { idPost, idReport } = req.params;

    const denuncia = await Report.findOne({
      where: {
        idReport: Number(idReport),
        idPost: Number(idPost),
        status: "pending",
      },
    });

    if (!denuncia) {
      return res.status(404).send(
        "La denuncia no existe o ya fue resuelta."
      );
    }

    const post = await Post.findByPk(idPost);

    if (!post) {
      return res.status(404).send(
        "Publicación no encontrada."
      );
    }

    if (!post.active) {
      return res.status(400).send(
        "La publicación ya fue dada de baja."
      );
    }

    await sequelize.transaction(async (transaction) => {
      await denuncia.update(
        { status: "rejected" },
        { transaction }
      );
    });

    return res.redirect("/moderacion");
  } catch (error) {
    console.error(
      "Error al desestimar la denuncia:",
      error
    );

    return res.status(500).send(
      "Error al desestimar la denuncia."
    );
  }
};
