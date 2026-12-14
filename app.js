
import 'dotenv/config'
import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import { connectDatabase, Notification } from './models/index.js'
import session from 'express-session'
import mainRouter from './routes/index.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const PORT = process.env.PORT

const app = express()

app.use(
  session({
    secret: process.env.SESSION_KEY,
    resave: false,
    saveUninitialized: false
  })
)

// Datos disponibles en todas las vistas.
app.use(async (req, res, next) => {
  res.locals.currentUser = req.session.user || null
  res.locals.noLeidas = 0

  if (req.session.user) {
    try {
      res.locals.noLeidas = await Notification.count({
        where: {
          idUser: req.session.user.idUser,
          read: false
        }
      })
    } catch (error) {
      console.error('Error al contar las notificaciones:', error)
    }
  }

  next()
})

app.use(express.urlencoded({ extended: true, limit: '50mb' }))
app.use(express.json({ limit: '50mb' }))
app.use(express.static(path.join(__dirname, 'public')))

app.set('view engine', 'pug')
app.set('views', './views')

app.use('/', mainRouter)

connectDatabase()
  .then(() => {
    app.listen(PORT, (err) => {
      if (err) {
        console.error('error al iniciar el servidor:', err)
        return
      }
      console.log(`servidor escuchando en el puerto ${PORT}`)
    })
  })
  .catch((err) => {
    console.error("error al sincronizar bd", err)
  })
