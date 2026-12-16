# SacoEntrada — Entradas para teatro, musicales y shows

Node + Express + EJS + MySQL (Sequelize), con la misma estructura de carpetas que la plataforma de la escuela de fútbol.
HTML con `header`, `main` y `footer`; CSS y JS separados en `public/`, adaptados a celular, tablet y computadora.

## Qué hace

**Público** (sin cuenta puede mirar todo)
- **Portada**: buscador, categorías, destacados, próximas funciones y "cómo funciona".
- **Cartelera** (`/cartelera`): filtros por búsqueda, categoría y ciudad.
- **Evento** (`/eventos/:slug`): afiche, sinopsis, sala, fechas y tipos de entrada con lo que queda en cada uno.
- **Compra**: elige fecha, ubicación y cantidad; ve el total con el cargo por servicio y paga con Mercado Pago (con o sin cuenta).
  El cupo se controla dentro de una transacción, así nunca se vende de más.
- **Mis entradas**: cada compra con su código (`SE-XXXXXXXX`) para mostrar en la puerta o imprimir.

**Organizadores** (`/panel`) — se registran marcando "Quiero publicar mis eventos" o lo activan desde Mi cuenta
- Publican eventos: título, categoría, sinopsis, afiche (se achica y pasa a WEBP), sala, ciudad,
  **todas las fechas** y **los tipos de entrada** (precio y cupo por función).
- Ven las ventas por función y la lista de compradores para la puerta. Pueden pausar / reanudar la venta.
- No se puede borrar una fecha, un sector ni un evento que ya vendió entradas.

**Admin** (`/panel/moderacion`)
- Los eventos de los organizadores entran "En revisión": el admin los aprueba, rechaza (con motivo) o destaca en la portada.
- Lista de usuarios.

> El pago todavía es simulado: al confirmar, la compra queda hecha. El siguiente paso es conectar Mercado Pago en `src/services/compraService.js`.

## Arrancar

1. MySQL o MariaDB encendido (XAMPP sirve: usuario `root` sin contraseña).
2. Copiá `.env.example` como `.env` (cargo por servicio, WhatsApp, etc.).
3. Instalá y creá la base (queda **vacía**, solo con el admin):

```bash
npm install
npm run db:instalar   # ⚠️ borra las tablas si ya existían
npm run dev
```

Abrí http://localhost:3000 — desde el celular: `npm run celular` muestra la dirección.

- Admin: `admin@sacoentrada.local` / `admin1234` (cambiala en Mi cuenta, o con `ADMIN_PASSWORD` en el `.env` antes de instalar).

## Dónde está cada cosa

| Archivo | Qué es |
|---|---|
| `database/schema.sql` | Tablas: usuarios, eventos, funciones, sectores, compras |
| `src/services/eventoService.js` | Cartelera, detalle con disponibilidad, alta/edición de eventos, ventas |
| `src/services/compraService.js` | Compra con control de cupo, códigos de entrada |
| `src/services/cuentaService.js` | Registro, login, contraseña, pasar a organizador |
| `src/helpers/categorias.js` | Categorías (teatro, musicales, stand-up…) |
| `src/routes/index.Routes.js` / `panel.Routes.js` | Rutas públicas y del panel |
| `src/views/partials/header.ejs`, `footer.ejs` | Encabezado y pie de todas las páginas |
| `public/css/base.css` | Colores, header, footer, formularios y botones |
| `public/css/sitio.css`, `cuenta.css`, `panel.css` | Estilos de cada parte |
| `public/js/base.js`, `evento.js`, `panel.js` | Menú del celular, compra y formulario del evento |
