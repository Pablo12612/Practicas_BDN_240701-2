# AeroSchema · Diccionario + diagrama EER de `db_test_7bb`

Aplicación web estática para explorar el respaldo `db_test_7bb.sql` desde dos vistas sincronizadas:

- **Diccionario de datos**: explicación en español de cada tabla y columna, tipos exactos, llaves, reglas, valores de ejemplo, conteos de filas y relaciones descritas en lenguaje natural.
- **Diagrama EER interactivo**: lienzo infinito con zoom, paneo, auto-organización, nodos arrastrables, campos colapsables, cardinalidades con pata de gallo, minimapa y búsqueda de entidades o campos.

Las dos vistas se comunican: desde una ficha del diccionario puedes saltar al diagrama (la entidad se centra y se ilumina), y desde una relación o una tabla del diagrama puedes volver a su ficha completa.

## Abrir la aplicación

No requiere compilación ni dependencias.

1. Abre `schema-explorer/index.html` directamente en el navegador, o
2. Sirve la carpeta con cualquier servidor estático:

```powershell
cd schema-explorer
python -m http.server 8765
```

Luego visita `http://127.0.0.1:8765/`.

## Datos ya generados

El respaldo fue analizado y el resultado quedó guardado en:

- `schema.json`: estructura cruda extraída del dump (tablas, columnas, llaves, conteos y muestras).
- `data.js`: dataset enriquecido que consume la interfaz (`window.DB`), con textos funcionales en español, agrupación por áreas de negocio, relaciones, tarjetas N:M y hallazgos.

Resumen del esquema: **25 tablas**, **196 columnas**, **31 relaciones** (30 FK declaradas + 1 inferida), **92,259 filas** contadas desde los `INSERT`, **7 tablas con datos** y **18 vacías**.

## Regenerar los datos

Desde `schema-explorer/`:

```powershell
node scripts/parse-sql.js "C:\Users\ti_la\Desktop\db_test_7bb.sql" schema.json
node scripts/build-data.js
```

`parse-sql.js` acepta un dump MySQL/MariaDB y produce el JSON estructural. `build-data.js` lee `schema.json`, aplica la capa de negocio y escribe `data.js`.

## Estructura

```
schema-explorer/
├─ index.html
├─ data.js
├─ schema.json
├─ css/
│  ├─ base.css          # atmósfera, dock, tipografía, componentes base
│  ├─ dictionary.css    # hero, estadísticas, índice, fichas y columnas
│  ├─ diagram.css       # lienzo, entidades, aristas, popover, minimapa
│  └─ responsive.css    # adaptación a tablet y móvil
├─ js/
│  ├─ core.js           # estado compartido, helpers, ruteo y ayuda
│  ├─ dictionary.js     # búsqueda, filtros, fichas y navegación
│  ├─ diagram.js        # layout, cámara, aristas e interacciones del EER
│  └─ app.js            # arranque
└─ scripts/
   ├─ parse-sql.js
   └─ build-data.js
```

## Atajos y gestos

- `/` enfoca el buscador de la vista activa.
- `?` abre la ayuda; `Esc` cierra o limpia.
- `1` y `2` cambian entre diccionario y diagrama.
- En el diagrama: rueda = zoom, arrastrar el fondo = mover el lienzo, arrastrar una cabecera = mover la entidad, clic en una línea = detalle de la relación.
- Botones del lienzo: centrar todo, auto-organizar por áreas, expandir o contraer todos los campos.

## Notas del análisis

- `tbd_products_categories.product_ID` no declara FK hacia `tb_products`; la relación se muestra como **inferida** y se justifica por los datos y el nombre de la columna.
- Las tablas puente usan una PK compuesta y se presentan como entidades asociativas N:M.
- `tbc_categories` y `tbd_address_components` tienen relaciones jerárquicas (padre → hijo).
- El dump contiene `0000-00-00 00:00:00` en tablas puente y la columna `avalaible_date` (error tipográfico conservado desde el esquema original); ambos puntos se señalan en la ficha correspondiente.
- Las 18 tablas sin filas se muestran con su estructura completa y la insignia «Vacía».
