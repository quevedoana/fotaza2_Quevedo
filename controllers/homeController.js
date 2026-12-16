
import sharp from "sharp";

import {
  User,
  Post,
  Photo,
  Rating,
  Report,
  Tag,
} from "../models/index.js";

const CANTIDAD_PUBLICACIONES = 12;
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

// Genera la imagen y agrega marca de agua si tiene copyright.
const generarImagenSrc = async (photo, userName) => {
  if (!photo.photo) {
    return null;
  }

  const imagenOriginal = Buffer.from(photo.photo);

  if (!photo.copyright) {
    return `data:image/jpeg;base64,${imagenOriginal.toString("base64")}`;
  }

  const nombreSeguro = String(userName || "usuario").replace(
    /[&<>"']/g,
    (caracter) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[caracter]
  );

  const firma = String(
    photo.watermarkText || `@${nombreSeguro}`
  ).replace(/[&<>"']/g, (caracter) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&apos;",
    })[caracter]
  );

  const metadata = await sharp(imagenOriginal).metadata();

  const ancho = metadata.width || 800;
  const alto = metadata.height || 600;

  const tamanioFuente = Math.max(18, Math.round(ancho * 0.035));
  const margen = Math.round(tamanioFuente * 0.8);

  const texto = firma;

  const marcaSvg = Buffer.from(`
    <svg width="${ancho}" height="${alto}" xmlns="http://www.w3.org/2000/svg">
      <text
        x="${ancho - margen}"
        y="${alto - margen}"
        text-anchor="end"
        font-family="Arial, sans-serif"
        font-size="${tamanioFuente}"
        font-weight="bold"
        fill="white"
        stroke="rgba(0,0,0,0.75)"
        stroke-width="${Math.max(2, Math.round(tamanioFuente * 0.12))}"
        paint-order="stroke"
      >${texto}</text>
    </svg>
  `);

  const imagenConMarca = await sharp(imagenOriginal)
    .composite([{ input: marcaSvg, gravity: "centre" }])
    .jpeg({ quality: 90 })
    .toBuffer();

  return `data:image/jpeg;base64,${imagenConMarca.toString("base64")}`;
};

// Relaciones compartidas por las secciones.
const incluirDatos = (esUsuarioRegistrado) => [
  {
    model: Photo,
    as: "Photos",
    ...(esUsuarioRegistrado
      ? {}
      : {
          where: {
            copyright: false,
          },
          required: false,
        }),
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

// Prepara los datos que necesitan las vistas.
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

  return Promise.all(
    posts.map(async (post) => {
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

      // Generamos imageSrc para cada fotografía visible.
      data.Photos = await Promise.all(
        data.Photos.map(async (foto) => ({
          ...foto,
          imageSrc: await generarImagenSrc(
            foto,
            data.Author?.userName
          ),
        }))
      );

      // Conservamos portada para la vista de Inicio.
      data.portada =
        data.Photos.length > 0
          ? data.Photos[0].imageSrc
          : null;

      return data;
    })
  );
};

// Obtiene publicaciones activas.
const obtenerPublicacionesActivas = async (
  where = {},
  esUsuarioRegistrado = false
) => {
  return Post.findAll({
    where: {
      active: true,
      ...where,
    },
    include: incluirDatos(esUsuarioRegistrado),
  });
};

// HOME: publicaciones mejor valoradas primero.
export const index = async (req, res) => {
  try {
    const esUsuarioRegistrado = !!req.session.user;

    const posts = await obtenerPublicacionesActivas(
      {},
      esUsuarioRegistrado
    );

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

    const idsDestacadas = new Set(
      destacadas.map((post) => Number(post.idPost))
    );

    const restantes = preparadas.filter(
      (post) => !idsDestacadas.has(Number(post.idPost))
    );

    const cantidadRestante = Math.max(
      0,
      CANTIDAD_PUBLICACIONES - destacadas.length
    );

    const aleatorias = mezclar(restantes).slice(
      0,
      cantidadRestante
    );

    const publicacionesFinales = [
      ...destacadas,
      ...aleatorias,
    ].slice(0, CANTIDAD_PUBLICACIONES);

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

// MI FEED: publicaciones propias y de las personas que sigue el usuario.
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

    const idsAutores = [
      ...usuario.Following.map((persona) => persona.idUser),
      req.session.user.idUser,
    ];

    const idsUnicos = [...new Set(idsAutores)];

    const posts = await obtenerPublicacionesActivas(
      {
        idUser: idsUnicos,
      },
      true
    );

    posts.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    const publicacionesPreparadas =
      await prepararPublicaciones(posts);

    return res.render("posts/index", {
      title: "Mi Feed",
      posts: publicacionesPreparadas,
    });
  } catch (err) {
    console.error("Error al cargar Mi Feed:", err);
    return res.status(500).send("Error al cargar tu feed");
  }
};

// DESCUBRIR: todas las publicaciones activas, más recientes primero.
export const descubrir = async (req, res) => {
  try {
    const esUsuarioRegistrado = !!req.session.user;

    const posts = await obtenerPublicacionesActivas(
      {},
      esUsuarioRegistrado
    );

    posts.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    const publicacionesPreparadas =
      await prepararPublicaciones(posts);

    return res.render("posts/index", {
      title: "Descubrir",
      posts: publicacionesPreparadas,
    });
  } catch (err) {
    console.error("Error al cargar Descubrir:", err);
    return res.status(500).send("Error al descubrir publicaciones");
  }
};
