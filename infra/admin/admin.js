let tokenAdmin = null;

const formulario = document.getElementById('form-login');
const resultado = document.getElementById('resultado');
const zonaIngresos = document.getElementById('zona-ingresos');

formulario.addEventListener('submit', async (e) => {
    e.preventDefault();

    resultado.textContent = 'Comprobando credenciales...';

    try {
        const respuesta = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('email').value,
                password: document.getElementById('password').value
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'Error al iniciar sesión');
        }

        tokenAdmin = datos.token;
        await consultarIngresos();

    } catch (error) {
        resultado.textContent = error.message;
    }
});

async function consultarIngresos() {
    try {
        const respuesta = await fetch('/api/admin/ingresos', {
            headers: {
                'X-Admin-Token': 'Bearer ' + tokenAdmin
            }
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'No se pudieron consultar los ingresos');
        }

        formulario.hidden = true;
        resultado.textContent = '';
        zonaIngresos.hidden = false;

        document.getElementById('datos-ingresos').textContent =
            JSON.stringify(datos, null, 2);

    } catch (error) {
        resultado.textContent = error.message;
    }
}

document.getElementById('salir').addEventListener('click', () => {
    tokenAdmin = null;
    formulario.reset();
    formulario.hidden = false;
    zonaIngresos.hidden = true;
    resultado.textContent = 'Sesión cerrada';
});