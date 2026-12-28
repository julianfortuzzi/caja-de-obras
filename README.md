# Caja de obras

App para llevar desde el celular la plata de las obras de una empresa de construcción: en cada obra, el
presupuesto, lo que entregó el cliente, los gastos, los retiros y el avance; y por semana, qué días trabajó
cada empleado en cada obra y cuánto hay que pagarle.

En este repositorio no hay datos de nadie: solo el programa. Los datos de cada usuario viven en su cuenta.

## Qué hay acá

| Carpeta o archivo | Qué es |
|---|---|
| `app.html` | La app completa, en una sola página. Es la misma que corre dentro de Claude (allá se guarda con el nombre `index.html`). |
| `aparte/` | Lo que la vuelve una app instalable fuera de Claude (ver abajo). |
| `index.html`, `nube.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `fuentes/`, `iconos/` | El sitio ya armado, en la raíz: es lo que publica GitHub Pages. **No se editan a mano:** salen de `npm run construir`. |
| `pruebas/` | Pruebas automáticas. |

Dentro de `aparte/`:

- `nube.src.js`: la entrada con correo y clave (Firebase Authentication) y el guardado en Cloud Firestore.
  Le da a la app las mismas llamadas que le da Claude (`window.claude.use('db')`), así `app.html` no cambia.
- `sw.src.js`: deja la app instalada en el teléfono, para que abra rápido y también sin señal, y trae las versiones nuevas.
- `config.js`: a qué proyecto de Firebase se conecta (se copia tal cual a la raíz). No es una clave secreta (ver "Seguridad").
- `firestore.rules`: las reglas de la base de datos.
- `manifest.webmanifest`, `iconos/`, `fuentes/`: nombre, ícono y tipografías de la app instalada.
- `construir.mjs`: arma el sitio en la raíz con todo lo anterior.

## Cambiar algo

1. Editar `app.html` (o algo de `aparte/`).
2. `npm install` (solo la primera vez) y `npm run construir`.
3. `npm run probar` (ver "Pruebas").
4. Subir los cambios, con el sitio armado incluido. GitHub Pages lo publica solo, en uno o dos minutos.
5. `npm run en-linea` comprueba que lo publicado es lo que está en el repositorio.

Los teléfonos reciben la versión nueva la próxima vez que abren la app. Si estaba abierta, arriba a la derecha
aparece "Versión nueva · Actualizar".

## Puesta en marcha (una sola vez)

**Firebase** (consola de Firebase, plan gratuito):

1. Crear un proyecto.
2. Authentication → Método de acceso → activar "Correo electrónico/contraseña".
3. Authentication → Usuarios → agregar el usuario (correo y clave) que va a usar la app.
4. Firestore Database → crear la base (edición Standard, modo de producción).
5. Firestore → Reglas → pegar el contenido de `aparte/firestore.rules` y publicar.
6. Configuración del proyecto → agregar una app web y copiar los valores de `firebaseConfig` a `aparte/config.js`.
7. Recomendado: Authentication → Configuración → Acciones del usuario → destildar "Habilitar creación (registro)",
   para que nadie más pueda crearse una cuenta.

**GitHub Pages:** Settings → Pages → "Deploy from a branch" → rama `main`, carpeta `/ (root)`. El repositorio tiene que ser público
(con el plan gratuito de GitHub).

**En el teléfono:** abrir la dirección de la página y elegir "Agregar a pantalla principal" (Android, en Chrome)
o Compartir → "Agregar a inicio" (iPhone, en Safari).

## Dónde quedan los datos

En Firestore, todo debajo de `usuarios/{uid}/`:

- `obras/{id}`, con `movimientos/{id}` (entregas, gastos, retiros) y `avances/{id}` adentro;
- `empleados/{id}`;
- `semanas/{lunes}`: días trabajados, en qué obra fue cada día, jornales y pagos de esa semana.

Desde la app, "Cuenta y copia de seguridad" baja un archivo con todo y permite cargarlo en otra cuenta.

## Sin señal

- La app abre igual y muestra lo último que vio.
- Si se corta la conexión con la app abierta, lo que se carga queda guardado en el teléfono y se sube solo cuando vuelve.
- Si se abre sin conexión, los días de los empleados no se pueden tocar hasta que vuelva (para no pisar lo que
  se haya cargado desde otro aparato).

## Seguridad

- Los valores de `config.js` identifican el proyecto de Firebase; son públicos por diseño. Lo que protege los
  datos es la entrada con correo y clave más las reglas: cada usuario lee y escribe solo lo que está debajo de
  su propio `usuarios/{uid}/`.
- La página lleva una política de seguridad (CSP) que solo le permite conectarse a su propio sitio y a los
  servidores de Google que usa Firebase.
- No subir nunca a este repositorio copias de seguridad ni datos reales.

## Pruebas

Necesitan Node, Java (para Firebase local) y Playwright con Chromium.

```
npm run emuladores     # en una terminal: Firebase local (Authentication y Firestore)
npm run probar         # en otra: todas las pruebas
```

- `pruebas/app.js`: la app en sí, con una base de datos simulada y el reloj fijo (no necesita Firebase).
- `pruebas/aparte.js`: la app instalable de punta a punta: entrada, datos, dos aparatos, otra cuenta, copia, sin señal.
- `pruebas/versiones.js`: versiones nuevas, internet lenta o caída, pantalla angosta, sin configurar.
- `pruebas/subcarpeta.js`: servida en una subcarpeta, como en GitHub Pages.
- `pruebas/traspaso.js`: bajar la copia en la versión de Claude y cargarla acá; compara pantalla por pantalla.
- `pruebas/politica.js`: la política de seguridad deja llegar a Google y a nadie más (necesita internet).
- `pruebas/en-linea.js` (`npm run en-linea`): revisa el sitio ya publicado. No entra en `npm run probar`.

Todos los nombres y montos de las pruebas son inventados.

## Tipografías

Barlow y Big Shoulders Display, de Google Fonts, bajo licencia SIL Open Font License 1.1
(`aparte/fuentes/OFL-*.txt`). `aparte/fuentes/traer.mjs` las vuelve a bajar.
