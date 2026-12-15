
import express from "express";
import * as messageController from "../controllers/messageController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas de mensajes requieren iniciar sesión.
router.use(authMiddleware);

// Bandeja de entrada.
router.get("/", messageController.index);

// Abrir conversación con otro usuario.
router.get("/:idUser", messageController.conversacion);

// Enviar mensaje.
router.post("/:idUser", messageController.enviar);

export default router;
