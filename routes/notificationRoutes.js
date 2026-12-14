
import express from "express";
import * as notificationController from "../controllers/notificationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/", notificationController.index);

router.post(
  "/:id/leer",
  notificationController.marcarLeida
);

router.post(
  "/leer-todas",
  notificationController.marcarTodasLeidas
);

export default router;
