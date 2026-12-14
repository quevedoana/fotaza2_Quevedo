
import { Follower } from "../models/index.js";

export const seguir = async (req, res) => {
  try {
    const { id } = req.params;

    const followerId = Number(req.session.user.idUser);
    const followeeId = Number(id);

    if (followerId === followeeId) {
      return res.redirect(req.get("Referer") || `/perfil/${id}`);
    }

    const existe = await Follower.findOne({
      where: {
        followerId,
        followeeId,
      },
    });

    if (!existe) {
      await Follower.create({
        followerId,
        followeeId,
      });
    }

    res.redirect(req.get("Referer") || `/perfil/${id}`);
  } catch (err) {
    console.error("Error al seguir usuario:", err);
    res.redirect(req.get("Referer") || `/perfil/${req.params.id}`);
  }
};

export const dejarDeSeguir = async (req, res) => {
  try {
    const { id } = req.params;

    await Follower.destroy({
      where: {
        followerId: Number(req.session.user.idUser),
        followeeId: Number(id),
      },
    });

    res.redirect(req.get("Referer") || `/perfil/${id}`);
  } catch (err) {
    console.error("Error al dejar de seguir:", err);
    res.redirect(req.get("Referer") || `/perfil/${req.params.id}`);
  }
};
