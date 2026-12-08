const jwt = require('jsonwebtoken');
const CONFIG = require('../config');
const { auth, soloGestion } = require('../server');

function crearRespuesta() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn()
  };
}

describe('Pruebas unitarias del middleware auth', () => {

  test('Rechaza peticiones sin token', () => {
    const req = { headers: {} };
    const res = crearRespuesta();
    const next = jest.fn();

    auth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('Rechaza tokens inválidos', () => {
    const req = {
      headers: { authorization: 'Bearer token_invalido' }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    auth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('Rechaza tokens caducados', () => {
    const token = jwt.sign(
      { sub: 10 },
      CONFIG.JWT_SECRET,
      { expiresIn: -1 }
    );

    const req = {
      headers: { authorization: `Bearer ${token}` }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    auth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('Acepta un token válido e incorpora sus datos al usuario', () => {
    const token = jwt.sign(
      { sub: 10, role: 'cliente' },
      CONFIG.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const req = {
      headers: { authorization: `Bearer ${token}` }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    auth(req, res, next);

    expect(req.user.sub).toBe(10);
    expect(req.user.role).toBe('cliente');
    expect(next).toHaveBeenCalled();
  });

});

describe('Pruebas unitarias del middleware soloGestion', () => {

  test('Acepta la IP autorizada de Nginx administrativo', () => {
    const req = {
      socket: { remoteAddress: '172.30.0.10' }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    soloGestion(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  test('Acepta la IP autorizada en formato IPv4 mapeado', () => {
    const req = {
      socket: { remoteAddress: '::ffff:172.30.0.10' }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    soloGestion(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  test('Rechaza conexiones desde una IP no autorizada', () => {
    const req = {
      socket: { remoteAddress: '127.0.0.1' }
    };
    const res = crearRespuesta();
    const next = jest.fn();

    soloGestion(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

});