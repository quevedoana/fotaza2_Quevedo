
import express from "express";
import * as reportController from "../controllers/reportController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { moderatorMiddleware } from "../middleware/moderatorMiddleware.js";

const router = express.Router();

router.use(authMiddleware, moderatorMiddleware);

router.get("/", reportController.index);

// Dar de baja una publicación completa.
router.post(
  "/:idPost/dar-de-baja",
  reportController.darDeBaja
);

// Desestimar una denuncia individual.
router.post(
  "/:idPost/denuncias/:idReport/desestimar",
  reportController.desestimar
);

export default router;
