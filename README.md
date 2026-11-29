# App de Registros Gym 67

Aplicación web progresiva (**PWA**), **offline-first**, personalizable y 100 % local para registrar, organizar y analizar entrenamientos de gimnasio sin cuentas, sin servidores y sin conexión a internet tras su instalación inicial.

---

## Características principales

- **100 % Offline después de instalar**: Service Worker configurado con `vite-plugin-pwa` (Workbox) que precachea todos los archivos de la aplicación, iconos y tipografías locales.
- **Base de datos local IndexedDB**: Almacena grupos musculares, ejercicios, series independientes, rutinas, historial, sesiones en curso, configuraciones y fotografías (`Blob`) directamente en el dispositivo, solicitando almacenamiento persistente (`navigator.storage.persist()`).
- **Sistema avanzado de series**: Cada ejercicio y sesión permite registrar múltiples series independientes con su propio ID, repeticiones, peso, unidad (`kg` o `lb`), modo de carga (con peso o peso corporal/asistido), duplicar serie, copiar serie anterior, reordenar y marcar como completada.
- **Conversión exacta `kg` ↔ `lb` sin errores acumulativos**: Factor exacto `1 kg = 2.2046226218 lb`. Conserva el valor y unidad originales introducidos y muestra simultáneamente su equivalencia (`100 lb | 45.36 kg`, `50 kg | 110.23 lb`).
- **Copias de seguridad y traslado entre teléfonos en ZIP**: Empaqueta toda la base de datos y las fotografías comprimidas en un archivo único (`Gym67_Respaldo_YYYY-MM-DD.zip`) con comprobación de integridad para trasladar todos tus datos de un teléfono a otro sin nube.

---

## Compilación estática local

```bash
npm install
npm run build
```

La carpeta resultante **`dist/`** contiene únicamente archivos estáticos (`index.html`, `manifest.webmanifest`, `sw.js`, iconos PNG/SVG, JS, CSS y fuentes locales) listos para publicarse sin necesidad de servidor Node.js.

Para ejecutar pruebas unitarias de la lógica:

```bash
npx --yes tsx --test src/utils/gym.test.ts
```

---

## Cómo instalar y probar sin conexión (Modo Avión)

1. Abre la URL HTTPS publicada (o `http://localhost:3000` en desarrollo) desde Chrome/Edge en Android o computadora, o Safari en iPhone/iPad.
2. En **Android (Chrome)**:
   - Pulsa el botón **Instalar app** dentro de la aplicación (barra superior o en **Ajustes**) o elige **Instalar aplicación** en el menú de Chrome.
   - Espera unos segundos tras la carga inicial para que el Service Worker termine de cachear todos los recursos.
3. En **iPhone / iPad (Safari)**:
   - Pulsa **Compartir** y selecciona **Agregar a inicio**.
4. **Prueba en Modo Avión**:
   - Activa el **Modo Avión** en tu dispositivo.
   - Abre el icono **Gym 67** desde la pantalla de inicio.
   - Crea grupos, ejercicios, sube fotos, registra series, inicia entrenamientos, finalízalos y consulta Historial y Progreso completamente sin conexión.

---

## Cómo descargar y restaurar el paquete de traslado ZIP entre teléfonos

### En el teléfono antiguo:
1. Abre **App de Registros Gym 67** y ve a la pestaña **Ajustes**.
2. En la sección **Copias de seguridad y traslado de teléfono**, pulsa **"Descargar todos mis datos"**.
3. Se descargará un archivo ZIP (ej. `Gym67_Respaldo_2026-11-29.zip`) con todos tus grupos, ejercicios, series, fotografías, rutinas, historial y preferencias.
4. Envía ese archivo ZIP al teléfono nuevo por **cable USB**, **Quick Share**, **Bluetooth** o almacenamiento local.

### En el teléfono nuevo:
1. Instala **App de Registros Gym 67** desde su enlace HTTPS PWA original.
2. Abre la aplicación (incluso ya sin conexión) y entra a **Ajustes**.
3. Pulsa **"Restaurar datos desde otro teléfono"** y selecciona el archivo `.zip` transferido.
4. La aplicación validará la integridad del paquete y mostrará el resumen de datos detectados.
5. Elige **"Restaurar completamente"** (con opción de respaldo preventivo previo) o **"Fusionar datos"** para combinar sin duplicados.

---

## Publicación en alojamiento estático HTTPS (incluido GitHub Pages)

Puedes subir el contenido de la carpeta `dist/` a cualquier alojamiento estático HTTPS gratuito (GitHub Pages, Cloudflare Pages, Netlify, Vercel estático, etc.).

### Despliegue en GitHub Pages (`app-registros-gym-67`)

Vite ya viene configurado con `base: '/app-registros-gym-67/'` para compilar los archivos estáticos en `dist/`.

1. Crea el repositorio **`app-registros-gym-67`** en GitHub y sube el proyecto a la rama **`main`**.
2. En **Settings → Pages** de tu repositorio, selecciona **Source: GitHub Actions**.
3. El flujo **`.github/workflows/deploy.yml`** ejecutará `npm run build` y publicará la carpeta `dist/` automáticamente en `https://<tu-usuario>.github.io/app-registros-gym-67/`.
4. Al publicar nuevas versiones de la aplicación, el Service Worker actualiza solo la caché de archivos de la app mientras todos tus registros, fotos, rutinas e historial permanecen intactos en **IndexedDB**.
