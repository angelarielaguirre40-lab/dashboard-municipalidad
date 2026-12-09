# Logística Municipal — versión 1.0

Aplicación web de la Dirección de Logística Municipal: Transporte, Combustible, Mantenimiento, Depósitos,
Distribución y Solicitudes, con indicadores (KPIs), metas, alertas, ICGL e informes en PDF y Excel.

## Cómo se publica (sin correr nada en tu computadora)
1. Subí **todo el contenido de esta carpeta** a la raíz de tu repositorio de GitHub (`package.json` e `index.html`
   tienen que quedar en la raíz, junto a la carpeta `src`).
2. GitHub corre las pruebas solo (pestaña **Actions**) y Netlify publica la página.
3. Pegá `firestore.rules` en Firebase > Firestore > Reglas y publicá.
4. Entrá a la página: abajo del menú lateral figura **«Versión v1.0 · 09/12/2026»**. Si no la ves, Netlify todavía
   no publicó esta subida.

## Variables en Netlify (ya cargadas)
`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
(ver `.env.example`). El archivo `.env` no se sube a GitHub.

## Primer Administrador
Registrate desde la página. Después, en Firestore > colección `usuarios`, abrí tu documento y poné `activo: true`
y `rol: admin`. Desde ahí, las cuentas nuevas aparecen en Administración para aprobarlas.

## Orden sugerido para empezar a cargar datos
Administración (sueldo del mes) → Depósitos (productos y una «Entrada» con el stock inicial) → Combustible →
Transporte → Mantenimiento (planes preventivos) → Solicitudes → Distribución.
