
import {
  User,
  Post,
  Photo,
  Rating,
  Report,
  Tag,
} from "../models/index.js";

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

export const index = async (req, res) => {
  try {
    const idUser = Number(req.session.user.idUser);

    const usuario = await User.findByPk(idUser, {
      include: [
        {
          model: User,
          as: "Following",
          attributes: ["idUser"],
        },
      ],
    });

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
      });
    }

    const posts = await Post.findAll({
      where: {
        active: true,
        idUser: idsSeguidos,
      },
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
          model: User,
          as: "Author",
        },
        {
          model: Tag,
          as: "Tags",
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    return res.render("index", {
      posts: await prepararPublicaciones(posts),
      feed: true,
      siguePersonas: true,
    });

  } catch (err) {
    console.error("Error al cargar Mi Feed:", err);
    return res.status(500).send("Error al cargar tu feed");
  }
};
