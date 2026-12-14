
import {
  User,
  Post,
  Photo,
  Rating,
  Report,
  Tag,
} from "../models/index.js";

import sequelize from "../db/config.js";

// Prepara las publicaciones, imágenes y valoraciones.
const prepararPublicaciones = async (posts) => {
  const denunciasPendientes = await Report.findAll({
    where: {
      status: "pending",
    },
    attributes: ["idPost"],
  });

  const publicacionesEnRevision = new Set(
    denunciasPendientes.map((report) => Number(report.idPost))
  );

  return posts.map((post) => {
    const data = post.toJSON();

    let sumaRatings = 0;
    let cantidadRatings = 0;

    data.Photos = data.Photos || [];
    data.Tags = data.Tags || [];

    data.Photos.forEach((foto) => {
      const valoraciones = foto.Ratings || [];

      valoraciones.forEach((rating) => {
        const puntaje = Number(rating.score);

        if (Number.isFinite(puntaje)) {
          sumaRatings += puntaje;
          cantidadRatings++;
        }
      });
    });

    data.promedioRating =
      cantidadRatings > 0
        ? (sumaRatings / cantidadRatings).toFixed(1)
        : null;

    data.cantidadValoraciones = cantidadRatings;

    data.enRevision = publicacionesEnRevision.has(
      Number(data.idPost)
    );

    data.portada =
      data.Photos.length > 0 && data.Photos[0].photo
        ? `data:image/jpeg;base64,${Buffer.from(
            data.Photos[0].photo
          ).toString("base64")}`
        : null;

    return data;
  });
};

// Relaciones necesarias para traer las publicaciones.
const incluirDatos = () => [
  {
    model: Photo,
    as: "Photos",
    include: [
      {
        model: Rating,
        as: "Ratings",
      },
    ],
  },
  {
    model: User,
    as: "Author",
  },
  {
    model: Tag,
    as: "Tags",
  },
];

// Página principal.
export const index = async (req, res) => {
  try {
    let posts = [];

    // Solamente publicaciones activas.
    const filtroActivas = {
      active: true,
    };

    // Visitantes sin sesión.
    if (!req.session.user) {
      posts = await Post.findAll({
        where: filtroActivas,
        include: incluirDatos(),
        order: sequelize.literal("RANDOM()"),
        limit: 12,
      });

      return res.render("index", {
        posts: await prepararPublicaciones(posts),
        feed: false,
        siguePersonas: false,
      });
    }

    // Obtener las personas que sigue el usuario.
    const usuario = await User.findByPk(
      req.session.user.idUser,
      {
        include: [
          {
            model: User,
            as: "Following",
          },
        ],
      }
    );

    const idsSeguidos = usuario
      ? usuario.Following.map((u) => u.idUser)
      : [];

    if (idsSeguidos.length > 0) {
      // Feed de publicaciones activas de personas seguidas.
      posts = await Post.findAll({
        where: {
          ...filtroActivas,
          idUser: idsSeguidos,
        },
        include: incluirDatos(),
        order: [["createdAt", "DESC"]],
      });
    } else {
      // Explorar publicaciones activas aleatorias.
      posts = await Post.findAll({
        where: filtroActivas,
        include: incluirDatos(),
        order: sequelize.literal("RANDOM()"),
        limit: 12,
      });
    }

    res.render("index", {
      posts: await prepararPublicaciones(posts),
      feed: true,
      siguePersonas: idsSeguidos.length > 0,
    });

  } catch (err) {
    console.error("Error al cargar el inicio:", err);
    res.status(500).send("Error al cargar las publicaciones");
  }
};
