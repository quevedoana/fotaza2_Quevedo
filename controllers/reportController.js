
import {
  Report,
  Post,
  User,
  Notification,
} from "../models/index.js";

import sequelize from "../db/config.js";

const MIN_DENUNCIAS = 4;

// Mostrar publicaciones que alcanzaron el límite de denuncias pendientes.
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
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const publicacionesDenunciadas = posts
      .map((post) => {
        const data = post.toJSON();

        // Contamos únicamente las denuncias pendientes.
        const reportesPendientes = data.Reports.filter(
          (report) => report.status === "pending"
        );

        const denunciantes = [
          ...new Set(
            reportesPendientes.map((report) =>
              Number(report.idUser)
            )
          ),
        ];

        return {
          ...data,
          cantidadDenuncias: reportesPendientes.length,
          cantidadDenunciantes: denunciantes.length,
        };
      })
      .filter(
        (post) =>
          post.active &&
          post.cantidadDenunciantes >= MIN_DENUNCIAS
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
    const idUser = req.session.user.idUser;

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

    if (Number(post.idUser) === Number(idUser)) {
      return res.status(403).send(
        "No podés denunciar tu propia publicación."
      );
    }

    const existingReport = await Report.findOne({
      where: {
        idPost: Number(idPost),
        idUser: Number(idUser),
      },
    });

    if (existingReport) {
      return res.status(409).send(
        "Ya denunciaste esta publicación."
      );
    }

    await Report.create({
      idPost: Number(idPost),
      idUser: Number(idUser),
      reason,
      description,
      status: "pending",
    });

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

    // Contar denunciantes únicos con denuncias pendientes.
    const reportesPendientes = await Report.findAll({
      where: {
        idPost: Number(idPost),
        status: "pending",
      },
      attributes: ["idUser"],
    });

    const denunciantes = new Set(
      reportesPendientes.map((report) =>
        Number(report.idUser)
      )
    );

    if (denunciantes.size < MIN_DENUNCIAS) {
      return res.status(400).send(
        "La publicación todavía no alcanza las cuatro denuncias necesarias."
      );
    }

    const autor = await User.findByPk(post.idUser);

    if (!autor) {
      return res.status(404).send(
        "No se encontró al autor."
      );
    }

    await sequelize.transaction(async (transaction) => {
      // Dar de baja la publicación.
      await post.update(
        { active: false },
        { transaction }
      );

      // Aceptar las denuncias pendientes.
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

      // Contar las publicaciones dadas de baja del autor.
      const publicacionesDadasDeBaja = await Post.count({
        where: {
          idUser: autor.idUser,
          active: false,
        },
        transaction,
      });

      // Desactivar la cuenta al alcanzar tres sanciones.
      if (publicacionesDadasDeBaja >= 3) {
        await autor.update(
          { active: false },
          { transaction }
        );
      }

      // Crear notificación para el autor.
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

// Desestimar las denuncias.
export const desestimar = async (req, res) => {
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
        "La publicación ya fue dada de baja."
      );
    }

    const reportesPendientes = await Report.count({
      where: {
        idPost: Number(idPost),
        status: "pending",
      },
    });

    if (reportesPendientes === 0) {
      return res.status(400).send(
        "No hay denuncias pendientes para desestimar."
      );
    }

    await sequelize.transaction(async (transaction) => {
      await Report.update(
        { status: "rejected" },
        {
          where: {
            idPost: Number(idPost),
            status: "pending",
          },
          transaction,
        }
      );
    });

    return res.redirect("/moderacion");
  } catch (error) {
    console.error(
      "Error al desestimar las denuncias:",
      error
    );

    return res.status(500).send(
      "Error al desestimar las denuncias."
    );
  }
};
