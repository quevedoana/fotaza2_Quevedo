
import { Post, User, Tag, Photo } from "../models/index.js";
import { Op } from "sequelize";

export const buscar = async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const autor = typeof req.query.autor === "string" ? req.query.autor.trim() : "";
    const tag = typeof req.query.tag === "string" ? req.query.tag.trim() : "";
    const orden = req.query.orden === "antiguas" ? "antiguas" : "recientes";

    const wherePost = {
      active: true,
    };

    // Búsqueda general por título, descripción, autor o etiqueta.
    if (q) {
      wherePost[Op.or] = [
        {
          title: {
            [Op.iLike]: `%${q}%`,
          },
        },
        {
          description: {
            [Op.iLike]: `%${q}%`,
          },
        },
        {
          "$Author.userName$": {
            [Op.iLike]: `%${q}%`,
          },
        },
        {
          "$Tags.nameTag$": {
            [Op.iLike]: `%${q}%`,
          },
        },
      ];
    }

    const publicaciones = await Post.findAll({
      where: wherePost,

      include: [
        {
          model: User,
          as: "Author",
          attributes: ["idUser", "userName"],
          where: autor
            ? {
                userName: {
                  [Op.iLike]: `%${autor}%`,
                },
              }
            : undefined,
          required: !!autor,
        },

        {
          model: Tag,
          as: "Tags",
          where: tag
            ? {
                nameTag: {
                  [Op.iLike]: `%${tag}%`,
                },
              }
            : undefined,

          // Si se selecciona una etiqueta, solo devuelve
          // publicaciones que tengan esa etiqueta.
          required: !!tag,
        },

        {
          model: Photo,
          as: "Photos",
          attributes: ["idPhoto", "photo", "copyright"],
        },
      ],

      distinct: true,

      order: [
        ["createdAt", orden === "antiguas" ? "ASC" : "DESC"],
      ],
    });

    const publicacionesConImagen = publicaciones.map((post) => {
      const data = post.toJSON();

      data.portada =
        data.Photos && data.Photos.length > 0 && data.Photos[0].photo
          ? `data:image/jpeg;base64,${Buffer.from(
              data.Photos[0].photo
            ).toString("base64")}`
          : null;

      return data;
    });

    return res.render("search/index", {
      publicaciones: publicacionesConImagen,

      filtros: {
        q,
        autor,
        tag,
        orden,
      },
    });

  } catch (err) {
    console.error("Error al buscar publicaciones:", err);
    return res.status(500).send("Ocurrió un error al realizar la búsqueda.");
  }
};
