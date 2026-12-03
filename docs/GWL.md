# Galicia Whoop League · Top 16 con repesca

En **Evento → Configuración → Formato de finales** se puede elegir eliminación simple o GWL. Al seleccionar GWL se cargan cuatro puestos, una vuelta para clasificar y dos avances por manga. Estos tres valores son editables; siguen accediendo los 16 mejores de la clasificación configurada. El número de vueltas de las finales sigue siendo configurable.

El cuadro empieza al 85 % y permite ampliar/reducir con los botones o la rueda sobre el mapa. Mantener pulsado el botón izquierdo sobre el mapa permite arrastrarlo en cualquier dirección, sin activar los botones de las mangas. El zoom mantiene el punto bajo el cursor y las conexiones alineadas con los puestos; fuera del mapa la rueda desplaza la página. Las rutas pendientes también se resaltan al pasar el ratón directamente sobre sus líneas.

El cuadro separa las columnas para dejar espacio a las rutas de cada puesto. Las líneas discontinuas muestran destinos pendientes; al confirmar el resultado se convierten en líneas continuas que conectan la fila del piloto con su puesto de destino, incluso al ordenar por llegada o corregir una parrilla. Cada piloto mantiene su color durante el cuadro. Al pasar el ratón sobre su fila se resaltan sus rutas. Las esquinas tienen un redondeo suave. Las conexiones que saltan rondas continúan rectas por el espacio libre y giran junto al destino; si encuentran un recuadro, usan el hueco libre más cercano. El comportamiento sirve también para eventos guardados anteriormente y cuadros personalizados.

## Entrenamientos y clasificación por rondas

El programa nuevo adapta el patrón de los ejemplos de Marín a los inscritos del evento: cada ronda completa incluye una salida de cada piloto. Los grupos se equilibran según la capacidad, por ejemplo, 22 inscritos a cuatro puestos generan seis mangas de 4, 4, 4, 4, 3 y 3 pilotos. Las siguientes rondas buscan variar compañeros y puestos, reduciendo repeticiones. El reparto prioriza los pilotos pendientes y busca reducir los compañeros y puestos repetidos.

Los canales siguen el orden configurado en los puestos del evento; no se fija ninguna combinación de frecuencias por ser GWL. Al cambiar de puesto, el piloto usa el canal de ese puesto. Los campos de configuración siguen indicando **mangas totales**, no rondas. Si el total termina a mitad de ronda, **Añadir manga** continúa con los inscritos pendientes antes de iniciar la siguiente. La propuesta se puede editar. Entrenamientos y Clasificación agrupan las tarjetas por ronda, con todos los grupos en una fila, un encabezado de ronda y páginas de cuatro rondas; la última muestra las restantes. En Marín son seis grupos por ronda. Las tarjetas muestran ronda y grupo, y los programas ya guardados se conservan; el nuevo reparto se usa para programas nuevos y salidas adicionales.

## Parrillas y cruces

Se utiliza el orden de puestos del cuadro GWL facilitado para este proyecto:

| Bloque | Posiciones de clasificación, en orden de puesto |
| --- | --- |
| A | 1, 16, 8, 9 |
| B | 2, 7, 10, 15 |
| C | 3, 6, 11, 14 |
| D | 4, 5, 12, 13 |

Los bloques se disputan antes de Winners y Losers. Los puestos siguientes se refieren al resultado de cada manga, no a la clasificación inicial.

| Manga | Puestos de origen |
| --- | --- |
| W1 | 1.º A, 1.º C, 2.º B, 2.º D |
| W2 | 1.º D, 1.º B, 2.º C, 2.º A |
| L1 | 3.º A, 3.º C, 4.º B, 4.º D |
| L2 | 4.º A, 3.º B, 4.º C, 3.º D |
| W3 | 1.º W1, 2.º W1, 1.º W2, 2.º W2 |
| L3 | 1.º L1, 2.º L2, 3.º W1, 4.º W2 |
| L4 | 1.º L2, 2.º L1, 3.º W2, 4.º W1 |
| L5 | 1.º L3, 2.º L3, 1.º L4, 2.º L4 |
| L6 | 3.º W3, 4.º W3, 1.º L5, 2.º L5 |
| F1 | 1.º W3, 2.º W3, 1.º L6, 2.º L6 |

L2 sigue el cuadro, según la preferencia del organizador; el texto del reglamento intercambia sus puestos primero y cuarto. Los canales se toman de los puestos configurados al crear el evento. Para reproducir también las frecuencias del cuadro, configurar previamente R1, R2, R6 y R8 en esos cuatro puestos.

Las fases se cargan en orden: A–D; W1/W2/L1/L2; W3/L3/L4; L5; L6; F1 y, cuando corresponda, F2 y F3. Se muestran las parrillas futuras a medida que se conocen sus pilotos. Las flechas distinguen los recorridos de Winners y Losers.

## Gran final

Los cuatro finalistas participan en cada manga. Un piloto procedente de W3 necesita una victoria; uno procedente de L6 necesita dos victorias propias, que pueden ser no consecutivas. Como máximo se disputan tres mangas. F2 y F3 solo se habilitan cuando hacen falta y conservan los mismos cuatro finalistas.

El campeón recibe el primer puesto. Los demás se ordenan por los puntos acumulados en las mangas finales: 4, 3, 2 y 1 por posición. Un empate se resuelve por la vuelta rápida de clasificación; si también coincide, se conserva la posición de clasificación previa.

## Puntos de liga

Por posición final del 1.º al 16.º: **25, 22, 20, 18, 16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2**.

Para comparar terceros o cuartos de mangas paralelas L1/L2 y L3/L4 se aplica el apartado 5 del reglamento: más vueltas, menor tiempo total de esas vueltas y mejor posición de clasificación. Este apartado específico prevalece sobre la referencia resumida a vuelta rápida de la sección de repesca.

## Incidencias y guardado

- Un empate de llegada en cualquier puesto requiere confirmar el orden completo con el lápiz. No se sortea un cruce por identificador de piloto.
- Las mangas por vueltas necesitan suficientes pilotos que hayan completado el objetivo para resolver automáticamente el avance. Se puede validar una decisión del organizador desde el orden oficial.
- Se pueden editar parrillas pendientes o repetir mangas de la fase actual conservando los intentos anteriores. Las fases que ya alimentaron otra fase quedan cerradas.
- No se pueden eliminar mangas necesarias del cuadro GWL. Para una incidencia se utiliza repetir, corregir el orden o editar la parrilla pendiente.
- El cuadro, los órdenes oficiales, los resultados y las victorias se incluyen en el guardado habitual del evento, tanto local como en el ESP32 conectado. No hace falta cambiar el firmware 0.3.0 para este formato.

El formato de eliminación simple y los eventos anteriores conservan su comportamiento.


## Variantes personalizadas

El cuadro de las tablas anteriores se utiliza con cuatro pilotos por manga y dos avances. Cambiar solo el número de vueltas de clasificación modifica la puntuación, sin cambiar esos cruces.

Al elegir tres pilotos por manga o un número de avances distinto de dos, se muestra **Repesca personalizada**. Se generan rondas Winners y Losers adaptadas a los 16 clasificados. Los pilotos que salen de Winners se incorporan a la siguiente ronda de repesca junto con sus supervivientes. En cada manga avanzan como máximo los participantes menos uno, para evitar rondas que no eliminen a nadie. Los supervivientes finales de Winners y Losers forman una final que respeta el máximo de puestos elegido.

Se mantiene una victoria necesaria desde Winners o dos desde Losers. Los puntos de liga corresponden a las posiciones 1–16 de la tabla habitual. En la variante personalizada, los eliminados se ordenan por ronda alcanzada; entre mangas paralelas, por puesto de llegada, vueltas, tiempo total y posición de clasificación. Esto es una adaptación del formato, no el cuadro oficial del documento.

Los valores personalizados se guardan en el evento y se recuperan con él; no se sustituyen de nuevo por los valores predeterminados al guardar. Al seleccionar el formato en un evento nuevo se vuelve a cargar el preset 4/1/2.


## Programa exacto de un evento

En **Evento → Configuración → Orden de las mangas → Importar programa fijo** se puede cargar un archivo con las rondas, grupos y nombres ordenados. Se comprueba que cada ronda contiene a todos los inscritos una vez y que los grupos caben en los puestos configurados. Solo se aplica antes de disputar el evento.

El programa conserva la cantidad de mangas ya creadas y sus identificadores, actualizando sus parrillas al prefijo importado. **Añadir manga** continúa con la siguiente entrada y se detiene al terminar el documento. Los canales mantienen el orden configurado en los puestos. La asignación manual sigue disponible. El programa y su copia anterior viajan con el evento en el almacenamiento del navegador, la exportación y la copia del ESP32. **Restaurar programa anterior** recupera las parrillas previas; se puede alternar entre ambos programas mientras no haya salidas disputadas.

El archivo tiene `schema: 1`, `kind: "laptimer-fixed-program"`, `name`, `practice` y `qualifying`. Cada fase es una lista de rondas; cada ronda contiene grupos, y cada grupo contiene los nombres de sus pilotos en orden de puesto. El archivo debe coincidir con los inscritos del evento. Los programas concretos de cada organizador son datos del evento y no se incluyen en el código público.

El botón **Pantalla completa**, junto al zoom, amplía el mapa a toda la pantalla manteniendo el arrastre y el zoom. Se sale con el mismo botón o con Esc.
