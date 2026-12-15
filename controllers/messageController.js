
import { Op } from "sequelize";
import { Message, User } from "../models/index.js";

// Mostrar bandeja de entrada
export const index = async (req, res) => {
  try {
    const idUser = req.session.user.idUser;

    const mensajes = await Message.findAll({
      where: {
        [Op.or]: [
          { senderId: idUser },
          { receiverId: idUser },
        ],
      },
      include: [
        {
          model: User,
          as: "Sender",
          attributes: ["idUser", "userName", "profilePhoto"],
        },
        {
          model: User,
          as: "Receiver",
          attributes: ["idUser", "userName", "profilePhoto"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    // Agrupar los mensajes por usuario con el que se conversa.
    const conversaciones = new Map();

    for (const mensaje of mensajes) {
      const esRemitente = Number(mensaje.senderId) === Number(idUser);
      const otroUsuario = esRemitente
        ? mensaje.Receiver
        : mensaje.Sender;

      if (!otroUsuario) continue;

      const idOtroUsuario = Number(otroUsuario.idUser);

      if (!conversaciones.has(idOtroUsuario)) {
        conversaciones.set(idOtroUsuario, {
          usuario: {
            idUser: otroUsuario.idUser,
            userName: otroUsuario.userName,
            profilePhoto: otroUsuario.profilePhoto
              ? `data:image/jpeg;base64,${Buffer.from(otroUsuario.profilePhoto).toString("base64")}`
              : null,
          },
          ultimoMensaje: mensaje.content,
          fecha: mensaje.createdAt,
          esMio: esRemitente,
          noLeidos: 0,
        });
      }

      if (
        Number(mensaje.receiverId) === Number(idUser) &&
        !mensaje.read
      ) {
        conversaciones.get(idOtroUsuario).noLeidos++;
      }
    }

    return res.render("messages/index", {
      conversaciones: Array.from(conversaciones.values()),
    });
  } catch (error) {
    console.error("Error al cargar los mensajes:", error);
    return res.status(500).send("Error al cargar la bandeja de mensajes.");
  }
};

// Mostrar conversación con otro usuario
export const conversacion = async (req, res) => {
  try {
    const idUser = Number(req.session.user.idUser);
    const idOtroUsuario = Number(req.params.idUser);

    if (!Number.isInteger(idOtroUsuario) || idOtroUsuario <= 0) {
      return res.status(400).send("Usuario inválido.");
    }

    if (idUser === idOtroUsuario) {
      return res.status(400).send("No podés iniciar una conversación con vos mismo.");
    }

    const otroUsuario = await User.findByPk(idOtroUsuario, {
      attributes: ["idUser", "userName", "profilePhoto", "active"],
    });

    if (!otroUsuario || !otroUsuario.active) {
      return res.status(404).send("Usuario no encontrado.");
    }

    const mensajes = await Message.findAll({
      where: {
        [Op.or]: [
          {
            senderId: idUser,
            receiverId: idOtroUsuario,
          },
          {
            senderId: idOtroUsuario,
            receiverId: idUser,
          },
        ],
      },
      include: [
        {
          model: User,
          as: "Sender",
          attributes: ["idUser", "userName"],
        },
      ],
      order: [["createdAt", "ASC"]],
    });

    // Marcar como leídos los mensajes recibidos.
    await Message.update(
      { read: true },
      {
        where: {
          senderId: idOtroUsuario,
          receiverId: idUser,
          read: false,
        },
      }
    );

    const usuarioData = otroUsuario.toJSON();

    usuarioData.profilePhoto = usuarioData.profilePhoto
      ? `data:image/jpeg;base64,${Buffer.from(usuarioData.profilePhoto).toString("base64")}`
      : null;

    return res.render("messages/conversation", {
      otroUsuario: usuarioData,
      mensajes,
    });
  } catch (error) {
    console.error("Error al abrir la conversación:", error);
    return res.status(500).send("Error al abrir la conversación.");
  }
};

// Enviar mensaje privado
export const enviar = async (req, res) => {
  try {
    const idUser = Number(req.session.user.idUser);
    const idOtroUsuario = Number(req.params.idUser);
    const contenido = typeof req.body.content === "string"
      ? req.body.content.trim()
      : "";

    if (!Number.isInteger(idOtroUsuario) || idOtroUsuario <= 0) {
      return res.status(400).send("Destinatario inválido.");
    }

    if (idUser === idOtroUsuario) {
      return res.status(400).send("No podés enviarte mensajes a vos mismo.");
    }

    if (!contenido || contenido.length > 5000) {
      return res.status(400).send(
        "El mensaje debe tener entre 1 y 5000 caracteres."
      );
    }

    const destinatario = await User.findByPk(idOtroUsuario);

    if (!destinatario || !destinatario.active) {
      return res.status(404).send("El destinatario no está disponible.");
    }

    await Message.create({
      senderId: idUser,
      receiverId: idOtroUsuario,
      content: contenido,
      read: false,
    });

    return res.redirect(`/mensajes/${idOtroUsuario}`);
  } catch (error) {
    console.error("Error al enviar el mensaje:", error);
    return res.status(500).send("Error al enviar el mensaje.");
  }
};
