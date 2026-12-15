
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
    /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/,
  );

  if (!coincidencia) {
    return null;
  }

  const contenido = coincidencia[2];

  if (
    contenido.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      contenido,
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

  const imagenes = imagenesRecibidas.map(convertirImagen);

  if (imagenes.some((imagen) => imagen === null)) {
    return res.status(400).render("posts/create", {
      error: "Una o más imágenes no son válidas. Volvé a seleccionarlas.",
    });
  }

  if (imagenes.length > 10) {
    return res.status(400).render("posts/create", {
      error: "Podés subir un máximo de 10 imágenes por publicación.",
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
      { transaction },
    );

    for (const imageBuffer of imagenes) {
      await Photo.create(
        {
          idPost: post.idPost,
          photo: imageBuffer,
          copyright: false,
          commentsActive: true,
        },
        { transaction },
      );
    }

    if (typeof etiquetas === "string" && etiquetas.trim()) {
      const tags = [
        ...new Set(
          etiquetas
            .split(",")
            .map((tag) => tag.trim().toLowerCase())
            .filter((tag) => tag.length > 0),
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

    return res.redirect("/publicaciones");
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

    // Solamente las denuncias pendientes bloquean la edición.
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

    // Comprobar si el usuario actual ya denunció esta publicación.
    let yaDenuncio = false;

    if (req.session.user && !esPropietario) {
      const denunciaExistente = await Report.findOne({
        where: {
          idPost: post.idPost,
          idUser: req.session.user.idUser,
        },
      });

      yaDenuncio = !!denunciaExistente;
    }

    // Comprobar si el usuario sigue al autor.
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

    // Obtener las colecciones del usuario para permitir guardar la publicación.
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

    postData.Photos = postData.Photos.map((photo) => ({
      ...photo,
      imageSrc: photo.photo
        ? `data:image/jpeg;base64,${Buffer.from(photo.photo).toString("base64")}`
        : null,
    }));

    const fotos = postData.Photos.map((photo) => photo.imageSrc).filter(
      (foto) => foto !== null,
    );

    return res.render("posts/show", {
      post: postData,
      fotos: JSON.stringify(fotos),
      puedeEditar,
      yaLoSigo,
      puedeSeguir,
      yaDenuncio,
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
      denunciasPendientes.map((report) => Number(report.idPost)),
    );

    const postsConImagenes = posts.map((post) => {
      const data = post.toJSON();

      let totalRatings = 0;
      let sumaRatings = 0;

      data.Photos.forEach((photo) => {
        const ratings = photo.Ratings || [];

        totalRatings += ratings.length;

        sumaRatings += ratings.reduce(
          (sum, rating) => sum + Number(rating.score),
          0,
        );
      });

      data.promedioRating =
        totalRatings > 0 ? (sumaRatings / totalRatings).toFixed(1) : null;

      data.cantidadValoraciones = totalRatings;

      data.enRevision = publicacionesEnRevision.has(Number(data.idPost));

      data.Photos = data.Photos.map((photo) => ({
        ...photo,
        imageSrc: photo.photo
          ? `data:image/jpeg;base64,${Buffer.from(photo.photo).toString("base64")}`
          : null,
      }));

      return data;
    });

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
      return res.redirect("/publicaciones");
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
          "Esta publicación está bajo revisión por una denuncia. No podés editarla hasta que moderación resuelva el caso.",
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
    return res.redirect("/publicaciones");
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
      return res.redirect("/publicaciones");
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
          "No podés modificar una publicación que está bajo revisión por una denuncia.",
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
            .filter((tag) => tag),
        ),
      ];

      for (const tagName of tags) {
        const [tag] = await Tag.findOrCreate({
          where: { nameTag: tagName },
        });

        await post.addTag(tag);
      }
    }

    return res.redirect("/publicaciones");
  } catch (err) {
    console.error("Error al editar publicación:", err);
    return res.redirect("/publicaciones");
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
      return res.redirect("/publicaciones");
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

    return res.redirect("/publicaciones");
  } catch (err) {
    console.error("Error al eliminar publicación:", err);
    return res.redirect("/publicaciones");
  }
};
