import {
  Report,
  Post,
  Photo,
  User,
  Notification,
} from "../models/index.js";

import sequelize from "../db/config.js";

const MIN_DENUNCIAS = 4;

const MOTIVOS_PERMITIDOS = [
  "Contenido inapropiado",
  "Acoso o violencia",
  "Spam o publicidad",
  "Suplantación de identidad",
  "Otro",
];

const obtenerTexto = (valor) =>
  typeof valor === "string" ? valor.trim() : "";

// Obtiene las fotografías que tienen cuatro denunciantes distintos
// y cuyas denuncias todavía están pendientes.
const obtenerFotosConDenunciasSuficientes = (post) => {
  const fotos = post.Photos || [];

  return fotos.filter((foto) => {
    const denunciantes = new Set(
      (foto.Reports || [])
        .filter((report) => report.status === "pending")
        .map((report) => Number(report.idUser))
    );

    return denunciantes.size >= MIN_DENUNCIAS;
  });
};

// PANEL DE MODERACIÓN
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
          model: Photo,
          as: "Photos",
          include: [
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
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const publicacionesDenunciadas = posts
      .map((post) => {
        const data = post.toJSON();

        const fotosConDenuncias = obtenerFotosConDenunciasSuficientes(data)
          .map((foto) => {
            const reportesPendientes = (foto.Reports || []).filter(
              (report) => report.status === "pending"
            );

            // Preparar la imagen para que la vista de moderación pueda mostrarla.
            const imagen = foto.photo
              ? `data:image/jpeg;base64,${Buffer.from(foto.photo).toString("base64")}`
              : null;

            return {
              ...foto,
              imageSrc: imagen,
              Reports: reportesPendientes,
              cantidadDenunciantes: new Set(
                reportesPendientes.map((report) => Number(report.idUser))
              ).size,
            };
          })
          .filter((foto) => foto.Reports.length > 0);

        const cantidadDenunciantes = Math.max(
          0,
          ...fotosConDenuncias.map((foto) => foto.cantidadDenunciantes)
        );

        return {
          ...data,
          Photos: fotosConDenuncias,
          cantidadDenunciantes,
        };
      })
      .filter(
        (post) =>
          post.active &&
          post.Photos.length > 0
      );

    return res.render("moderation/index", {
      posts: publicacionesDenunciadas,
    });
  } catch (error) {
    console.error("Error al cargar las publicaciones denunciadas:", error);

    return res.status(500).send(
      "Error al cargar las denuncias."
    );
  }
};

// CREAR DENUNCIA DE UNA FOTOGRAFÍA
export const crear = async (req, res) => {
  const { idPost, idPhoto } = req.params;

  try {
    const idUser = Number(req.session.user.idUser);
    const reason = obtenerTexto(req.body.reason);
    const description = obtenerTexto(req.body.description);

    if (!MOTIVOS_PERMITIDOS.includes(reason)) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    if (description.length > 1000) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Comprobar que la fotografía pertenece a esa publicación
    // y obtener también al autor de la publicación.
    const foto = await Photo.findOne({
      where: {
        idPhoto: Number(idPhoto),
        idPost: Number(idPost),
      },
      include: [
        {
          model: Post,
          as: "Post",
          include: [
            {
              model: User,
              as: "Author",
              attributes: ["idUser", "userName", "fullName"],
            },
          ],
        },
      ],
    });

    if (!foto || !foto.Post || !foto.Post.active) {
      return res.status(404).send(
        "Fotografía o publicación no encontrada."
      );
    }

    const post = foto.Post;
    const autor = post.Author;

    // No permitir denunciar publicaciones propias.
    if (Number(post.idUser) === idUser) {
      return res.status(403).send(
        "No podés denunciar tu propia publicación."
      );
    }

    // Evitar denuncias duplicadas del mismo usuario sobre la misma foto.
    const denunciaExistente = await Report.findOne({
      where: {
        idPhoto: Number(idPhoto),
        idUser,
      },
    });

    if (denunciaExistente) {
      return res.redirect(`/publicaciones/${idPost}`);
    }

    // Contar denunciantes anteriores con denuncias pendientes.
    const denunciasAnteriores = await Report.findAll({
      where: {
        idPhoto: Number(idPhoto),
        status: "pending",
      },
      attributes: ["idUser"],
    });

    const denunciantesAnteriores = new Set(
      denunciasAnteriores.map((report) => Number(report.idUser))
    );

    const cantidadAnterior = denunciantesAnteriores.size;

    await Report.create({
      idPost: Number(idPost),
      idPhoto: Number(idPhoto),
      idUser,
      reason,
      description: description || null,
      status: "pending",
    });

    // Notificar al autor de la publicación.
    try {
      await Notification.create({
        idUser: post.idUser,
        idActor: idUser,
        type: "report",
        title: "Una imagen de tu publicación recibió una denuncia",
        message: `@${req.session.user.userName} denunció una fotografía de tu publicación "${post.title}".`,
        link: `/publicaciones/${post.idPost}`,
        read: false,
      });
    } catch (notificationError) {
      console.error(
        "Error al crear notificación para el autor:",
        notificationError
      );
    }

    // Avisar a moderación cuando la fotografía alcanza cuatro denunciantes.
    const alcanzaElMinimo =
      cantidadAnterior < MIN_DENUNCIAS &&
      cantidadAnterior + 1 >= MIN_DENUNCIAS;

    if (alcanzaElMinimo) {
      try {
        const moderadores = await User.findAll({
          where: {
            role: "moderator",
            active: true,
          },
          attributes: ["idUser"],
        });

        if (moderadores.length > 0) {
          await Notification.bulkCreate(
            moderadores.map((moderador) => ({
              idUser: moderador.idUser,

              // La persona relacionada es el dueño de la cuenta denunciada.
              idActor: post.idUser,

              type: "moderation",
              title: "Cuenta pendiente de moderación",
              message: `La cuenta @${autor?.userName || "usuario"} recibió suficientes denuncias en una de sus publicaciones y requiere revisión.`,
              link: `/publicaciones/${post.idPost}`,
              read: false,
            }))
          );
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
      return res.redirect(`/publicaciones/${idPost}`);
    }

    return res.status(500).send(
      "Error al enviar la denuncia."
    );
  }
};
// DAR DE BAJA UNA PUBLICACIÓN
export const darDeBaja = async (req, res) => {
  try {
    const { idPost } = req.params;
    const idModerador = Number(req.session.user.idUser);

    const post = await Post.findByPk(idPost, {
      include: [
        {
          model: Photo,
          as: "Photos",
          include: [
            {
              model: Report,
              as: "Reports",
            },
          ],
        },
      ],
    });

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

    const fotosConDenuncias = obtenerFotosConDenunciasSuficientes(
      post.toJSON()
    );

    if (fotosConDenuncias.length === 0) {
      return res.status(400).send(
        "Ninguna fotografía de esta publicación cumple las condiciones para ser revisada."
      );
    }

    const autor = await User.findByPk(post.idUser);

    if (!autor) {
      return res.status(404).send(
        "No se encontró al autor."
      );
    }

    // Guardar los IDs de las fotografías que alcanzaron el umbral.
    const idsFotosRevisadas = fotosConDenuncias.map((foto) =>
      Number(foto.idPhoto)
    );

    await sequelize.transaction(async (transaction) => {
      await post.update(
        { active: false },
        { transaction }
      );

      // Solo se aceptan las denuncias de las fotografías que alcanzaron
      // el umbral. No se alteran denuncias de otras fotografías del post.
      await Report.update(
        { status: "accepted" },
        {
          where: {
            idPost: Number(idPost),
            idPhoto: idsFotosRevisadas,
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
          idActor: idModerador,
          type: "post_removed",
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
    console.error("Error al dar de baja la publicación:", error);

    return res.status(500).send(
      "Error al dar de baja la publicación."
    );
  }
};

// DESESTIMAR UNA DENUNCIA INDIVIDUAL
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
    console.error("Error al desestimar la denuncia:", error);

    return res.status(500).send(
      "Error al desestimar la denuncia."
    );
  }
};