# Logística Municipal — primera entrega

Incluye: login, menú lateral, panel y pantallas vacías, y los cálculos de costo por km y costo total (con pruebas).

## Pasos
1. En Firebase: crear proyecto, activar **Authentication** (correo y contraseña) y **Firestore**. No hace falta crear usuarios: cada persona se registra desde la página.
2. Copiar `.env.example` a `.env` y completar con los datos de la app web de Firebase.
3. Pegar `firestore.rules` en Firestore > Reglas y publicar.
4. Probar en tu computadora: `npm install`, `npm test`, `npm run dev`.
5. Subir la carpeta a GitHub y conectarla a Netlify. En Netlify > Variables de entorno, cargar las 4 variables `VITE_FIREBASE_...`.
6. Registrarte vos primero desde la página. Después, en Firestore > colección `usuarios`, abrir tu documento y cambiar `activo` a `true` y `rol` a `admin`. Desde ahí, las cuentas nuevas aparecen en Administración para aprobarlas.
