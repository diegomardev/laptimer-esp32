# Pruebas de firmware 0.2.0 · 2 de diciembre de 2026

Placa física: ESP32-C5HF4 rev. 1.2, 4 MB de flash XMC, sin PSRAM,
USB nativo Serial/JTAG. Firmware base widscan58 0.9.0; derivado Laptimer 0.2.0.
El firmware original completo se copió antes de escribir. Esa copia privada no
se publica porque puede contener configuración de la placa.

## Comprobado

- Compilación ESP-IDF 5.5.5 / pioarduino 55.03.312-1. Binario de aplicación:
  aproximadamente 698 KB. Las comprobaciones del enlazador mantienen IRAM,
  datos y BSS fuera del banco SRAM reservado para la captura RF.
- Grabación por USB, verificación de hash de esptool y arranque en la placa.
  Escrituras separadas en 0x2000, 0x8000 y 0x10000, sin borrado completo.
- 24 pruebas DSP heredadas: FFT, métricas, niveles, detector y planificador,
  ejecutadas en el ordenador, sin fallos.
- Motor de cronometraje C bajo AddressSanitizer y UndefinedBehaviorSanitizer:
  primer máximo de una meseta, vuelta corta, cierre al expirar el tiempo,
  salida individual/conjunta, objetivo de vueltas, ocho puestos, orden de
  pasos manuales y picos, umbrales en directo, validación y fallo de persistencia.
- En la placa: carreras por tiempo, entrenamiento al primer paso, final por
  vueltas y ocho puestos. Pasos **manuales** para comprobar reloj, reglas,
  vuelta mínima y umbrales; no se presentaron como cruces RF de drones.
- Recepción real de 24.762 tramas: 7.872 métricas, 1.574 espectros,
  15.156 muestras con instante de captura y 160 telemetrías. Cero errores CRC.
- Barrido sostenido durante 30 segundos: sin nuevas pérdidas de salida ni errores
  de captura. Aproximadamente 45–50 rotaciones/s, ocho canales, FFT 1024,
  14.468 bytes de heap libre en la telemetría final. No es una garantía de tasa
  constante para otras configuraciones. El contador de pérdidas acumulado ya
  incluía tramas enviadas cuando el puerto estaba cerrado en pruebas anteriores;
  el incremento durante el tramo sostenido fue cero.
- Lectura paginada del registro en flash y comparación con eventos recibidos.
- Reinicio forzado por USB con una manga activa: cambia el identificador de
  arranque, la manga queda interrumpida y se recuperan los mismos **71 eventos**
  de la última batería (incluidas las cuatro vueltas de la manga interrumpida).
- El parser JavaScript de la web procesó la captura física de 1.495.282 bytes
  fragmentada en trozos distintos: cero errores CRC y reconstrucción coherente
  de cuatro sesiones completas. Deduplicación comprobada.
- Pruebas web: reglas existentes, clasificación, cuadro, revisión, CSV, idioma
  y nuevos casos de protocolo USB, fragmentación, CRC, origen y recuperación.
  Transporte Web Serial probado con un puerto simulado; la captura real anterior
  prueba además el mismo formato de la placa con el parser de la web.
- Recorrido físico desde GitHub Pages en Chrome: preparar placa, instalar los
  tres binarios, verificar la escritura por lectura y conectar al cronómetro.
  La cabecera muestra «Conectado ESP32 C5» y el analizador recibe señal RF real
  (398 barridos en la comprobación), sin errores ni avisos en la consola.

## Correcciones surgidas durante las pruebas

El límite de SRAM del C5 requirió trasladar el buffer de entrada de comandos al
heap, sin reducir ni invadir la memoria de captura. Una prueba física detectó
una pila insuficiente en la tarea de cronometraje al emitir el fin automático.
Se aumentó de 2 KB a 4 KB; se repitió la batería completa y pasó correctamente.

La prueba del instalador web reprodujo un fallo de conexión tras grabar: el
reinicio del SDK no generaba un pulso real de RTS. Se añadió un pulso de 120 ms
con DTR desactivado y liberación del puerto, seguido de consultas de disponibilidad
al firmware durante hasta ocho segundos antes de activar el protocolo de datos.
El ciclo completo de flasheo, verificación y conexión pasó con la corrección,
sin desconectar físicamente el USB. Las pruebas automatizadas cubren arranque
demorado, errores explícitos y liberación del puerto incluso si falla el reinicio.

## Pendiente de prueba física

- Cruces reales de drones/VTX por una meta y comparación con un reloj de referencia.
  En las pruebas de banco el nivel normalizado observado fue 10–31, sin VTX confirmado.
- Corte físico de alimentación durante una escritura, almacenamiento lleno y
  desgaste a largo plazo. Se verificó recuperación tras reinicio; no se afirma
  haber realizado una prueba de corte eléctrico durante programación de flash.
- Pruebas largas y mediciones de alcance, antena, interferencias y potencia.

## Repetir las comprobaciones automatizadas

```sh
npm test
npm run check
npm run test:firmware
```

La última orden requiere un compilador C y descomprime el archivo de fuentes si
`firmware/` no existe. La compilación del firmware completo se explica en su README.

## Almacenamiento del evento · firmware 0.3.0

- Compilación física ESP32-C5: aplicación de 701.104 bytes; partición de aplicación
  de 1 MiB, zona de eventos de 960 KiB y registro de vueltas de 2 MiB.
- Pruebas C con ASan/UBSan: interrupción en cada byte de una escritura, rotación
  de bancos interrumpida, CRC, revisión base y límites. Se conserva la copia anterior.
- Pruebas JavaScript: compresión, esquema, exclusión de señal RF, conflictos de
  revisiones, transferencias por fragmentos, confirmación y lectura íntegra.
- Prueba física por USB: versión desactualizada rechazada; carga incompleta
  rechazada; reinicio con RTS durante una sustitución incompleta conserva la
  versión confirmada; lectura de 3.773 bytes idéntica a la entrada. El registro
  de vueltas conserva su cursor (191) durante estas pruebas de almacenamiento.
- Medición sintética: 20 pilotos y perfiles, 5 mangas de entrenamiento y 20 de
  clasificación, 800 vueltas: 115.743 bytes JSON y 3.773 bytes gzip. Una copia
  admite 491.456 bytes comprimidos; quedan 487.683 bytes con esta prueba.
- Interfaz local comprobada en español e inglés; web publicada en Chrome
  conectada al ESP32-C5. Se resolvió el conflicto con el ensayo de banco enviando
  la copia existente del navegador a la placa, con confirmación en flash.
- Copia real recuperada por USB desde un cliente independiente: 14.058 bytes
  comprimidos, CRC verificado y validación del esquema con el mismo módulo de la
  web en un proceso Node nuevo. Contiene 24 pilotos, dos eventos y 42 mangas; el
  evento activo se conserva. No incluye histórico RF. Este navegador aún no tenía
  perfiles guardados; la prueba sintética anterior sí incluye 20 perfiles.
- La prueba publicada detectó un diálogo modal dentro de Ajustes oculto; se
  corrigió mostrando primero esa sección. Aviso y resolución comprobados después
  de publicar la corrección. No se ha usado físicamente un segundo ordenador.

El reinicio por RTS no equivale a un corte eléctrico durante una escritura. Las
mediciones sintéticas no predicen el tamaño de cualquier evento real. El evento actual del usuario
ya se ha sincronizado con la placa y se conserva también en el navegador.

## Archivo limitado de señal · web 0.3.1

Pruebas automatizadas de compresión sin pérdida de muestras, umbrales y tiempos;
recuperación después de transferir el espacio de trabajo; límites por bytes y
sesiones; prioridad de metadatos; ausencia de duplicados; identificación de
intentos; señales parciales; CRC; expansión acotada; compatibilidad con copias
antiguas y copia de mangas antiguas fuera de los últimos 30 históricos libres.

Interfaz de límites y archivo masivo comprobada localmente, seguida de una prueba
de escritura y lectura física por USB. Las capturas y mediciones del evento
del usuario se mantienen fuera del repositorio público.

La reconexión reconstruye los tiempos nativos y repone la señal archivada antes
de guardar ese resultado, evitando que un buffer nuevo vacío oculte su gráfica.

## Formato GWL

`test/gwl.test.mjs` simula el Top 16 completo: bloques y todos los cruces, eliminación y puntuación de los 16 puestos, victoria inmediata desde Winners, dos victorias desde Losers (incluidas no consecutivas), desempates del podio y entre mangas paralelas, incidencias, repeticiones, correcciones de parrilla y recuperación del evento mediante el mismo gzip utilizado por el almacenamiento USB. También comprueba que un evento con menos de 16 tiempos válidos no cree un cuadro parcial.

Verificación de interfaz con datos sintéticos aislados: selector de formato, campos fijos GWL, edición del orden oficial y propagación a los cruces, segunda manga final tras victoria Losers, puntos de liga, traducción y presentación del cuadro. Las pruebas locales no sustituyen carreras reales con todos los drones en pista.


## Rendimiento en directo · 0.4.1

`test/live-performance.test.mjs` comprueba que las notificaciones de vueltas no consulten ni serialicen el evento para sincronizarlo durante la manga, que la capa USB rechace escrituras de evento si la placa está corriendo y que se desbloquee el guardado después. Incluye la pausa del analizador sin descartar el barrido anterior, checkpoints compactos sin copiar 200.000 muestras, reconstrucción incremental del respaldo del simulador y confirmación/error del worker. La prueba de transporte verifica `SPEC 0` antes de `LT START`, conservando `SCAN START` para el RSSI.

La regresión que impedía desplegar procedía de una actualización posterior que sustituyó la integración de históricos por versiones antiguas de `board-store.mjs` y otros módulos; los tests todavía importaban `fitWorkspace`. Se recupera la integración junto con las mejoras, conservando el historial Git. No se suprimen las pruebas de históricos.

### Comparación sintética en Chrome

Con el mismo historial artificial de 100.000 muestras y una sesión de 18 segundos en dos orígenes locales separados:

| Medida de tareas JavaScript durante la manga | Versión anterior | Versión corregida |
| --- | ---: | ---: |
| Tareas superiores a 50 ms | 25 | 1 |
| Mayor tarea | 1.013 ms | 57 ms |
| Escrituras de evento durante la manga | 0 | 0 |
| Salida de espectro desactivada | No | Sí |

La prueba corregida recibió 3.564 muestras nuevas y 272 eventos de paso, conservó la edición de umbrales y confirmó una nueva copia al finalizar. La versión anterior reprodujo pausas aun sin transferencias grandes durante esa sesión concreta: el guardado local y la actualización de la interfaz bastaban para bloquear el hilo. Se probaron por separado los guardas que impiden transferencias grandes durante la carrera.

La medición utiliza una fuente USB sintética ejecutada en el navegador; no mide pérdidas de radio ni precisión física. El navegador puede espaciar animaciones por ventanas ocluidas, por lo que estos resultados no se presentan como una garantía de FPS. La prueba prolongada previa de la versión corregida verificó 18.204 muestras, 1.496 eventos y ninguna escritura de evento durante la manga. Queda pendiente repetir con placa y drones reales.


## Edición rápida de sesión libre · 0.4.2

`test/free-pilots.test.mjs` comprueba sustitución por un inscrito inactivo, intercambio de pilotos activos conservando los canales de los puestos, selección por banda/canal y MHz manuales, perfiles de calibración por piloto/frecuencia y rechazo atómico de frecuencias ocupadas o selecciones caducadas.

Interfaz local: dos lápices por tarjeta en sesión libre, intercambio de pilotos, MHz actualizados en el desplegable, mensaje de frecuencia duplicada sin cerrar el editor, traducción al inglés, bloqueo durante la sesión y conservación de la sesión terminada en el historial tras preparar otra con un canal diferente.


## GWL configurable · 0.4.3

Se prueban la conservación de capacidad, vueltas de clasificación y avances elegidos, y 48 torneos completos adicionales con combinaciones 3/1, 3/2, 4/1 y 4/3. Cada manga respeta su capacidad y avanza sin duplicar ni perder participantes; los 16 puestos y sus puntos se conservan al recuperar el evento desde JSON. El preset oficial 4/2 mantiene sus cruces originales y admite clasificación por varias vueltas.


## Pilotos por evento, mangas adicionales y rutas GWL · 0.4.4

- `test/pilot-roster.test.mjs`: independencia entre sesión libre y eventos, perfiles/nombres, exportación e importación JSON, duplicados, errores sin mutación, recuperación del workspace comprimido, mangas adicionales tras resultados, propuestas equilibradas por fase y bloqueo de clasificación al crear finales.
- `test/gwl-connections.test.mjs`: rutas por puesto del cuadro oficial, actualización por identidad tras un resultado con orden invertido, eventos guardados sin metadatos nuevos, sustituciones manuales y cuadro de tres puestos/un avance.
- Chrome local con datos sintéticos: añadir manga de tres pilotos, selector libre/evento, importar un piloto, exportar la lista, modificar nombre y recuperarlo al recargar, cambiar canal de un puesto sin alterar sesión libre, volver al cronómetro con nombres/canales correctos, 16 rutas confirmadas al terminar los bloques, temas claro/oscuro e inglés. Consola sin errores en las vistas probadas.
- Se mantiene el firmware 0.3.0. No se conectó ni flasheó una placa para estas pruebas de interfaz.


## Rondas GWL adaptadas al número de inscritos · 0.4.5

- `test/gwl-schedule.test.mjs`: 18 casos con 16, 17, 20, 22, 23 y 32 inscritos a tres/cuatro puestos; cada piloto aparece una vez por ronda completa, grupos equilibrados y compañeros diferentes entre rondas. También se comprueban 24 entrenamientos/60 clasificaciones para 22 pilotos, continuación de rondas parciales, prioridades de nuevos inscritos, eventos antiguos, reordenación manual y extensión desde configuración.
- Se preservan canales y frecuencias personalizados en su orden original. La generación no contiene nombres ni parrillas fijas de los documentos de ejemplo. Las propuestas se calculan antes de guardar y no alteran resultados existentes.
- El firmware permanece en 0.3.0; esta actualización no requiere flashear.

- Chrome local: evento GWL de 21 inscritos, dos rondas completas, tarjetas con ronda/grupo, y manga adicional de ronda 3. Se conservaron R2/R3/R5/R7 en su orden configurado, con consola sin errores y etiquetas en español e inglés.


## Conexiones del cuadro · 0.4.6

Comprobación local con datos sintéticos: esquinas de ocho píxeles, limitadas por los segmentos cortos, y conexiones que saltan rondas continuando a la altura del piloto cuando hay espacio libre. Las cuatro rutas desde W3 no suben sobre su fila de origen; giran junto a L6/F1. Se elimina el corredor y el margen superior reservado. Las conexiones evitan recuadros intermedios usando el hueco más cercano. Consola del navegador sin errores.


## Zoom y resaltado · 0.4.7

Comprobado en Chrome local con datos sintéticos: vista inicial al 85 %, botones y rueda bajando/subiendo entre 95 % y 79 %, conexiones alineadas con sus filas tras cambiar la escala, y resaltado de una línea pendiente mediante su área de interacción. Consola sin errores. Se retira el bloque para crear carreras demo de Pilotos y canales.


## Programas fijos por evento · 0.4.8

`test/fixed-program.test.mjs` comprueba ocho casos con pilotos sintéticos: parrillas y puestos exactos, continuación y límite del documento, referencias archivadas, validación atómica de nombres/rondas, protección de tiempos, recuperación del programa anterior, portabilidad del workspace comprimido y extensión desde configuración. Los documentos reales y sus listas de participantes quedan fuera del repositorio.

Prueba de interfaz en Chrome con un programa sintético: importación, propuesta y guardado de la octava manga en el orden esperado, y recuperación del programa anterior. Consola sin errores.

Arrastre probado con entrada nativa de Chrome: desplazamiento horizontal y vertical del mapa, liberación del gesto al soltar, rueda manteniendo el zoom y apertura normal del botón de editar una manga. Consola sin errores.


## Mangas agrupadas por ronda · 0.4.9

`test/heat-rounds.test.mjs` comprueba que las rondas completas no se dividen en los antiguos límites de diez mangas, navegación a la ronda de una manga, diez rondas de clasificación, rondas parciales, programas antiguos, eliminaciones y conservación de las parrillas/tiempos sin mutar el evento. Al añadir una manga o abrir Ver mangas desde Carrera se selecciona su ronda.

Comprobado en Chrome con 22 pilotos sintéticos: seis grupos juntos en entrenamiento, salto a la segunda ronda, selector hasta la décima ronda de clasificación, modo claro e inglés, y navegación a una quinta ronda al añadir la manga 25. Consola sin errores.

## Filas de grupos y varias rondas · 0.4.10

Paginación de cuatro rondas completas, conservando las restantes en la última página. Pruebas de límites de cero a diez rondas, acceso a cada manga y conservación del orden y los datos. Cada ronda usa una única fila desplazable de grupos.

Comprobado en Chrome con 22 pilotos sintéticos: cuatro rondas de entrenamiento juntas, seis grupos en una sola fila por ronda, navegación de clasificación 1–4 / 5–8 / 9–10, última página completa, inglés y modo claro. Márgenes interiores del selector de pilotos, importación/exportación y canales alineados con el encabezado del panel. Consola sin errores.

## Navegación superior e inferior · 0.4.11

Selector horizontal alineado con los botones, con identificadores únicos por ubicación. La navegación inferior cambia de página y lleva al inicio de sus rondas.

Comprobado en Chrome: botones y selectores a la misma altura (39 px), paginación superior e inferior sincronizada, siguiente/anterior y selector inferior, límites de última página, salto al inicio de las nuevas rondas e inglés. Consola sin errores.

## Cabecera del evento · 0.4.12

Etiquetas superiores alineadas y fila inferior común para inscritos, selector de evento, estado de guardado y exportación. Controles de 44 px y adaptación del resumen a pantallas pequeñas.

Comprobado en Chrome con datos sintéticos: inscritos, selector, estado y botón comparten posición vertical y altura de 44 px, tanto en español/oscuro como en inglés/claro. Consola sin errores.

## Mapa de finales a pantalla completa · 0.4.14

La vista usa la API de pantalla completa del navegador, conserva el componente de evento al actualizar sus tarjetas y ofrece salida por botón o Esc. Se mantienen los controles de zoom y desplazamiento. Si el navegador bloquea la API nativa, se amplía dentro de la ventana y se restaura el desplazamiento de la página al cerrar.

Comprobado en Chrome con datos sintéticos: apertura nativa con entrada real, alternativa dentro de la ventana cuando se bloquea la API, zoom, salida por botón y Escape, restauración del desplazamiento de la página, español/oscuro e inglés/claro. Consola sin errores en las pruebas finales.

## Barrido RF manual · 0.4.15

La conexión desactiva la emisión del espectro antes de sincronizar el evento y el analizador queda detenido. La configuración de canales no habilita el espectro por defecto; el inicio manual lo solicita explícitamente. Las pruebas USB verifican los comandos al conectar, configurar, iniciar el barrido y comenzar una manga. La vista ignora espectros hasta el inicio manual.

## Restauración de la manga seleccionada · 0.4.16

Al arrancar se reconstruye explícitamente el contexto de la manga guardada. Un cursor de evento restaurado no implica que la instancia inicial del cronómetro ya contenga sus pilotos. Las sesiones interrumpidas siguen restaurándose antes de sincronizar el contexto y los resultados guardados no se sustituyen por una manga vacía.

## Reconexión USB al recargar · 0.4.17

La intención de conexión se conserva solo en la pestaña con sessionStorage y no forma parte del evento compartido. Se reutilizan puertos autorizados de identidad USB coincidente, sin abrir el selector ni elegir entre placas indistinguibles. Desconectar cancela la intención. Al recargar se libera el puerto anterior y se tolera una liberación tardía con reintentos breves. Pruebas de recarga, desconexión explícita, enumeración cancelada, permisos retirados, puertos ambiguos y almacenamiento no disponible.

## Revisión de rendimiento · web 0.4.18 y firmware 0.3.1

- Restauración selectiva: una señal completa ya presente no vuelve a descomprimirse; una señal pendiente sigue validando CRC, muestras y metadatos antes de aplicarse. Pruebas de referencias repetidas, archivos huérfanos y conservación de tiempos.
- Prueba sintética en Node 24, 21 sesiones, cuatro pilotos y 100.800 muestras, 253.428 bytes comprimidos: mediana de cinco restauraciones de señales ya completas, 111,31 ms antes y 7,59 ms después. Con señales ausentes: 99,03 ms antes y 107,07 ms después, restaurando las 21. No es una medición de toda la carga ni una garantía para otros ordenadores.
- Lecturas IndexedDB en paralelo, inicialización de vistas al abrirlas, menos sustituciones del reloj y ninguna simulación de espectro con el analizador oculto.
- «Ver estado de conexión» abre un diagnóstico de solo lectura y ya no desconecta el USB. Memoria, cola, errores y velocidad proceden de telemetría existente; los contadores de la placa son acumulados desde su arranque.
- Pausar o limpiar el analizador solicita SPEC 0; la lectura RSSI para cronometraje sigue activa.
- Firmware 0.3.1 compilado con ESP-IDF 5.5.5 y pioarduino 55.03.312-1. Binario de aplicación: 701.232 bytes. La tabla de particiones es idéntica a 0.3.0.
- Los eventos en directo ya persistidos se envían a la cola USB con espera cero; las lecturas explícitas del registro mantienen la entrega normal. No se suprime el guardado duradero de cada paso.
- Bloques de evento anunciados de 192 bytes; la web sigue usando 96 con firmware antiguo. Pruebas de transferencia en ambos tamaños y mitad de comandos para los mismos datos, verificación CRC y límites.
- Motor de cronometraje y almacén probados bajo AddressSanitizer y UndefinedBehaviorSanitizer.
- Revisión local en Chrome de Carrera, Evento, Pilotos, Analizador RF, Calibración, Historial y Ajustes; diagnóstico en español e inglés, claro y oscuro, cierre con Escape. Consola sin errores.


## Ganancia del receptor · web 0.4.19

- Deslizador solo en Calibración, rango 30–45, paso 1 y valor predeterminado 35.
- Ajuste con GAIN MANUAL y lectura GAIN? posterior antes de guardar la preferencia.
  Fallos, confirmación discrepante y desconexión a mitad de comando no guardan un
  valor supuesto. La reconexión de una manga activa conserva su sensibilidad.
- La preferencia viaja dentro de settings en la copia del evento. Se comprueba
  ida y vuelta, compatibilidad con copias antiguas y rechazo de valores inválidos.
- Revisión local en Chrome: español e inglés, estado desconectado, límites y paso,
  conservación del control al pausar gráficas y ausencia en el popup de umbrales.
  Consola sin errores. Veinte archivos de pruebas web y comprobación de sintaxis.


## Paneles de Calibración · web 0.4.20

Calibración por piloto a la izquierda y ganancia a la derecha, en una misma fila
con altura común. En pantallas de hasta 1100 px se apilan. Comprobados en Chrome
los bordes superiores y alturas iguales, con los controles conservados y sin
errores de consola. Cambio de presentación; sin cambios de firmware ni de datos.


## Ganancia independiente · web 0.4.21 / firmware 0.3.2

- Blob NVS lógico de 12 bytes, con revisión propia. Pruebas C bajo ASan/UBSan:
  límites, rechazo durante manga, fallo de almacenamiento, lectura corrupta,
  recuperación tras reinicializar y ausencia de escrituras al repetir el valor.
- Pruebas web: confirmación de persistencia, prioridad de la placa al conectar
  otro navegador y hash del evento invariable al modificar solo la ganancia.
  Firmware antiguo identificado explícitamente como aplicación sin persistencia.
- En la placa física, sin manga y con SCAN STOP: LT GAIN 35, 36 y 35 confirmados
  en 1,96, 2,43 y 2,26 ms, respectivamente. Misma revisión, CRC, tamaño y uso del
  evento antes y después; la ganancia tiene revisiones independientes 1, 2 y 3.
  Son medidas de estos tres comandos por USB, no una garantía de latencia en
  cualquier ordenador o condición de carga.
- SDK y particiones conservados. Aplicación de 702.320 bytes; lectura de respaldo
  completa antes de instalar y verificación de hash de los binarios por esptool.
- Lectura tras instalar: los tres binarios coinciden y las regiones de evento y
  registro de vueltas son idénticas byte a byte al respaldo previo. Después de
  reiniciar, LT GAIN? conserva valor 35 / revisión 3 y el modo monitor usa 35.


## Conexión sin rearchivado · web 0.4.22

La conexión consulta versiones y recupera datos nuevos. Un STOP ya archivado
no vuelve a cambiar savedAt, el histórico ni una revisión manual de vueltas.
Las sesiones activas, ausentes o interrumpidas con registros nuevos siguen
recuperándose. Pruebas de identidad nativa, STOP, cursor y correcciones manuales.


## Guardado incremental · web 0.4.23 / firmware 0.3.3

- Pruebas JavaScript: umbrales, perfiles y canales sin BEGIN completo; cierre de
  una manga con resultado, histórico y señal comprimida sin reenviar anteriores;
  recuperación en un cliente nuevo y comparación exacta de muestras; rotación
  a copia completa al faltar espacio. Ganancia incluida en la copia general,
  con hash de sincronización independiente.
- Operaciones JSON sobre arrays por id, reordenación, borrado, límites y rechazo
  de rutas inseguras. CRC y revisión verificadas al recuperar los cambios.
- Almacén C con ASan/UBSan: asignación de 256 bytes, recuperación ordenada,
  interrupción en cada byte, banco lleno y consolidación interrumpida. También
  una base posterior a cambios en una posición no alineada a 4096 bytes.
- Compilación con el mismo ESP-IDF 5.5.5 / pioarduino 55.03.312-1; particiones
  conservadas. Las pruebas no equivalen a una nueva carrera física con drones.

- Instalación física 0.3.3: aplicación de 704.128 bytes. Respaldo completo antes
  de grabar y lectura completa posterior: los tres binarios coinciden con el
  manifiesto; NVS, evento y registro de vueltas son idénticos byte a byte.

- Web publicada en Chrome, ESP32 real: umbral 72→73, actualización de 202 bytes;
  canal R1→R2, 127 bytes. Se repusieron los valores y se retiró el perfil de prueba.
  La base de 339.967 bytes permaneció en revisión 58; cinco cambios pequeños
  llevaron la revisión actual a 63 sin consolidarla. Ganancia conservada en 34.
- Cliente independiente con el mismo BoardStore de la web: lectura USB de base
  y cambios, CRC/hash correctos; tres eventos, 30 históricos y 22 señales. Tras
  reiniciar con RTS, recuperación de los cuatro cambios previos; restauración de
  la configuración original y nueva lectura exacta, incluyendo la ganancia.
- Al añadir una fase de finales sin id de etapa, el paquete añade solo la fase
  nueva; no vuelve a incluir las mangas y resultados de las fases anteriores.
  Prueba de regresión y las 21 baterías de pruebas web completadas sin fallos.


## Respaldo antes de recuperar · web 0.4.24

La recuperación no depende de que una copia con señales quepa en localStorage:
se confirma el respaldo en IndexedDB antes de aplicar la copia de la placa. La
descarga consulta también este respaldo; las copias anteriores en localStorage
siguen siendo legibles. Si IndexedDB falla, se intenta el respaldo local; si ambos
fallan, la recuperación se detiene antes de sustituir datos. Pruebas de cuota,
respaldo anterior, fallos de ambos almacenes y JSON antiguo dañado.


## Manga completa por USB · web 0.4.25 · 4 de diciembre de 2026

Chrome publicado y ESP32-C5 físico con firmware 0.3.3. Evento independiente de
ensayo: clasificación de 120 segundos, cuatro pilotos, primer paso de salida y
dos vueltas completas por piloto. Doce pasos manuales enviados al cronometraje
nativo; no se presentan como cruces de un dron. Señal RF del entorno capturada
por el C5: 5996, 5996, 5995 y 5995 muestras, respectivamente. El analizador estuvo
pausado durante la manga.

La nueva medición de Ajustes distingue la preparación/transferencia/confirmación
del paquete (BoardStore.write) y el tiempo desde finish hasta ese commit,
incluidos archivo de señal y espera del guardado automático:

| Medida | Resultado de esta manga |
| --- | ---: |
| Desde finalizar hasta confirmación en flash | 1,224 s |
| Preparación del paquete, USB y confirmación | 0,771 s |
| Paquete incremental comprimido | 49.485 bytes |
| Copia general equivalente comprimida | 388.648 bytes |
| Reducción de datos de contenido | 87,27 % |

Estas cifras no incluyen en los bytes la envoltura ASCII/hex del protocolo ni
predicen otras mangas, ordenadores o señales. Durante la carrera el evento
permaneció en revisión 65; al terminar cambió una vez a 66. La preparación de la
salida ya se había guardado antes de iniciar. El registro nativo guardó los pasos
por separado, sin subir copias completas del evento durante la manga.

Lectura posterior desde otro cliente con BoardStore: base en revisión 58, misma
longitud de 339.967 bytes y mismo CRC antes/después; nueve operaciones relativas
a la manga nueva, su vínculo nativo, el nuevo histórico y su señal. No se envían
las mangas ni las señales anteriores. Se comprobaron los tiempos, muestras y
CRC/hash; los tres eventos anteriores y las 22 señales anteriores coinciden.

Respaldo completo antes de probar. Se restauró el workspace original mediante
un cambio de 1376 bytes, revisión 67, y se leyó otra vez para comprobar igualdad
exacta. El diario nativo conserva los registros identificados de la prueba; no
se borran los registros originales. La medición permanece en Ajustes junto al
tamaño y tipo del último envío, sin cambio de firmware.


## Revisión de fluidez y recuperación · web 0.4.26

- Calibración conserva las 200 muestras/s de cuatro canales a 50 Hz y agrupa el
  dibujo en un máximo de 30 fotogramas/s. Los controles y las traducciones ya no
  se reconstruyen por muestra. Prueba sintética: ninguna muestra perdida,
  dibujo limitado, pausa, vista oculta y transición de manga activa.
- Lectura incremental desde la última copia confirmada: identidad de placa,
  revisión, CRC de base y hash del contenido se validan antes de reutilizarla.
  Cachés dañadas, otra placa o cambio de base obligan a leerla completa; una
  actualización corrupta nunca modifica la copia confirmada.
- Medición física por USB, cliente Node/Python con SCAN STOP y firmware 0.3.3:
  lectura completa de 393.482 bytes, 2064 comandos, 23,116 s; desde una caché de
  revisión 63, 52.728 bytes, 282 comandos, 3,263 s; desde revisión 67, ningún byte
  de contenido, dos consultas de metadatos y 29 ms. Todos reconstruyen la misma
  copia de revisión 67. Estos tiempos incluyen el puente de pruebas Python y no
  son tiempos de conexión de Chrome. No se emitieron escrituras STORE.
- El indicador de guardado se actualiza sin reconstruir el panel durante las
  mangas. La recuperación muestra una lectura, en lugar de anunciar un guardado.
  La resolución manual de conflictos no sustituye datos con una manga activa.
- «Recuperar placa» respeta una sesión terminada o revisada; también conserva la
  corrección de la manga cuando ya no está en los últimos 30 históricos. Los
  pilotos incluidos en el vínculo nativo se clonan para evitar que sus arrays de
  vueltas cambien por compartir referencias con el cronómetro.
- USB: cierre inesperado del stream libera puerto y locks; la cola descarta
  comandos de otra conexión. Un timeout de operación cierra la conexión ambigua;
  el sondeo de arranque conserva sus reintentos. Un fallo tardío de escritura no
  rechaza otra operación. Estos fallos se prueban con streams simulados; no se
  afirma haber desconectado físicamente el cable durante una carrera.

No cambia el firmware, las particiones, los umbrales, los canales ni los datos de
los eventos para esta revisión.


Interfaz local con datos sintéticos: Calibración recibe señal, pausa y reanuda
sus gráficas; edición y descarte de umbrales, español/inglés y tema claro/oscuro.
Consola sin errores. Las 24 baterías de pruebas web y la comprobación de sintaxis
se completan sin fallos.

## Analizador RF ampliado · web 0.4.27 · 4 de diciembre de 2026

- Pruebas sintéticas: forma FM, bloques continuos 27/17 MHz compatibles con
  HDZero, bloques intermitentes ambiguos DJI/WiFi, espurias estrechas, ruido,
  huecos de cobertura, solapamiento de pasos y capturas saturadas. Las etiquetas
  no se tratan como confirmación de protocolo.
- Estadística de lecturas: media en potencia lineal, picos y actividad;
  deduplicación por secuencia, límite de 32 lecturas por paso, memoria WiFi
  de cinco minutos, exclusión de señales FPV conocidas y cobertura de 80
  posiciones FHSS. No se calcula pérdida de paquetes ni tiempo de emisión.
- Asesor mixto: canales fijados, anchos de 20/27/17/40 MHz, separación,
  productos previstos 2f₁ − f₂ y rechazo de frecuencias sin medir. Páginas
  de hasta ocho pasos cubren las bandas seleccionadas dentro de ±24 MHz.
- Transporte probado: modo ISM nativo sin LT CFG, cambios de ganancia ni
  guardados del evento. Cancelar un cambio de página impide enviar SCAN START.
  La manga bloquea el análisis y conserva el último barrido.
- **Placa física C5 / firmware 0.3.3:** siete segundos de barrido 2,4 GHz
  (93 espectros, LO 2420/2460 MHz) y siete segundos de ocho pasos 5,8 GHz
  (474 espectros, los ocho LO recibidos). Cero errores CRC, cero pérdidas USB
  y cero errores de captura durante la prueba. Telemetría: 20 rotaciones/s,
  14.180 bytes de heap libre y cola USB vacía. Evento intacto en revisión 67,
  ganancia conservada en 34; al terminar se restauró el seguimiento de pilotos
  con espectro desactivado y límite de 50 rotaciones/s. No se flasheó.
- Interfaz comprobada en Chrome: señales resaltables, tabla WiFi, vista 2,4 GHz,
  cuadrícula de 80 frecuencias, pausa, limpieza, selección de sistemas y canales
  fijados, idiomas y temas. No se validó todavía con VTX conocidos de todas
  las familias. La prueba física verifica adquisición y transporte, no la
  exactitud de identificar un transmisor.


## Nombres WiFi · web 0.4.28 / firmware 0.3.4 · 4 de diciembre de 2026

- Compilación con el mismo ESP-IDF 5.5.5 y ABI privado de radio. Aplicación de
  707.088 bytes, protección de SRAM conservada (`_bss_end` 0x4081ffc0).
  El controlador de almacenamiento pasa a heap; formato en flash sin cambios.
- Copia privada completa de 4 MB antes de instalar. Grabación únicamente de
  aplicación en 0x10000, con hash de escritura verificado por esptool.
- Escucha pasiva física: 15 redes en 2,4 GHz (13 canales, 2.096 ms), ocho redes
  en 5 GHz (28 canales, 4.505 ms), segunda búsqueda 2,4 GHz de 2.104 ms. Se
  encontraron también redes con SSID oculto. Los SSID/BSSID reales no se publican.
- Transporte JavaScript contrastado con esos tres conjuntos reales, además de
  UTF-8, nombres vacíos, caracteres HTML, registros truncados y metadatos inválidos.
- Después: 505 espectros recibidos, 50 rotaciones/s, 14.268 bytes de heap libre,
  cero errores CRC, cero pérdidas de salida y cero errores de captura durante
  la prueba. Evento conservado en revisión 71, ganancia conservada en 34.
- Analizador y búsqueda coordinados por la tarea propietaria de la radio.
  La reserva de búsqueda bloquea LT START; una manga activa rechaza la búsqueda.
  Tabla temporal acotada a 32 redes y liberada antes de devolver WIFI END.
- Parser C de beacons con AddressSanitizer/UndefinedBehaviorSanitizer: nombre,
  SSID oculto, elementos duplicados, límites y truncamientos. Continúan pasando
  las pruebas del motor, almacén incremental y ganancia persistente.
- Interfaz: búsqueda explícita, nombres por banda, notas de simulación, cambio
  español/inglés y limpieza. No hay asociación WiFi ni persistencia de SSID.


## Integración VRX · 0.5.0 / 0.3.5

- Firmware compilado con ESP-IDF 5.5.5 / pioarduino 55.03.312-1. Binario dentro de 1 MiB; guard de SRAM intacto.
- Tests de exclusión C: manga activa, pines ocupados, radio/USB rechazado, rollback, salida fallida y 1000 cambios de propietario.
- Tests C del DSP: códigos D32 y estado, fase de color, límites y CRC por bloques, campos incompletos/mezclados, envoltura sin V-sync, duración máxima, comparación del slicer con oráculo en 4096 configuraciones.
- Tests JS: transferencia única, rechazo en carrera, cambio de estado durante conexión, cierre tras errores, dos conexiones simultáneas, VFR completo/CRC/retención del último válido.
- Chrome local: pestaña VRX, canal/defaults, español/inglés, claro/oscuro, instalador 0.3.5 y bloqueo durante sesión simulada.
- Sin placa conectada: no se ha verificado físicamente el firmware unificado ni su calidad de recepción.
