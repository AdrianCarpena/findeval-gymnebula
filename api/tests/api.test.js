const request = require('supertest');
const { app, db } = require('../server');

const password = 'Test123456';
const emailA = `testA_${Date.now()}@gymnebula.test`;
const emailB = `testB_${Date.now()}@gymnebula.test`;

let tokenA;
let tokenB;
let reservaId;
let claseId;

beforeAll(async () => {
  // Registrar dos usuarios. El primero intenta solicitar rol admin.
  const registroA = await request(app)
    .post('/api/registro')
    .send({ email: emailA, password, nombre: 'Usuario A', role: 'admin' });

  const registroB = await request(app)
    .post('/api/registro')
    .send({ email: emailB, password, nombre: 'Usuario B' });

  expect(registroA.status).toBe(201);
  expect(registroB.status).toBe(201);

  // Iniciar sesión con ambos usuarios.
  const loginA = await request(app)
    .post('/api/login')
    .send({ email: emailA, password });

  const loginB = await request(app)
    .post('/api/login')
    .send({ email: emailB, password });

  tokenA = loginA.body.token;
  tokenB = loginB.body.token;

  // Obtener una clase disponible.
  const clases = await request(app).get('/api/clases');
  expect(clases.body.length).toBeGreaterThan(0);

  claseId = clases.body[0].id;

  // Crear una reserva del usuario A.
  const reserva = await request(app)
    .post('/api/reservar')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ clase_id: claseId });

  expect(reserva.status).toBe(201);
  reservaId = reserva.body.id;
});

afterAll(async () => {
  // Eliminar los datos creados durante las pruebas.
  await db.query(
    'DELETE r FROM reservas r JOIN usuarios u ON r.usuario_id = u.id WHERE u.email IN (?, ?)',
    [emailA, emailB]
  );

  await db.query(
    'DELETE FROM usuarios WHERE email IN (?, ?)',
    [emailA, emailB]
  );

  await db.end();
});

describe('Pruebas de integración de GymNebula', () => {

  test('La API responde correctamente al comprobar su estado', async () => {
    const res = await request(app).get('/api/salud');

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('Las respuestas no incluyen X-Powered-By', async () => {
    const res = await request(app).get('/api/salud');

    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('La API no permite CORS desde un origen externo', async () => {
    const res = await request(app)
      .get('/api/salud')
      .set('Origin', 'https://externo.example');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('El registro rechaza solicitudes sin email', async () => {
    const res = await request(app)
      .post('/api/registro')
      .send({ password });

    expect(res.status).toBe(400);
  });

  test('El registro rechaza solicitudes sin contraseña', async () => {
    const res = await request(app)
      .post('/api/registro')
      .send({ email: `sinpassword_${Date.now()}@gymnebula.test` });

    expect(res.status).toBe(400);
  });

  test('El registro público siempre crea usuarios cliente', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ email: emailA, password });

    expect(res.status).toBe(200);
    expect(res.body.usuario.role).toBe('cliente');
  });

  test('El registro rechaza correos duplicados', async () => {
    const res = await request(app)
      .post('/api/registro')
      .send({ email: emailA, password, nombre: 'Duplicado' });

    expect(res.status).toBe(409);
  });

  test('El login permite acceder con credenciales correctas', async () => {
  const res = await request(app)
    .post('/api/login')
    .send({ email: emailA, password });

  expect(res.status).toBe(200);
  expect(res.body.token).toBeDefined();
  expect(res.body.usuario.id).toBeDefined();
  expect(res.body.usuario.role).toBe('cliente');
});

  test('El login rechaza una contraseña incorrecta', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ email: emailA, password: 'incorrecta' });

    expect(res.status).toBe(401);
  });

  test('La API devuelve las clases disponibles', async () => {
    const res = await request(app).get('/api/clases');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  test('No permite reservar sin autenticación', async () => {
    const res = await request(app)
      .post('/api/reservar')
      .send({ clase_id: claseId });

    expect(res.status).toBe(401);
  });

  test('No permite reservar con un token inválido', async () => {
    const res = await request(app)
      .post('/api/reservar')
      .set('Authorization', 'Bearer token_invalido')
      .send({ clase_id: claseId });

    expect(res.status).toBe(401);
  });

  test('Permite crear una reserva con autenticación válida', async () => {
    const res = await request(app)
      .post('/api/reservar')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ clase_id: claseId });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
  });

  test('El usuario puede consultar su propia reserva', async () => {
    const res = await request(app)
      .get(`/api/reservas/${reservaId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(reservaId);
  });

  test('Un usuario no puede consultar la reserva de otro', async () => {
    const res = await request(app)
      .get(`/api/reservas/${reservaId}`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(404);
  });

  test('Una reserva inexistente devuelve 404', async () => {
    const res = await request(app)
      .get('/api/reservas/2147483647')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(404);
  });

  test('El diploma se genera correctamente', async () => {
    const res = await request(app)
      .get('/api/diploma')
      .query({ texto: 'Prueba' });

    expect(res.status).toBe(200);
    expect(res.text).toContain('Diploma Prueba');
  });

  test('El diploma escapa contenido HTML', async () => {
    const res = await request(app)
      .get('/api/diploma')
      .query({ texto: '<script>alert(1)</script>' });

    expect(res.status).toBe(200);
    expect(res.text).toContain('&lt;script&gt;');
    expect(res.text).not.toContain('<script>');
  });

  test('Las peticiones JSON mal formadas reciben un error controlado', async () => {
    const res = await request(app)
      .post('/api/registro')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Solicitud no válida');
    expect(res.body.pila).toBeUndefined();
  });

  test('El acceso administrativo se rechaza desde una IP no autorizada', async () => {
    const res = await request(app)
      .get('/api/admin/ingresos')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(403);
  });

});