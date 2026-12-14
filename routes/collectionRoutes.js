
import express from "express";
import * as collectionController from "../controllers/collectionController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authMiddleware);

// Listar colecciones propias.
router.get("/", collectionController.index);

// Crear colección.
router.post("/crear", collectionController.crear);

// Ver una colección.
router.get("/:idCollection", collectionController.show);

// Guardar una publicación.
router.post(
  "/:idCollection/publicaciones/:idPost",
  collectionController.agregarPublicacion
);

// Quitar una publicación.
router.post(
  "/:idCollection/publicaciones/:idPost/quitar",
  collectionController.quitarPublicacion
);

// Eliminar colección.
router.post(
  "/:idCollection/eliminar",
  collectionController.eliminar
);

export default router;
