
import {
  User,
  Post,
  Photo,
  Rating,
  Report,
  Tag,
} from "../models/index.js";

import sequelize from "../db/config.js";

const CANTIDAD_PUBLICACIONES = 12;
const MAX_DESTACADAS = 8;
const MIN_VALORACIONES = 3;

// Mezcla publicaciones aleatoriamente.
const mezclar = (array) => {
  const resultado = [...array];

  for (let i = resultado.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [resultado[i], resultado[j]] = [resultado[j], resultado[i]];
  }

  return resultado;
};

// Relaciones compartidas por las tres secciones.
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

// Prepara los datos que necesita la vista.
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
      (foto.Ratings || []).forEach((rating) => {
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

// Obtiene todas las publicaciones activas.
const obtenerPublicacionesActivas = async (where = {}) => {
  return Post.findAll({
    where: {
      active: true,
      ...where,
    },
    include: incluirDatos(),
  });
};

// HOME: publicaciones generales, priorizando las mejor valoradas.
export const index = async (req, res) => {
  try {
    const posts = await obtenerPublicacionesActivas();
    const preparadas = await prepararPublicaciones(posts);

    const destacadas = preparadas
      .filter(
        (post) =>
          post.cantidadValoraciones >= MIN_VALORACIONES
      )
      .sort((a, b) => {
        const diferencia =
          Number(b.promedioRating) - Number(a.promedioRating);

        if (diferencia !== 0) {
          return diferencia;
        }

        return (
          b.cantidadValoraciones - a.cantidadValoraciones
        );
      });

    const seleccionadas = destacadas.slice(0, MAX_DESTACADAS);

    const idsSeleccionados = new Set(
      seleccionadas.map((post) => Number(post.idPost))
    );

    const restantes = preparadas.filter(
      (post) => !idsSeleccionados.has(Number(post.idPost))
    );

    const cantidadRestante =
      CANTIDAD_PUBLICACIONES - seleccionadas.length;

    const aleatorias = mezclar(restantes).slice(
      0,
      cantidadRestante
    );

    const publicacionesFinales = mezclar([
      ...seleccionadas,
      ...aleatorias,
    ]);

    return res.render("index", {
      posts: publicacionesFinales,
      feed: false,
      siguePersonas: false,
      descubrir: false,
    });

  } catch (err) {
    console.error("Error al cargar Home:", err);
    return res.status(500).send("Error al cargar las publicaciones");
  }
};

// MI FEED: publicaciones de las personas que sigue el usuario.
export const feed = async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect("/login");
    }

    const usuario = await User.findByPk(
      req.session.user.idUser,
      {
        include: [
          {
            model: User,
            as: "Following",
            attributes: ["idUser"],
          },
        ],
      }
    );

    if (!usuario) {
      return res.redirect("/login");
    }

    const idsSeguidos = usuario.Following.map(
      (persona) => persona.idUser
    );

    if (idsSeguidos.length === 0) {
      return res.render("index", {
        posts: [],
        feed: true,
        siguePersonas: false,
        descubrir: false,
      });
    }

    const posts = await obtenerPublicacionesActivas({
      idUser: idsSeguidos,
    });

    posts.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    return res.render("index", {
      posts: await prepararPublicaciones(posts),
      feed: true,
      siguePersonas: true,
      descubrir: false,
    });

  } catch (err) {
    console.error("Error al cargar Mi Feed:", err);
    return res.status(500).send("Error al cargar tu feed");
  }
};

// DESCUBRIR: publicaciones aleatorias de toda la comunidad.
export const descubrir = async (req, res) => {
  try {
    const posts = await Post.findAll({
      where: {
        active: true,
      },
      include: incluirDatos(),
      order: sequelize.literal("RANDOM()"),
      limit: CANTIDAD_PUBLICACIONES,
    });

    return res.render("index", {
      posts: await prepararPublicaciones(posts),
      feed: false,
      siguePersonas: false,
      descubrir: true,
    });

  } catch (err) {
    console.error("Error al cargar Descubrir:", err);
    return res.status(500).send("Error al descubrir publicaciones");
  }
};
