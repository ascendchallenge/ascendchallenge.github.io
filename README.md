# ASCEND Challenge, Brasil 2027

App del reto: 75 puntos de composición corporal y 25 de deporte. HTML, CSS y JavaScript, sin compilación ni dependencias instaladas.

## Abrirla en tu computadora

    python3 -m http.server 8000

Luego entra a http://localhost:8000. Sin configurar la base funciona en **modo local**: los datos quedan solo en ese navegador.

## Publicarla en GitHub con datos compartidos

GitHub Pages muestra la app. Los registros, fotos y PDF viven en Supabase, porque GitHub Pages no guarda datos.

1. Crea un proyecto en Supabase y corre `supabase/setup.sql` en el editor SQL. Ahí mismo queda cerrado el registro de otras personas.
2. Publica la función `supabase/functions/crear-clave`. Se usa una vez, con un enlace que termina en `#crear=` y un código. `CODE` es la huella SHA-256 de ese código.
3. Al abrir ese enlace, una persona del grupo elige la **clave del grupo**. No se escribe en ningún archivo.
4. Pon la dirección del proyecto y la clave pública (publishable) en `js/config.js`, con `live: true`.
5. En GitHub: Settings, Pages, Deploy from a branch, `main`, carpeta raíz.

En cada publicación sube el número de `build` y de `?v=` en `index.html` con `sh tools/version.sh`. Las apps instaladas se actualizan solas al volver a abrirlas.

La misma app también corre como artefacto de Claude, con su propia base.

## Archivos

| Archivo | Qué hace |
|---|---|
| `js/rules.js` | Fórmulas, topes, repeticiones, podios, desempate y reglas por votar |
| `js/catalog.js` | Disciplinas, claves de equivalencia y puntos base |
| `js/store.js` | Guardado de datos: artefacto de Claude, nube o local |
| `js/cloud.js` | Conexión con Supabase: clave del grupo, registros y archivos |
| `js/config.js` | Dirección y clave pública de la base |
| `supabase/setup.sql` | Tablas, permisos y carpeta privada de archivos |
| `js/importer.js` | Lectura de informes PDF o capturas, en el mismo dispositivo |
| `vendor/ocr` | Lector de texto en imágenes (Tesseract, licencia Apache 2.0) |
| `js/install.js` | Tutorial para agregarla al teléfono |
| `js/charts.js` | Gráficas de tendencia |
| `js/figure.js` | Figura del cuerpo con la forma de cada persona |
| `js/app.js` | Pantallas y formularios. Las fechas del reto están en `DEFAULTS` |
| `tests/rules.test.js` | Casos de prueba del reglamento: `node tests/rules.test.js` |

## Privacidad

Aquí va solo el código. No subas mediciones, fotos, PDF ni exportaciones: `.gitignore` bloquea los formatos usuales.
La base solo responde a quien entra con la clave del grupo. Dentro, elegir quién eres no lleva contraseña: los cuatro pueden ver y editar todo.
Nunca escribas en el código la clave del grupo ni una clave `secret` o `service_role`.

## Fuentes de medición

Puntúan el % de grasa y la masa libre de grasa (bioimpedancia), la cintura (cinta, ISAK) y el pliegue abdominal (plicómetro, ISAK). Lo demás del informe es referencial. Cada medición guarda su fuente en `src`. El lector de informes nunca toma cintura ni pliegue de un informe de bioimpedancia.
