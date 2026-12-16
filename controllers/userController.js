
import { User, Post, Photo, Follower } from "../models/index.js";

// Mostrar el perfil de un usuario.
export const perfil = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findByPk(id, {
      include: [
        {
          model: Post,
          as: "Posts",
          where: {
            active: true,
          },
          required: false,
          include: [
            {
              model: Photo,
              as: "Photos",
            },
          ],
        },
        {
          model: User,
          as: "Followers",
          attributes: ["idUser", "userName", "fullName"],
          through: {
            attributes: [],
          },
          where: {
            active: true,
          },
          required: false,
        },
        {
          model: User,
          as: "Following",
          attributes: ["idUser", "userName", "fullName"],
          through: {
            attributes: [],
          },
          where: {
            active: true,
          },
          required: false,
        },
      ],
    });

    if (!user) {
      return res.status(404).send("Usuario no encontrado");
    }

    const userData = user.toJSON();

    // Los visitantes anónimos solamente reciben fotografías
    // que no tienen copyright.
    if (!req.session.user) {
      userData.Posts = userData.Posts.map((post) => ({
        ...post,
        Photos: (post.Photos || []).filter(
          (photo) => !photo.copyright
        ),
      }));
    }

    // Generar portada utilizando la primera fotografía visible.
    userData.Posts = userData.Posts.map((post) => ({
      ...post,
      portada:
        post.Photos &&
        post.Photos.length > 0 &&
        post.Photos[0].photo
          ? `data:image/jpeg;base64,${Buffer.from(
              post.Photos[0].photo
            ).toString("base64")}`
          : null,
    }));

    const seguidores = userData.Followers.length;
    const seguidos = userData.Following.length;

    let yaLoSigo = false;

    if (req.session.user) {
      const relacion = await Follower.findOne({
        where: {
          followerId: req.session.user.idUser,
          followeeId: id,
        },
      });

      yaLoSigo = !!relacion;
    }

    return res.render("users/profile", {
      userProfile: userData,
      seguidores,
      seguidos,
      yaLoSigo,
    });
  } catch (err) {
    console.error("Error al cargar el perfil:", err);
    return res.status(500).send("Error al cargar el perfil.");
  }
};

// Mostrar usuarios suspendidos para moderación.
export const usuariosSuspendidos = async (req, res) => {
  try {
    const usuarios = await User.findAll({
      where: {
        active: false,
        role: "user",
      },
      attributes: [
        "idUser",
        "userName",
        "fullName",
        "email",
        "createdAt",
      ],
      include: [
        {
          model: Post,
          as: "Posts",
          where: {
            active: false,
          },
          required: false,
          attributes: [
            "idPost",
            "title",
            "createdAt",
          ],
        },
      ],
      order: [["userName", "ASC"]],
    });

    const usuariosConSanciones = usuarios.map((usuario) => {
      const data = usuario.toJSON();

      return {
        ...data,
        cantidadPublicacionesDadasDeBaja: data.Posts.length,
      };
    });

    return res.render("moderation/suspendedUsers", {
      usuarios: usuariosConSanciones,
    });
  } catch (error) {
    console.error("Error al cargar usuarios suspendidos:", error);
    return res.status(500).send(
      "Error al cargar los usuarios suspendidos."
    );
  }
};

// Reactivar una cuenta suspendida.
export const reactivarUsuario = async (req, res) => {
  try {
    const { idUser } = req.params;

    const usuario = await User.findByPk(idUser);

    if (!usuario) {
      return res.status(404).send("Usuario no encontrado.");
    }

    if (usuario.role !== "user") {
      return res.status(400).send(
        "Esta cuenta no puede reactivarse desde esta sección."
      );
    }

    if (usuario.active) {
      return res.redirect("/moderacion/usuarios-suspendidos");
    }

    await usuario.update({
      active: true,
    });

    return res.redirect("/moderacion/usuarios-suspendidos");
  } catch (error) {
    console.error("Error al reactivar usuario:", error);
    return res.status(500).send(
      "Error al reactivar la cuenta."
    );
  }
};
