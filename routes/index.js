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

router.get("/search", searchController.buscar);
router.get("/", homeController.index);

export default router;
