# Capil

Bitácora de lavado capilar para quienes siguen un tratamiento. Registra cada lavado y cada aplicación, mide tu frecuencia real frente al objetivo y muestra el avance del plan sin cuentas, sin servidores y sin conexión.

Aplicación web estática: HTML5 + CSS3 + JavaScript (sin frameworks, sin dependencias).

## Vista previa

| Escritorio | Progreso |
| --- | --- |
| ![Panel de inicio](docs/preview-home.png) | ![Estadísticas](docs/preview-progress.png) |

![Vista móvil](docs/preview-mobile.png)

## Funcionalidades

- **Panel de inicio** con anillo de días transcurridos desde el último lavado, estado del ciclo (en rango / próximo / atrasado) y próximo lavado estimado.
- **Registro de lavados** con fecha y hora, tipo (completo, co-wash, solo aclarado, post-tratamiento), temperatura del agua, confort del cuero cabelludo (1–5), caída percibida (1–3), productos y notas.
- **Registro de tratamientos** por tipo (hidratación, nutrición, reconstrucción, queratina).
- **Historial** filtrable con el intervalo real entre lavados y edición de cada registro.
- **Progreso**: gráfico de intervalos frente al objetivo, adherencia, racha, promedios, distribución por tipo y mapa de los últimos 28 días.
- **Plan de cuidado** contextual que cambia según el estado real de tus datos.
- **Ajustes**: frecuencia objetivo, plan de tratamiento (inicio, duración, sesiones por semana) y exportación/importación de copias en JSON.
- **PWA**: instalable y funcional sin conexión. Los datos viven en `localStorage` del dispositivo.

## Uso local

Al ser estática solo necesita un servidor HTTP simple (el service worker no funciona con `file://`):

```bash
python -m http.server 8080
```

Abre `http://localhost:8080`.

## Publicación en GitHub Pages

1. Sube el repositorio a GitHub.
2. En **Settings → Pages**, selecciona la rama `main` y la carpeta `/ (root)`.
3. La app queda disponible en `https://<usuario>.github.io/<repositorio>/`.

## Estructura

```
index.html              Estructura y vistas
styles.css              Sistema visual (tema oscuro, responsive)
app.js                  Estado, cálculos y renderizado
manifest.webmanifest    Metadatos de instalación
sw.js                   Cache offline
icon.svg                Icono vectorial
icons/                  Iconos PNG (192, 512 y maskable)
tools/make_icons.py     Generador de iconos sin dependencias
```

## Datos y privacidad

Todo se guarda en el navegador del dispositivo. No hay analítica, ni cuentas, ni envío de información a terceros. Para mover los datos entre dispositivos, usa **Ajustes → Exportar** y luego **Importar**.

## Aviso

Capil es una herramienta de seguimiento personal. No diagnostica ni sustituye la valoración de un dermatólogo o tricólogo.
