# Perspective barberia — Agenda de turnos (PWA)

Aplicación web funcional para gestionar turnos de una barbería. Está pensada para uso mobile-first (especialmente iPhone), se instala como PWA y funciona sin conexión después de la primera carga.

## Características

- **Agenda por día**: navegación entre días, botón "Hoy", selector de fecha y listado cronológico.
- **Turnos**: alta, edición y eliminación con nombre, teléfono, servicio, duración (30/45/60/90 min), fecha y hora de inicio.
- **Hora de finalización automática** según duración.
- **Validación de superposición** (prioridad máxima): no permite guardar turnos que se pisen en la misma fecha.
  - Regla: `nuevoInicio < existenteFin && nuevoFin > existenteInicio`
  - Los turnos **cancelados** no bloquean horarios.
  - Los turnos **completados** sí bloquean horarios.
  - Al editar, se excluye el propio turno.
  - Se permiten turnos consecutivos (uno termina cuando el otro empieza).
  - Muestra mensaje claro indicando qué turno genera el conflicto.
- **Estados**: Pendiente, Completado, Cancelado (cambio rápido desde la tarjeta).
- **WhatsApp**: botón por turno con enlace `wa.me` (normaliza números argentinos en formato local).
- **Persistencia local**: `localStorage` con estructura versionada y manejo de errores.
- **Respaldos JSON**: exportar/importar turnos con validación de estructura y confirmación antes de reemplazar datos.
- **PWA instalable**: manifest, service worker, iconos y meta tags para iPhone (pantalla de inicio / standalone).
- **Offline**: cachea el app shell y assets para abrir sin conexión tras la primera visita.

## Stack

- HTML5 + CSS3 + JavaScript (Vanilla, ES Modules)
- Vite (dev/build)
- Sin backend, sin dependencias externas de runtime
- Persistencia: `localStorage`
- Tests: `node --test` (runner nativo de Node)

## Estructura

```text
.
├── index.html
├── package.json
├── vite.config.js
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── icons/
│       ├── apple-touch-icon.png
│       ├── icon-192.png
│       ├── icon-512.png
│       └── icon-maskable-512.png
├── src/
│   ├── main.js
│   ├── styles.css
│   ├── data/
│   │   └── storage.js
│   ├── domain/
│   │   └── appointments.js
│   └── ui/
│       ├── render.js
│       ├── form.js
│       └── backup.js
└── tests/
    └── appointments.test.js
```

## Requisitos

- Node.js 18+ (recomendado 20+). Probado con Node 24.

## Ejecutar en desarrollo

```bash
npm install
npm run dev
```

Vite mostrará la URL local (por ejemplo `http://localhost:5173`).

## Ejecutar tests

```bash
npm test
```

Los tests cubren:
- Cálculo de hora de finalización
- Creación de turno válido
- Detección de superposición
- Turnos consecutivos permitidos
- Turnos cancelados ignorados para bloqueo
- Exclusión del propio turno al editar
- Validaciones de formulario y respaldo JSON
- Normalización de teléfono para WhatsApp

## Build de producción

```bash
npm run build
```

Genera la carpeta `dist/` lista para publicar.

Para previsualizar el build localmente:

```bash
npm run preview
```

## Publicar en Cloudflare Pages (gratis)

1. Subí este proyecto a un repositorio Git (GitHub/GitLab).
2. Ingresá a [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Seleccioná el repositorio.
4. Configurá el build:
   - **Framework preset**: `Vite` (o None)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
5. Deploy.

Cloudflare asignará una URL gratuita `*.pages.dev` (sin dominio pago).

### Alternativa: deploy directo (sin Git) con Wrangler

```bash
npm run build
npx wrangler pages deploy dist --project-name perspective-barberia
```

(La primera vez pedirá iniciar sesión en Cloudflare.)

## Instalar en iPhone (Safari)

1. Abrí la URL publicada en **Safari**.
2. Tocá el botón **Compartir**.
3. Elegí **Agregar a pantalla de inicio**.
4. Confirmá el nombre "Perspective barberia".
5. Abrila desde el ícono: se ejecuta a pantalla completa (modo standalone).

> Nota: Para que el modo offline funcione, abrí la app al menos una vez con conexión para que el Service Worker cachee los recursos.

## Notas de datos y respaldos

- Los datos se guardan en `localStorage` del dispositivo/navegador.
- No hay sincronización entre dispositivos.
- Usá **Administración → Exportar respaldo** para guardar un JSON.
- Para migrar a otro dispositivo: exportá en el origen e importá en el destino.
- El importador valida la estructura antes de aplicar cambios y pide confirmación.

## Personalización rápida

- Colores/tema: variables en `src/styles.css` (bloque `:root`).
- Servicios y duraciones: `src/domain/appointments.js` (`SERVICES`, `DURATIONS`).
- Nombre comercial: "Perspective barberia" en `index.html`, `manifest.webmanifest` y UI.
- Iconos: reemplazar archivos en `public/icons/` (mantener tamaños/nombres).
