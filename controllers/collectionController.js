
import {
  Collection,
  Post,
  Photo,
} from "../models/index.js";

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

    data.Posts = (data.Posts || []).map((post) => {
      post.portada = null;

      if (post.Photos && post.Photos.length > 0 && post.Photos[0].photo) {
        post.portada =
          `data:image/jpeg;base64,${Buffer.from(
            post.Photos[0].photo
          ).toString("base64")}`;
      }

      return post;
    });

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
