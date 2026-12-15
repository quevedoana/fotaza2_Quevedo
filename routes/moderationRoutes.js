
import express from "express";
import * as reportController from "../controllers/reportController.js";
import * as userController from "../controllers/userController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { moderatorMiddleware } from "../middleware/moderatorMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación y rol de moderador.
router.use(authMiddleware, moderatorMiddleware);

// Panel de denuncias.
router.get("/", reportController.index);

// Panel de usuarios suspendidos.
router.get(
  "/usuarios-suspendidos",
  userController.usuariosSuspendidos
);

// Reactivar una cuenta.
router.post(
  "/usuarios/:idUser/reactivar",
  userController.reactivarUsuario
);

// Dar de baja una publicación.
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
