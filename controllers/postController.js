import sharp from "sharp";
import { createHash } from "node:crypto";

import {
  Post,
  Photo,
  Tag,
  Comment,
  CommentReport,
  User,
  Rating,
  Report,
  Follower,
  Collection,
  Interest,
} from "../models/index.js";

// Mostrar formulario de creación
export const getCrear = (req, res) => {
  res.render("posts/create");
};

// Validar y convertir una imagen Base64 en Buffer
const convertirImagen = (base64) => {
  if (typeof base64 !== "string" || !base64.trim()) {
    return null;
  }

  const coincidencia = base64.match(
    /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/
  );

  if (!coincidencia) {
    return null;
  }

  const contenido = coincidencia[2];

  if (
    contenido.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      contenido
    )
  ) {
    return null;
  }

  const buffer = Buffer.from(contenido, "base64");

  if (!buffer.length) {
    return null;
  }

  return buffer;
};

// Caché en memoria para evitar procesar repetidamente las mismas fotografías.
const CACHE_IMAGEN_MAX_BYTES = 50 * 1024 * 1024;
const CACHE_IMAGEN_MAX_ENTRADAS = 100;
const cacheImagenes = new Map();
let cacheImagenesBytes = 0;

const obtenerImagenCacheada = async (clave, generar) => {
  if (cacheImagenes.has(clave)) {
    const entrada = cacheImagenes.get(clave);
    // Actualizar el orden de uso para mantener una caché LRU.
    cacheImagenes.delete(clave);
    cacheImagenes.set(clave, entrada);
    return entrada.promesa;
  }

  const entrada = { promesa: null, bytes: 0 };
  entrada.promesa = generar()
    .then((resultado) => {
      entrada.bytes = Buffer.byteLength(resultado, "utf8");
      cacheImagenesBytes += entrada.bytes;

      while (
        cacheImagenes.size > CACHE_IMAGEN_MAX_ENTRADAS ||
        cacheImagenesBytes > CACHE_IMAGEN_MAX_BYTES
      ) {
        const primeraClave = cacheImagenes.keys().next().value;
        if (primeraClave === undefined) break;

        const primeraEntrada = cacheImagenes.get(primeraClave);
        cacheImagenesBytes -= primeraEntrada.bytes || 0;
        cacheImagenes.delete(primeraClave);
      }

      return resultado;
    })
    .catch((error) => {
      if (cacheImagenes.get(clave) === entrada) {
        cacheImagenes.delete(clave);
      }
      throw error;
    });

  cacheImagenes.set(clave, entrada);
  return entrada.promesa;
};

// Preparar la imagen y agregar marca de agua si tiene copyright.
// La clave incluye el contenido original y el texto de la firma para invalidar
// automáticamente la caché si cambia la fotografía o su marca de agua.
const generarImagenSrc = async (photo, userName) => {
  if (!photo.photo) {
    return null;
  }

  const imagenOriginal = Buffer.from(photo.photo);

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

  const hash = createHash("sha256");
  hash.update(imagenOriginal);
  hash.update(photo.copyright ? "copyright:true" : "copyright:false");
  hash.update(photo.copyright ? firma : "");
  const clave = hash.digest("hex");

  return obtenerImagenCacheada(clave, async () => {
    if (!photo.copyright) {
      return `data:image/jpeg;base64,${imagenOriginal.toString("base64")}`;
    }

    const metadata = await sharp(imagenOriginal).metadata();
    const ancho = metadata.width || 800;
    const alto = metadata.height || 600;

    const tamanioFuente = Math.max(18, Math.round(ancho * 0.035));
    const margen = Math.round(tamanioFuente * 0.8);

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
        >${firma}</text>
      </svg>
    `);

    const imagenConMarca = await sharp(imagenOriginal)
      .composite([{ input: marcaSvg, gravity: "centre" }])
      .jpeg({ quality: 90 })
      .toBuffer();

    return `data:image/jpeg;base64,${imagenConMarca.toString("base64")}`;
  });
};

// Crear publicación
export const postCrear = async (req, res) => {
  const { titulo, descripcion, etiquetas, imagenesBase64 } = req.body;

  const tituloLimpio = typeof titulo === "string" ? titulo.trim() : "";

  if (!tituloLimpio) {
    return res.status(400).render("posts/create", {
      error: "El título es obligatorio.",
    });
  }

  if (tituloLimpio.length > 255) {
    return res.status(400).render("posts/create", {
      error: "El título no puede superar los 255 caracteres.",
    });
  }

  const imagenesRecibidas = Array.isArray(imagenesBase64)
    ? imagenesBase64
    : imagenesBase64
      ? [imagenesBase64]
      : [];

  if (imagenesRecibidas.length === 0) {
    return res.status(400).render("posts/create", {
      error: "Debés subir al menos una imagen.",
    });
  }

  if (imagenesRecibidas.length > 10) {
    return res.status(400).render("posts/create", {
      error: "Podés subir un máximo de 10 imágenes por publicación.",
    });
  }

  const licenciasRecibidas = Array.isArray(req.body.copyright)
    ? req.body.copyright
    : req.body.copyright
      ? [req.body.copyright]
      : [];

  if (
    licenciasRecibidas.length !== imagenesRecibidas.length ||
    licenciasRecibidas.some(
      (licencia) => licencia !== "true" && licencia !== "false"
    )
  ) {
    return res.status(400).render("posts/create", {
      error: "Debés seleccionar una licencia válida para cada fotografía.",
    });
  }

  // Recibir una firma por cada fotografía.
  const firmasRecibidas = Array.isArray(req.body.watermarkText)
    ? req.body.watermarkText
    : req.body.watermarkText
      ? [req.body.watermarkText]
      : [];

  if (
    firmasRecibidas.length !== imagenesRecibidas.length ||
    firmasRecibidas.some(
      (firma, i) =>
        licenciasRecibidas[i] === "true" &&
        (typeof firma !== "string" ||
          !firma.trim() ||
          firma.trim().length > 200)
    )
  ) {
    return res.status(400).render("posts/create", {
      error: "Cada fotografía con copyright debe tener una firma válida.",
    });
  }

  const imagenes = imagenesRecibidas.map(convertirImagen);

  if (imagenes.some((imagen) => imagen === null)) {
    return res.status(400).render("posts/create", {
      error: "Una o más imágenes no son válidas. Volvé a seleccionarlas.",
    });
  }

  const tamanioMaximo = 5 * 1024 * 1024;

  if (imagenes.some((imagen) => imagen.length > tamanioMaximo)) {
    return res.status(400).render("posts/create", {
      error: "Cada imagen debe pesar como máximo 5 MB.",
    });
  }

  const transaction = await Post.sequelize.transaction();

  try {
    const post = await Post.create(
      {
        title: tituloLimpio,
        description:
          typeof descripcion === "string" ? descripcion.trim() : null,
        idUser: req.session.user.idUser,
        active: true,
      },
      { transaction }
    );

    // Guardar cada imagen con su licencia y firma correspondiente.
    for (let i = 0; i < imagenes.length; i++) {
      await Photo.create(
        {
          idPost: post.idPost,
          photo: imagenes[i],
          copyright: licenciasRecibidas[i] === "true",
          watermarkText:
            licenciasRecibidas[i] === "true"
              ? firmasRecibidas[i].trim()
              : null,
          commentsActive: true,
        },
        { transaction }
      );
    }

    // Procesar etiquetas.
    if (typeof etiquetas === "string" && etiquetas.trim()) {
      const tags = [
        ...new Set(
          etiquetas
            .split(",")
            .map((tag) => tag.trim().toLowerCase())
            .filter((tag) => tag.length > 0)
        ),
      ];

      for (const tagName of tags) {
        const [tag] = await Tag.findOrCreate({
          where: { nameTag: tagName },
          transaction,
        });

        await post.addTag(tag, { transaction });
      }
    }

    await transaction.commit();

    return res.redirect("/descubrir");
  } catch (err) {
    await transaction.rollback();

    console.error("Error al crear publicación:", err);

    return res.status(500).render("posts/create", {
      error: "Ocurrió un error al crear la publicación. Intentá nuevamente.",
    });
  }
};
// Mostrar una publicación
export const show = async (req, res) => {
  const { id } = req.params;

  try {
    const post = await Post.findByPk(id, {
      include: [
        {
          model: Photo,
          as: "Photos",
          include: [
            {
              model: Comment,
              as: "Comments",
              include: [
                {
                  model: User,
                  as: "Author",
                  attributes: ["idUser", "userName"],
                },
                {
                  model: CommentReport,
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
            {
              model: Rating,
              as: "Ratings",
            },
            {
              model: Report,
              as: "Reports",
              attributes: ["idReport", "idPhoto", "idUser", "status"],
            },
          ],
        },
        {
          model: Tag,
          as: "Tags",
        },
        {
          model: User,
          as: "Author",
          attributes: ["idUser", "userName", "fullName"],
        },
      ],
    });

    if (!post) {
      return res.status(404).send("Publicación no encontrada.");
    }

    const esModerador = req.session.user?.role === "moderator";

    if (!post.active && !esModerador) {
      return res.status(404).send("Publicación no encontrada.");
    }

    // Cualquier denuncia pendiente de una fotografía bloquea la publicación.
    const tieneDenunciaPendiente = await Report.findOne({
      where: {
        idPost: post.idPost,
        status: "pending",
      },
    });

    const esPropietario =
      req.session.user &&
      Number(post.idUser) === Number(req.session.user.idUser);

    const puedeEditar =
      !!esPropietario && post.active && !tieneDenunciaPendiente;

    let yaDenuncio = false;

    let yaManifestoInteres = false;

    if (req.session.user && !esPropietario && post.Photos?.length > 0) {
      const interesExistente = await Interest.findOne({
        where: {
          idPhoto: post.Photos[0].idPhoto,
          idUser: req.session.user.idUser,
        },
      });

      yaManifestoInteres = !!interesExistente;
    }

    let yaLoSigo = false;
    let puedeSeguir = false;

    if (req.session.user && !esPropietario) {
      const relacion = await Follower.findOne({
        where: {
          followerId: req.session.user.idUser,
          followeeId: post.idUser,
        },
      });

      yaLoSigo = !!relacion;
      puedeSeguir = true;
    }

    let collections = [];

    if (req.session.user) {
      collections = await Collection.findAll({
        where: {
          idUser: req.session.user.idUser,
        },
        attributes: ["idCollection", "name"],
        order: [["createdAt", "DESC"]],
      });
    }

    const postData = post.toJSON();

    if (!req.session.user) {
      postData.Photos = (postData.Photos || []).filter(
        (photo) => !photo.copyright
      );
    }

    // Preparar imágenes para la galería.
    postData.Photos = await Promise.all(
      postData.Photos.map(async (photo) => ({
        ...photo,
        imageSrc: await generarImagenSrc(
          photo,
          postData.Author?.userName
        ),
      }))
    );

    const fotos = postData.Photos
      .map((photo) => photo.imageSrc)
      .filter((foto) => foto !== null);

    // Identificadores de fotografías en el mismo orden que la galería.
    const fotoIds = postData.Photos.map((photo) => photo.idPhoto);

    // Determinar qué fotografías denunció el usuario actual.
    const fotosDenunciadasArray = postData.Photos.map((photo) => {
      if (!req.session.user || esPropietario) {
        return false;
      }

      return (photo.Reports || []).some(
        (report) =>
          Number(report.idUser) === Number(req.session.user.idUser)
      );
    });

    // Compatibilidad con la vista anterior.
    yaDenuncio =
      fotosDenunciadasArray.length > 0
        ? fotosDenunciadasArray[0]
        : false;

    return res.render("posts/show", {
      post: postData,
      fotos: JSON.stringify(fotos),
      fotoIds: JSON.stringify(fotoIds),
      fotosDenunciadas: JSON.stringify(fotosDenunciadasArray),
      puedeEditar,
      yaLoSigo,
      puedeSeguir,
      yaDenuncio,
      yaManifestoInteres,
      tieneDenunciaPendiente: !!tieneDenunciaPendiente,
      collections,
    });
  } catch (err) {
    console.error("Error al mostrar publicación:", err);
    return res.status(500).send("Error del servidor: " + err.message);
  }
};

// Listar publicaciones activas
export const index = async (req, res) => {
  try {
    const posts = await Post.findAll({
      where: { active: true },
      include: [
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
          model: Tag,
          as: "Tags",
        },
        {
          model: User,
          as: "Author",
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const denunciasPendientes = await Report.findAll({
      where: {
        status: "pending",
      },
      attributes: ["idPost"],
    });

    const publicacionesEnRevision = new Set(
      denunciasPendientes.map((report) => Number(report.idPost))
    );

    const postsConImagenes = await Promise.all(
      posts.map(async (post) => {
        const data = post.toJSON();

        data.Photos = data.Photos || [];

        if (!req.session.user) {
          data.Photos = data.Photos.filter(
            (photo) => !photo.copyright
          );
        }

        let totalRatings = 0;
        let sumaRatings = 0;

        data.Photos.forEach((photo) => {
          const ratings = photo.Ratings || [];

          totalRatings += ratings.length;

          sumaRatings += ratings.reduce(
            (sum, rating) => sum + Number(rating.score),
            0
          );
        });

        data.promedioRating =
          totalRatings > 0
            ? (sumaRatings / totalRatings).toFixed(1)
            : null;

        data.cantidadValoraciones = totalRatings;

        data.enRevision = publicacionesEnRevision.has(
          Number(data.idPost)
        );

        data.Photos = await Promise.all(
          data.Photos.map(async (photo) => ({
            ...photo,
            imageSrc: await generarImagenSrc(
              photo,
              data.Author?.userName
            ),
          }))
        );

        return data;
      })
    );

    return res.render("posts/index", {
      title: "Publicaciones",
      posts: postsConImagenes,
    });
  } catch (err) {
    console.error("Error al cargar las publicaciones:", err);

    return res.render("posts/index", {
      title: "Publicaciones",
      posts: [],
    });
  }
};
// Mostrar formulario de edición
export const getEditar = async (req, res) => {
  try {
    const post = await Post.findOne({
      where: {
        idPost: req.params.id,
        active: true,
      },
      include: [
        { model: Photo, as: "Photos" },
        { model: Tag, as: "Tags" },
      ],
    });

    if (!post) {
      return res.redirect("/descubrir");
    }

    if (Number(post.idUser) !== Number(req.session.user.idUser)) {
      return res.status(403).send("No autorizado");
    }

    const tieneDenunciaPendiente = await Report.findOne({
      where: {
        idPost: post.idPost,
        status: "pending",
      },
    });

    if (tieneDenunciaPendiente) {
      return res
        .status(403)
        .send(
          "Esta publicación está bajo revisión por una denuncia. No podés editarla hasta que moderación resuelva el caso."
        );
    }

    const postData = post.toJSON();

    postData.description = postData.description
      ? postData.description.replace(/<div><\/div>/g, "")
      : "";

    postData.Photos = postData.Photos.map((photo) => ({
      ...photo,
      imageSrc: photo.photo
        ? `data:image/jpeg;base64,${Buffer.from(photo.photo).toString("base64")}`
        : null,
    }));

    const tagsString = postData.Tags.map((tag) => tag.nameTag).join(", ");

    return res.render("posts/edit", {
      title: "Editar Publicación",
      post: postData,
      tagsString,
    });
  } catch (err) {
    console.error("Error al cargar formulario de edición:", err);
    return res.redirect("/descubrir");
  }
};

// Procesar edición
export const postEditar = async (req, res) => {
  const { titulo, descripcion, etiquetas } = req.body;

  const tituloLimpio = typeof titulo === "string" ? titulo.trim() : "";

  if (!tituloLimpio) {
    return res.status(400).send("El título es obligatorio.");
  }

  if (tituloLimpio.length > 255) {
    return res
      .status(400)
      .send("El título no puede superar los 255 caracteres.");
  }

  const descripcionLimpia =
    typeof descripcion === "string"
      ? descripcion.replace(/<[^>]*>/g, "").trim()
      : null;

  try {
    const post = await Post.findOne({
      where: {
        idPost: req.params.id,
        active: true,
      },
    });

    if (!post) {
      return res.redirect("/descubrir");
    }

    if (Number(post.idUser) !== Number(req.session.user.idUser)) {
      return res.status(403).send("No autorizado");
    }

    const tieneDenunciaPendiente = await Report.findOne({
      where: {
        idPost: post.idPost,
        status: "pending",
      },
    });

    if (tieneDenunciaPendiente) {
      return res
        .status(403)
        .send(
          "No podés modificar una publicación que está bajo revisión por una denuncia."
        );
    }

    await post.update({
      title: tituloLimpio,
      description: descripcionLimpia,
    });

    if (etiquetas !== undefined) {
      await post.setTags([]);

      const tags = [
        ...new Set(
          etiquetas
            .split(",")
            .map((tag) => tag.trim().toLowerCase())
            .filter((tag) => tag)
        ),
      ];

      for (const tagName of tags) {
        const [tag] = await Tag.findOrCreate({
          where: { nameTag: tagName },
        });

        await post.addTag(tag);
      }
    }

    return res.redirect("/descubrir");
  } catch (err) {
    console.error("Error al editar publicación:", err);
    return res.redirect("/descubrir");
  }
};

// Eliminar publicación
export const eliminar = async (req, res) => {
  try {
    const post = await Post.findOne({
      where: {
        idPost: req.params.id,
        active: true,
      },
    });

    if (!post) {
      return res.redirect("/descubrir");
    }

    if (Number(post.idUser) !== Number(req.session.user.idUser)) {
      return res.status(403).send("No autorizado");
    }

    const tieneDenunciaPendiente = await Report.findOne({
      where: { idPost: post.idPost, status: "pending" },
    });

    if (tieneDenunciaPendiente) {
      return res
        .status(403)
        .send("No podés eliminar una publicación bajo revisión.");
    }

    await Photo.destroy({
      where: { idPost: post.idPost },
    });

    await post.setTags([]);

    await post.destroy();

    return res.redirect("/descubrir");
  } catch (err) {
    console.error("Error al eliminar publicación:", err);
    return res.redirect("/descubrir");
  }
};