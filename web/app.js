// Front de GymNebula — SPA ligera que consume la API
const API = '';

function msg(t) { document.getElementById('msg').textContent = t; }

async function pedir(url, opciones) {
  const r = await fetch(url, opciones);
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(cuerpo.error || ('Error ' + r.status));
  return cuerpo;
}

async function entrar() {
  try {
    const datos = await pedir(API + '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('email').value, password: document.getElementById('pass').value })
    });
    // Se guarda el token para que no haga falta login en cada visita
    localStorage.setItem('token', datos.token);
    localStorage.setItem('nombre', datos.usuario.nombre);
    mostrarApp();
  } catch (e) { msg(e.message); }
}

async function crear() {
  try {
    await pedir(API + '/api/registro', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('email').value,
        password: document.getElementById('pass').value,
        nombre: document.getElementById('nombre').value
      })
    });
    msg('Cuenta creada. Ahora pulsa Entrar.');
  } catch (e) { msg(e.message); }
}

function cabecera() { return { 'Authorization': 'Bearer ' + (localStorage.getItem('token') || '') }; }

async function mostrarApp() {
  document.getElementById('zona-login').hidden = true;
  document.getElementById('zona-app').hidden = false;
  document.getElementById('hola').textContent = 'Hola, ' + localStorage.getItem('nombre');
  const clases = await pedir(API + '/api/clases');
  const tb = document.querySelector('#tabla-clases tbody');
  tb.innerHTML = '';
  for (const c of clases) {
  const tr = document.createElement('tr');

  const tdNombre = document.createElement('td');
  tdNombre.textContent = c.nombre;

  const tdHorario = document.createElement('td');
  tdHorario.textContent = c.horario;

  const tdPlazas = document.createElement('td');
  tdPlazas.textContent = c.plazas_libres + '/' + c.aforo;

  const tdReserva = document.createElement('td');
  const boton = document.createElement('button');
  boton.textContent = 'Reservar';
  boton.type = 'button';
  boton.addEventListener('click', () => reservar(c.id));

  tdReserva.appendChild(boton);

  tr.appendChild(tdNombre);
  tr.appendChild(tdHorario);
  tr.appendChild(tdPlazas);
  tr.appendChild(tdReserva);

  tb.appendChild(tr);
}
}

async function reservar(id) {
  try {
    const r = await pedir(API + '/api/reservar', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...cabecera() },
      body: JSON.stringify({ clase_id: id })
    });
    msg('Reserva ' + r.id + ' creada');
    mostrarApp();
  } catch (e) { msg(e.message); }
}

async function ver_reserva() {
  try {
    const id = document.getElementById('reserva-id').value;
    const r = await pedir(API + '/api/reservas/' + id, { headers: cabecera() });
    document.getElementById('reserva-out').textContent = JSON.stringify(r, null, 2);
  } catch (e) { document.getElementById('reserva-out').textContent = e.message; }
}

function diploma() {
  const t = prompt('Texto del diploma');
  if (t) window.open(API + '/api/diploma?texto=' + encodeURIComponent(t), '_blank');
}

function cerrarSesion() {
    localStorage.removeItem('token');
    localStorage.removeItem('nombre');
    location.reload();
}

// Asociar los eventos a los elementos de la página
document.getElementById('btn-entrar').addEventListener('click', entrar);
document.getElementById('btn-crear').addEventListener('click', crear);
document.getElementById('btn-ver-reserva').addEventListener('click', ver_reserva);
document.getElementById('btn-diploma').addEventListener('click', (e) => {
    e.preventDefault();
    diploma();
});
document.getElementById('btn-salir').addEventListener('click', cerrarSesion);

const TOKEN_GUARDADO = localStorage.getItem('token');
if (TOKEN_GUARDADO) mostrarApp().catch(() => localStorage.removeItem('token'));
