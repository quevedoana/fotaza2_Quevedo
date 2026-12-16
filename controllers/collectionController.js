
import sharp from "sharp";

import {
  Collection,
  Post,
  Photo,
} from "../models/index.js";

// Generar imagen con marca de agua cuando tiene copyright.
const generarImagenSrc = async (photo, userName) => {
  if (!photo?.photo) {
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

// Mostrar las colecciones del usuario autenticado.
export const index = async (req, res) => {
  try {
    const collections = await Collection.findAll({
      where: {
        idUser: req.session.user.idUser,
      },
      include: [
        {
          model: Post,
          as: "Posts",
          where: { active: true },
          required: false,
          attributes: ["idPost"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return res.render("collections/index", {
      collections,
    });
  } catch (error) {
    console.error("Error al cargar las colecciones:", error);
    return res.status(500).send("Error al cargar las colecciones.");
  }
};

// Mostrar una colección y sus publicaciones.
export const show = async (req, res) => {
  try {
    const { idCollection } = req.params;

    const collection = await Collection.findOne({
      where: {
        idCollection,
        idUser: req.session.user.idUser,
      },
      include: [
        {
          model: Post,
          as: "Posts",
          where: { active: true },
          required: false,
          include: [
            {
              model: Photo,
              as: "Photos",
            },
          ],
        },
      ],
      order: [
        [{ model: Post, as: "Posts" }, "createdAt", "DESC"],
      ],
    });

    if (!collection) {
      return res.status(404).send("Colección no encontrada.");
    }

    const data = collection.toJSON();

    const postsPreparados = await Promise.all(
      (data.Posts || []).map(async (post) => {
        const primeraFoto = post.Photos?.find(
          (photo) => photo.photo
        );

        const portada = primeraFoto
          ? await generarImagenSrc(
              primeraFoto,
              req.session.user.userName
            )
          : null;

        // No enviar los archivos originales a la vista.
        delete post.Photos;

        return {
          ...post,
          portada,
        };
      })
    );

    data.Posts = postsPreparados;

    return res.render("collections/show", {
      collection: data,
    });
  } catch (error) {
    console.error("Error al abrir la colección:", error);
    return res.status(500).send("Error al abrir la colección.");
  }
};

// Crear una colección.
export const crear = async (req, res) => {
  try {
    const name = req.body.name?.trim();

    if (!name || name.length > 50) {
      return res.status(400).send(
        "El nombre debe tener entre 1 y 50 caracteres."
      );
    }

    await Collection.create({
      idUser: req.session.user.idUser,
      name,
    });

    return res.redirect("/colecciones");
  } catch (error) {
    console.error("Error al crear la colección:", error);
    return res.status(500).send("Error al crear la colección.");
  }
};

// Guardar una publicación completa en una colección.
export const agregarPublicacion = async (req, res) => {
  try {
    const { idCollection, idPost } = req.params;
    const idUser = req.session.user.idUser;

    const collection = await Collection.findOne({
      where: {
        idCollection,
        idUser,
      },
    });

    if (!collection) {
      return res.status(404).send("Colección no encontrada.");
    }

    const post = await Post.findOne({
      where: {
        idPost,
        active: true,
      },
    });

    if (!post) {
      return res.status(404).send("Publicación no encontrada.");
    }

    const yaGuardada = await collection.hasPost(post);

    if (!yaGuardada) {
      await collection.addPost(post);
    }

    return res.redirect(`/colecciones/${idCollection}`);
  } catch (error) {
    console.error("Error al guardar la publicación:", error);
    return res.status(500).send("Error al guardar la publicación.");
  }
};

// Quitar una publicación de una colección.
export const quitarPublicacion = async (req, res) => {
  try {
    const { idCollection, idPost } = req.params;
    const idUser = req.session.user.idUser;

    const collection = await Collection.findOne({
      where: {
        idCollection,
        idUser,
      },
    });

    if (!collection) {
      return res.status(404).send("Colección no encontrada.");
    }

    const post = await Post.findByPk(idPost);

    if (post) {
      await collection.removePost(post);
    }

    return res.redirect(`/colecciones/${idCollection}`);
  } catch (error) {
    console.error("Error al quitar la publicación:", error);
    return res.status(500).send("Error al quitar la publicación.");
  }
};

// Eliminar una colección propia.
export const eliminar = async (req, res) => {
  try {
    const { idCollection } = req.params;

    const collection = await Collection.findOne({
      where: {
        idCollection,
        idUser: req.session.user.idUser,
      },
    });

    if (!collection) {
      return res.status(404).send("Colección no encontrada.");
    }

    await collection.destroy();

    return res.redirect("/colecciones");
  } catch (error) {
    console.error("Error al eliminar la colección:", error);
    return res.status(500).send("Error al eliminar la colección.");
  }
};
