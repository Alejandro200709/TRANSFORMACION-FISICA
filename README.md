# Recomp · Mi transformación

App web para el plan de recomposición corporal: comidas de 14 días, entrenos, % de grasa, progreso y revisión semanal.

## Qué incluye

- **Hoy:** calorías y macros del día, comidas para marcar, cambio de proteína o carbohidrato, registro de lo que realmente comiste, "Ajustar el resto del día", agua, peso y entreno del día.
- **Comidas:** plan de 14 días, calculadora de intercambios, lista de compras para marcar y horario.
- **Entreno:** 5 rutinas con calentamiento en cinta, series para registrar (kg y repeticiones), última marca, temporizador de descanso, HIIT, cardio final, estiramiento e historial con récords.
- **Progreso:** lectura automática de la tendencia (A–F), gráficos de peso, cintura y fuerza, calculadora de % de grasa (US Navy, visual, RFM, cintura/altura, IMC), metas, calorías, fotos cada 2 semanas y resumen semanal para copiar.
- **Más:** perfil, objetivos diarios, copia de seguridad (exportar e importar) e instrucciones para instalarla.

## Subir a GitHub Pages

1. Reemplazá el contenido del repositorio por estos archivos, con la misma estructura de carpetas (`css/`, `js/`, `icons/`).
2. En GitHub: **Settings → Pages → Branch: main / root → Save**.
3. Abrí el link desde el celular y agregala a la pantalla de inicio.

Cada vez que subas cambios, cambiá `VERSION` en `sw.js` (por ejemplo `recomp-v2`) para que el celular cargue la versión nueva.

## Dónde se guardan los datos

Todo queda en el navegador del celular: registros en `localStorage` y fotos en `IndexedDB`. No hay servidor ni cuenta. Usá **Más → Exportar copia** cada tanto. Los registros de la app anterior no se pasan solos.

## Archivos

- `index.html`: estructura
- `css/app.css`: diseño
- `js/data.js`: alimentos, rutinas, compras, horario y valores iniciales
- `js/plan.js`: plan de comidas de 14 días
- `js/app.js`: lógica de la app
- `sw.js` y `manifest.json`: instalación y uso sin internet
