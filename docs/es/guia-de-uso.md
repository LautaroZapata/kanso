# Kanso — Guía de uso

[← Índice de docs](README.md) · [User guide (EN)](../en/user-guide.md)

---

## Instalación (Windows)

1. Ejecutá el instalador NSIS (`Kanso_<versión>_x64-setup.exe`) en Windows 10/11 de 64 bits. Se instala solo para tu usuario (no requiere permisos de administrador).
2. Como la app no cuenta todavía con firma digital comercial, Windows SmartScreen puede mostrar **"Windows protegió su PC"**. Hacé clic en **Más información → Ejecutar de todas formas**.
3. En el primer arranque normal (no debug), Kanso activa automáticamente **Iniciar con Windows** (`--autostart`) y queda silenciosamente en la bandeja del sistema.
4. Para actualizar desde una versión anterior, instalá encima: tu base de datos SQLite se conserva y se migra automáticamente.
5. Para desinstalar: **Configuración de Windows → Aplicaciones → Kanso → Desinstalar**.

---

## Abrir y moverte por el panel

- Presioná **`Alt + K`** desde cualquier programa (o hacé clic izquierdo en el ícono de Kanso en la bandeja del sistema) para mostrar u ocultar el panel.
- El panel se acopla siempre al **borde derecho del monitor donde está el cursor**, ocupando toda la altura del área de trabajo.
- Hacé clic derecho en el ícono de la bandeja para mostrar/ocultar, fijar en pantalla, activar/desactivar el inicio con Windows o salir por completo.
- Podés alternar entre dos vistas desde el encabezado:
  - **Compacta (`430 px`):** Columnas apiladas y colapsables.
  - **Ancha (`840 px`):** Vista Kanban en columnas lado a lado.

---

## Columnas y tareas

### Columnas

- Columnas iniciales: **Por hacer**, **En curso** y **Hecho** (marcada como columna de archivado automático).
- Agregá columnas con **+ Nueva columna**.
- Hacé doble clic en el título de una columna para renombrarla.
- Desde el menú **`⋯`** podés cambiar el color del indicador, limpiar tarjetas activas, abrir el historial (en **Hecho**) o eliminar la columna (siempre se conserva al menos una columna activa).

### Crear tareas

- Presioná **`N`** (crea la tarea en la primera columna activa) o hacé clic en **`+`** en cualquier columna activa.
- Escribí el título y, si querés, la descripción multilínea, prioridad y fecha límite.
- Guardá con `Enter` en el título o con `Ctrl + Enter` en la descripción. `Esc` cancela.

### Ver, editar y copiar tareas

- **Un clic** en una tarjeta expande la descripción completa y muestra la barra con **Copiar** y **Editar**.
- **Doble clic** en una tarjeta abre el modo edición (si hacés doble clic sobre la descripción, el foco va directo al área de texto).
- En modo edición podés cambiar:
  - Título y descripción
  - Prioridad: `Sin`, `Baja`, `Media`, `Alta`, `Urgente`
  - Fecha límite opcional mediante la rueda de día/hora/minutos o accesos rápidos (`+1 h`, `Hoy 18:00`, `Mañana 9:00`, `Lunes 9:00`)
  - Color pastel (`Sin color`, `Índigo`, `Verde`, `Ámbar`, `Rojo`)
  - Eliminar tarjeta
- **Copiar contenido de la tarea:** Hacé clic en **Copiar** desde una tarjeta expandida, desde el encabezado del modo edición (copia el borrador actual) o desde una tarjeta expandida en el historial.
  - Copia `título` + línea en blanco + `descripción` (o solo `título` si no tiene descripción).
  - El botón cambia brevemente a **Copiado** para confirmar.

### Completar y archivar tareas

- Podés completar una tarea de tres maneras:
  1. Clic en el botón **`✓`** al pasar el mouse o enfocar una tarjeta.
  2. Arrastrar y soltar la tarjeta sobre la columna **Hecho**.
  3. Clic en **Hecha** desde una ventana de alerta vencida.
- Las tareas completadas se archivan automáticamente y aparece un aviso temporal abajo con **Deshacer** e **Historial**.

---

## Historial (tareas archivadas)

- Presioná **`H`**, tocá el ícono de historial en el encabezado o usá **Ver historial** en la columna **Hecho**.
- Las tareas se agrupan por día de finalización (**Hoy**, **Ayer** o fecha).
- Buscá por título, descripción o nombre de la columna original.
- Hacé clic en una tarea archivada con descripción para expandirla y usar **Copiar**.
- Podés restaurar tareas al tablero, borrar entradas puntuales o vaciar todo el historial.

---

## Fechas límite y alertas persistentes

- Un proceso en segundo plano compara las fechas límite contra el reloj del sistema cada **2 segundos**.
- Cuando vence una tarea, se abre una ventana persistente siempre visible en la esquina inferior derecha (hasta **4** simultáneas) con un aviso sonoro breve.
- Acciones en la ventana de alerta:
  - **Hecha:** Completa y archiva la tarea.
  - **10 min / 1 h:** Pospone la alerta.
  - **Ver tablero:** Abre el panel principal de Kanso.
  - **Cerrar (`×` o `Alt + F4`):** Descarta la alerta para esa fecha límite.
- Si cambiás la fecha límite de una tarjeta, se reinicia su estado de descarte/posposición y la alerta vuelve a quedar armada.

---

## Ajustes y datos locales

Abrí **Ajustes** desde el ícono de controles del encabezado:

| Ajuste | Valor inicial | Descripción |
| --- | --- | --- |
| **Atajo global** | `Alt+K` | Atajo para mostrar/ocultar desde cualquier app (presets o grabación manual) |
| **Iniciar con Windows** | Activado al inicio | Inicia Kanso oculto en la bandeja con `--autostart` |
| **Ocultar al hacer clic afuera** | Activado | Se repliega al perder el foco si no está fijado |
| **Apariencia** | Oscuro | Alterna entre tema oscuro y claro |
| **Fijar en pantalla** (encabezado/bandeja) | Desactivado | Mantiene el panel visible aunque hagas clic afuera |

Todos los datos y ajustes se guardan localmente en:

```text
%APPDATA%\com.kanso.kanso\kanso.db
```

En la parte inferior de Ajustes se muestra la ruta exacta del archivo en tu equipo.
