
import express from "express";
import postRoutes from "./postRoutes.js";
import authRoutes from "./authRoutes.js";
import collectionRoutes from "./collectionRoutes.js";
import messageRoutes from "./messageRoutes.js";
import * as searchController from "../controllers/searchController.js";
import * as homeController from "../controllers/homeController.js";
import moderationRoutes from "./moderationRoutes.js";
import notificationRoutes from "./notificationRoutes.js";

const router = express.Router();

router.use("/", authRoutes);
router.use("/publicaciones", postRoutes);
router.use("/moderacion", moderationRoutes);
router.use("/notificaciones", notificationRoutes);
router.use("/colecciones", collectionRoutes);
router.use("/mensajes", messageRoutes);

// Buscador
router.get("/search", searchController.buscar);

// Compatibilidad con enlaces antiguos de etiquetas
router.get("/etiquetas/:tag", (req, res) => {
  const tag = req.params.tag.trim();

  return res.redirect(
    `/search?tag=${encodeURIComponent(tag)}`
  );
});

// Secciones principales
router.get("/feed", homeController.feed);
router.get("/descubrir", homeController.descubrir);
router.get("/", homeController.index);

export default router;
