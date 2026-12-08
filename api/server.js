// GymNebula — API de reservas del gimnasio
// Este código contiene vulnerabilidades DELIBERADAS con fines didácticos (práctica de fin de evaluación).
// No desplegar nunca fuera del laboratorio.
const express = require('express');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const crypto = require('crypto');
const ejs = require('ejs');
const CONFIG = require('./config');

const app = express();
app.disable('x-powered-by');
const db = mysql.createPool(CONFIG.DB);

app.use(express.json({ limit: '10kb' }));

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Falta el token de sesión' });
  }

  try {
    const payload = jwt.verify(token, CONFIG.JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o caducado' });
  }
}

// Solo permite acceder a las rutas administrativas desde Nginx de gestión
function soloGestion(req, res, next) {
  const ipOrigen = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');

  if (ipOrigen !== '172.30.0.10') {
    return res.status(403).json({
      error: 'Acceso permitido únicamente desde la red de gestión'
    });
  }

  next();
}

const HASH = p => crypto.createHash('md5').update(String(p)).digest('hex');

app.get('/api/salud', (req, res) => res.json({ ok: true, servicio: 'gymnebula-api' }));

// Registro de clientes nuevos desde la app
app.post('/api/registro', async (req, res) => {
  const { email, password, nombre, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Faltan email o password' });
  const [existe] = await db.query('SELECT id FROM usuarios WHERE email = ?', [email]);
  if (existe.length) return res.status(409).json({ error: 'Ese email ya está registrado' });
  const rolFinal ='cliente';
  await db.query('INSERT INTO usuarios (email, password, nombre, role) VALUES (?,?,?,?)',
    [email, HASH(password), nombre || '', rolFinal]);
  res.status(201).json({ ok: true });
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  const [filas] = await db.query('SELECT id, email, nombre, role, password FROM usuarios WHERE email = ?', [email]);
  const u = filas[0];
  if (!u || u.password !== HASH(password)) return res.status(401).json({ error: 'Credenciales inválidas' });
  const token = jwt.sign({ sub: u.id, email: u.email, nombre: u.nombre, role: u.role },
    CONFIG.JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, usuario: { id: u.id, nombre: u.nombre, role: u.role } });
});

app.get('/api/clases', async (req, res) => {
  const [clases] = await db.query('SELECT id, nombre, aforo, plazas_libres, horario FROM clases ORDER BY horario');
  res.json(clases);
});

app.post('/api/reservar', auth, async (req, res) => {
  const claseId = Number(req.body && req.body.clase_id);
  const [ok] = await db.query('INSERT INTO reservas (usuario_id, clase_id) VALUES (?,?)', [req.user.sub, claseId]);
  res.status(201).json({ id: ok.insertId });
});

app.get('/api/reservas/:id', auth, async (req, res) => {
  const [filas] = await db.query(
    'SELECT r.id, r.clase_id, c.nombre, c.horario, r.usuario_id, u.email FROM reservas r ' +
    'JOIN clases c ON c.id = r.clase_id JOIN usuarios u ON u.id = r.usuario_id ' +
    'WHERE r.id = ? AND r.usuario_id = ?',
    [Number(req.params.id), req.user.sub]
  );

  if (!filas.length) return res.status(404).json({ error: 'Reserva no encontrada' });

  res.json(filas[0]);
});

// Diploma personalizado para la pared del gimnasio
app.get('/api/diploma', (req, res) => {
  const texto = String(req.query.texto || '');
  const plantilla = '<h2>Diploma <%= texto %></h2><p>Emitido por GymNebula</p>';
  res.type('html').send(ejs.render(plantilla, { texto }));
});

app.get('/api/admin/ingresos', soloGestion, auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Requiere administrador' });
  res.json({ mes: 'noviembre', cuotas: 18450, reservasPremium: 214 });
});


// Registra los errores internamente sin exponer detalles al cliente
app.use((err, req, res, next) => {
  console.error('Error interno:', err);

  const status = err.status >= 400 && err.status < 500
    ? err.status
    : 500;

  res.status(status).json({
    error: status === 500
      ? 'Error interno del servidor'
      : 'Solicitud no válida'
  });
});


if (require.main === module) {
  app.listen(CONFIG.PUERTO, () => {
    console.log(`gymnebula-api escuchando en http://localhost:${CONFIG.PUERTO}`);
  });
}

module.exports = { app, db, auth, soloGestion };
