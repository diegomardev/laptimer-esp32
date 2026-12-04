# Laptimer ESP32

**[Abrir la web / Open the web app](https://diegomardev.github.io/laptimer-esp32/)**
**Nuevo formato de finales:** Galicia Whoop League · Top 16 con repesca, Winners/Losers y gran final de hasta tres mangas. Se elige en Evento → Configuración. [Funcionamiento y reglas GWL](docs/GWL.md).

Cronometraje FPV para ESP32-C5, con una web en español e inglés y modos claro y oscuro.

**Web v0.5.8 · firmware único v0.3.12: Laptimer y VRX en el mismo ESP32-C5.** La placa captura
RF, cronometra y guarda pasos en flash; la web mantiene eventos, pilotos e históricos.
El simulador sigue disponible sin placa. La detección física de drones aún necesita
validación en pista.

## Usar el ESP32-C5

1. Pulsa **Flashear ESP32**, a la derecha del botón de conexión, para abrir el instalador USB integrado. Selecciona la placa y pulsa **Instalar firmware**. También puedes descargar primero una copia completa de su flash. No requiere instalar programas en el ordenador. Alternativamente, instala el firmware de esta versión. [Código y guía del firmware](firmware/README.md)
   El fuente también está disponible como [ZIP 0.3.11](firmware-source-0.3.12.zip).
2. Abre la web en Chrome o Edge, pulsa **Conectar ESP32** y elige su puerto USB.
3. Configura los participantes y calibra sus umbrales con señal real antes de correr.
4. Inicia la manga; el C5 controla el reloj y confirma cada paso en el máximo de señal.
5. **Recuperar placa** importa tiempos desde la flash, incluso después de reiniciar.

El instalador incluye esptool-js 0.7.1 y los tres binarios verificados del firmware unificado 0.3.11, servidos por esta misma web. Comprueba ESP32-C5 de 4 MB, conserva NVS y el registro de vueltas, y verifica la escritura comparando las huellas calculadas por la placa. El flasheo se bloquea mientras hay una manga en curso. Tras terminar puedes conectar directamente la placa al cronómetro. Una instalación inicial con datos ajenos en la zona del registro requiere prepararla por separado.

La conexión aparece en la cabecera como **Conectado ESP32 C5**, con un indicador verde. **Volver al simulador** está en Ajustes.

**VRX 0.3.11:** instala el firmware actual y entra en [VRX](https://diegomardev.github.io/laptimer-esp32/#vrx).
La interfaz comparte el visor independiente 0.5.3. Los contadores de captura se
muestran en directo aunque todavía no haya una imagen completa. La actualización
iguala también el SDK/compilador y la asignación de memoria rápida; la recepción
real con el firmware integrado sigue pendiente de confirmar en la placa.
[Uso, diagnóstico y diferencias de versiones](docs/VRX.md).


La placa conserva dos tipos de datos: un registro de hasta 32.768 eventos de
cronometraje y una copia comprimida del espacio de trabajo (pilotos, canales,
perfiles de calibración, configuración, mangas, intentos, tiempos y cuadro).
En **Ajustes → Evento guardado en ESP32** se muestran el tamaño del evento,
la capacidad disponible y el estado de sincronización. El último envío muestra
sus bytes y tiempo hasta la confirmación; tras cerrar una manga se indica también
el tiempo total desde su finalización, incluida la preparación de la señal. Los cambios se guardan
tras una pausa breve; **Guardado en ESP32** solo aparece después de confirmar
la escritura. Antes de iniciar una manga se guarda su vinculación con el evento.

Al conectar otro navegador se recupera la copia de la placa y se reconstruye la
manga activa desde el registro nativo. Si las dos copias tienen cambios distintos,
se pide elegir cuál utilizar; no se mezclan ni sobrescriben silenciosamente.
Antes de recuperar una copia se conserva un respaldo local descargable. Las preferencias de idioma/tema permanecen en el navegador. La copia de la placa
puede incluir también un archivo limitado de señales, descrito más abajo.

La zona de eventos ocupa 960 KiB (`0x110000..0x1fffff`), en dos bancos alternos.
Cada base comprimida admite hasta 491.456 bytes. Con firmware 0.3.3 se añaden
actualizaciones pequeñas: umbrales, canales o los resultados y la señal de una
manga, sin reenviar las anteriores. Al recuperar se reconstruye la copia completa
con la base y sus cambios confirmados. Al agotarse el espacio, o tras 256 cambios,
se consolida una base nueva conservando la anterior hasta confirmar la escritura. Durante una manga
no se permite un borrado de banco: si hace falta, el guardado queda pendiente hasta
terminar. Los pasos siguen guardándose en el registro independiente de 2 MiB.
Tras un reinicio, una sesión sin fin se recupera como interrumpida.

[Descargar firmware compilado](firmware-c5-0.3.3.zip) · [Informe de pruebas](TESTING.md).
Se ha probado un ESP32-C5HF4 rev. 1.2 con flash de 4 MB. Se conserva la configuración
NVS original. No se utiliza `erase-flash` ni se modifican eFuses.

## Probar la web

La web no necesita dependencias ni compilación. Con Node.js 24:

```sh
npm run dev
```

Abre la dirección local indicada en la terminal. También se puede servir directamente la carpeta `dist/` con un servidor HTTP estático. No abras `index.html` con `file://`, porque los módulos JavaScript necesitan un servidor.

1. Añade todos los inscritos en Pilotos (hasta 128). Los puestos activos del cronómetro usan frecuencias diferentes.
2. Selecciona entrenamiento libre o carrera por tiempo en Ajustes.
3. Inicia la sesión. Después de la cuenta atrás aparecerán pasos automáticos.
4. Usa «Simular paso manual» para probar la vuelta mínima.
5. Termina la sesión y consulta el historial o exporta CSV/JSON.

El botón EN/ES cambia el idioma. El botón de sol/luna cambia el tema. Ambas preferencias, los pilotos, las reglas y las últimas 30 sesiones se guardan en el navegador. Borrar sus datos elimina ese historial; usa las exportaciones para conservarlo. La fecha de cada sesión se muestra con la zona horaria del dispositivo.

## Funciones

- Lista de hasta 128 inscritos y hasta ocho puestos activos, con selectores de banda y canal (R/A/B/E/F/L), MHz automáticos y frecuencia manual.
- Contador de vuelta en curso junto al tiempo de la última vuelta; los pasos descartados no lo reinician. Las minigráficas y su ventana ampliada muestran una línea vertical por cada vuelta válida, incluidos pasos manuales; el paso inicial sin vuelta y los descartados no se marcan. Ambas vistas usan los últimos 20 segundos de la señal registrada y quedan fijas al terminar.
- Analizador RF con el componente **Panorama original de widscan58**, a todo el ancho: ventanas por canal, señal actual, máximo retenido, promedio, autoescala, lectura al pasar el cursor e historial de espectro. Con USB conectado muestra espectro real; sin placa utiliza simulación. Permite sugerir y aplicar canales con separación configurable.
- Entrenamiento libre y carreras por tiempo, con cuenta atrás.
- Inicio individual al primer paso o simultáneo con la señal de salida.
- Rechazo de vueltas inferiores al mínimo configurado.
- Última vuelta, mejor vuelta, promedio, mejor tres consecutivas y clasificación.
- Gráficas de señal y umbrales en escala normalizada 0–100; con USB usan el RSSI medido por la placa, expresado en dBFS y normalizado, no en dBm.
- Historial local y exportación con origen ESP32-C5 o simulación.
- Avisos de voz cuando el navegador ofrece síntesis de voz.
- Diseño adaptable a móvil, español/inglés y tema claro/oscuro.

La carrera por tiempo termina exactamente al agotarse la duración; no concede una vuelta adicional. El simulador mantiene el orden temporal de los pasos cuando una pestaña recupera actividad. Cerrar o recargar la página interrumpe una simulación activa. En modo USB, el C5 continúa y se pueden recuperar los pasos guardados. Los pasos guardados se recuperan como una sesión interrumpida, sin sumar el tiempo que estuvo cerrada.

El analizador RF integra directamente **Panorama**, de [widscan58](https://github.com/CapnBry/widscan58), con sus utilidades de canvas, bajo GPL-3.0-or-later. Conserva las franjas de los canales, máximo retenido y promedio activables, autoescala, reinicio de retenciones, lectura de frecuencia/niveles al pasar el cursor y waterfall. Al pulsar el gráfico se selecciona el canal más cercano; no cambia automáticamente los canales de los pilotos. La gráfica ocupa todo el ancho y la selección recomendada queda debajo. Con una banda concreta muestra sus ocho canales; en «Todas las bandas» marca los puestos activos para evitar superponer todas las franjas.

El simulador entrega muestras cada 125 kHz y actualiza diez veces por segundo. Es resolución de demostración: no una medición ni una especificación del ESP32-C5. En modo USB se usan las muestras reales del firmware y su resolución de FFT. Las sugerencias conservan el algoritmo simplificado propio, con separación mínima; no evalúan intermodulación ni garantizan que un canal esté libre. Consulta las atribuciones y modificaciones en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Eventos, clasificación y finales

En **Pilotos y canales → Lista de pilotos** se elige **Sesión libre** o uno de los eventos guardados. Cada lista conserva sus inscritos y nombres. La sesión libre conserva sus pilotos activos y canales al cargar una manga de evento. En un evento se editan los canales de los puestos de manga (con banda y canal que actualizan los MHz), no un canal fijo por piloto. **Exportar pilotos** descarga la lista seleccionada en JSON, con sus frecuencias y umbrales; **Importar pilotos** añade los inscritos del archivo a esa lista, omite identificadores ya presentes y no sustituye resultados ni mangas. Los importados empiezan inactivos en sesión libre. Los nuevos inscritos de un evento se asignan con el lápiz de las mangas. Los pilotos con mangas asignadas se conservan; deben quitarse primero de las mangas pendientes y no se borran sus resultados.

En **Pilotos** se registran todos los participantes, no solo los que están en pista. **Evento** crea un programa con mangas de 3 o 4 pilotos, admite grupos incompletos y conserva los eventos anteriores. La cantidad de mangas indicada es el total de salidas, no ciclos completos de todos los pilotos; se reparten por orden de inscripción y se equilibran los grupos.

- Entrenamientos separados que no puntúan.
- Clasificación por la mejor vuelta o la suma de las mejores N vueltas de una misma manga; opcionalmente consecutivas. Se toma el mejor resultado de cada piloto entre sus mangas. Desempata la siguiente mejor manga y, en un empate exacto, el organizador puede ordenar los pilotos antes de crear los cruces.
- Cuadro de eliminatorias con vista previa y canales por puesto. Primera distribución por columnas (1, 5, 9, 13 para 16 inscritos) o equilibrada (1, 8, 9, 16).
- Avanzan dos pilotos por defecto, configurable. En una manga incompleta avanzan como máximo todos menos uno. Las finales se disputan a un objetivo de vueltas (3 por defecto). Cada piloto se clasifica por el instante en que completa ese objetivo, con salida conjunta. Al terminar la manga avanzan automáticamente los primeros según el número configurado; en la última final se proclama un ganador. Los empates en el corte y los resultados con menos finalistas de los necesarios se revisan manualmente. El **lápiz** de una manga completada permite corregir sus clasificados por una incidencia y **Usar resultado automático** vuelve al cálculo normal. Los clasificados aparecen inmediatamente en los huecos correspondientes de la siguiente ronda, incluso mientras faltan otras mangas. El lápiz permite editar cualquier manga de la siguiente ronda que ya tenga todos sus pilotos, aunque falten otras mangas de origen. Sus cambios se guardan, y si una corrección cambia los clasificados de las mangas que la alimentan, esa edición se invalida para no mantener pilotos que ya no pasan. Cuando toda la fase queda resuelta, la siguiente ronda muestra **Cargar en cronómetro**: al cargar una manga se guarda esa fase, sin pulsar «Crear siguiente fase». Antes de cargarla, repetir o corregir una manga de origen actualiza sus nombres automáticamente.
- Carga una manga en el cronómetro para guardar sus resultados; las sesiones libres no cambian la clasificación.

En **Evento → Configuración** puedes editar y guardar las reglas del evento seleccionado, sin crear otro. El nombre se puede cambiar entre mangas. El reparto inicial, la capacidad y el número inicial de mangas se editan antes de la primera salida; cambiar la capacidad conserva las parrillas anteriores en la papelera. La puntuación de clasificación y el acceso a finales pueden modificarse hasta crear los cruces, conservando todos los tiempos registrados. Las vueltas y los pilotos que avanzan de una eliminatoria se ajustan antes de empezar su fase.

**Pilotos que pasan a finales** limita el acceso a los mejores N con tiempo válido; **Todos los pilotos con tiempo válido** conserva el comportamiento anterior. El cuadro y la columna «Finales» de la clasificación usan ese corte. Un empate exacto en el límite se resuelve con las flechas de la clasificación antes de crear los cruces. Las finales admiten de 1 a 100 vueltas. Se puede cambiar antes de iniciar la fase actual; cuando una manga de esa fase ya tiene resultados o intentos, queda bloqueado. Las fases anteriores conservan su objetivo de vueltas. Cada piloto deja de sumar al llegar a meta; la manga termina cuando todos completan el objetivo. Si hay un abandono, termina la manga manualmente. Solo avanzan automáticamente los pilotos que hayan completado las vueltas necesarias. Las mangas antiguas conservan su formato por tiempo.

### Dirigir el evento desde Carrera

El selector **Sesión libre / Evento en curso** permite alternar sin perder la posición del evento. En modo evento se muestran su nombre, fase y manga. **Iniciar manga N** arranca la cuenta atrás; **Terminar manga N** guarda su resultado; **Siguiente manga · N** prepara la siguiente parrilla sin arrancar el reloj. Los tiempos de la manga terminada siguen visibles hasta avanzar. **Repetir manga N** archiva ese intento y prepara la misma parrilla a cero, sin iniciar automáticamente. Está disponible tras terminar o recuperar una manga; las clasificaciones con finales ya creadas y las fases de finales anteriores permanecen cerradas.

Al terminar entrenamientos, **Pasar a clasificación** carga la primera manga de clasificación pendiente. Al terminar clasificación, **Preparar finales** abre el cuadro para crear los primeros cruces. Al completar una eliminatoria con todos sus clasificados resueltos, **Pasar a Eliminatoria 2**, **Pasar a Semifinales** o **Pasar a Final** carga directamente la primera manga de la siguiente fase, conservando las ediciones manuales y sin arrancar el reloj. Un empate o resultado insuficiente muestra **Revisar manga N** y abre la incidencia correspondiente. Las mangas interrumpidas se revisan antes de continuar. La selección de evento y manga se conserva al recargar; una sesión libre no escribe tiempos en el evento. El selector queda bloqueado durante la cuenta atrás y el vuelo.

### Revisar la señal de una manga ya disputada

**Revisar señal y vueltas** aparece en Carrera después de terminar y en las fichas de mangas con resultados. También se puede abrir desde el historial de sesiones terminadas. Esta vista no tiene entrada propia en el menú lateral: cada revisión corresponde a una manga concreta.

Cada piloto ocupa una fila completa, con una gráfica de todo el tiempo desde la salida al final, marcas de los pasos y sus vueltas. Ajustar entrada y salida recalcula una vista previa sobre las muestras guardadas, con las mismas reglas de salida y vuelta mínima. Los pasos manuales se mantienen. **Aplicar corrección a esta manga** actualiza sus tiempos y la clasificación que aún esté abierta; el resultado anterior queda archivado en una lista de correcciones. **Restaurar resultado original** permite volver al primer resultado. Los intentos repetidos y sus correcciones se conservan.

**Instante del paso:** se registra el máximo de señal dentro de cada cruce, con la resolución del muestreo: 100 ms en simulación y tiempos de captura reales en USB (normalmente alrededor de 20 ms por rotación). Entrada abre la ventana y salida la cierra; al cerrar se confirma la vuelta con la hora del pico, por lo que aparece con un pequeño retraso. Si hay máximos iguales se usa el primero. Al terminar la manga se utiliza el máximo observado del cruce que siga abierto. Los pasos manuales mantienen el instante del botón y se ordenan con los automáticos. Cambiar umbrales conserva el tiempo si sigue delimitando el mismo pico; si une o separa cruces, puede cambiar las vueltas. Los históricos anteriores pueden previsualizarse con este criterio y guardarse al aplicar la corrección.

Las nuevas simulaciones varían la altura, anchura y asimetría de los picos en cada paso, además del ruido y el fondo de señal. El histórico conserva las muestras originales; una revisión posterior no vuelve a generar la señal.

Las vueltas aparecen en una lista vertical a la derecha de cada gráfica, con los tiempos guardados y los de la vista previa en paralelo (en móvil, debajo).

**Umbrales automáticos** propone valores para cada piloto a partir del fondo de señal y los picos del histórico: filtra picos aislados de una sola muestra y toma como referencia los picos más bajos para no perder pasos débiles. Si no encuentra picos claros, conserva los valores actuales. La propuesta se puede afinar arrastrando las líneas de entrada y salida en la gráfica, además de usar los controles numéricos. La vista previa se recalcula al moverlas; los tiempos guardados cambian únicamente al pulsar **Aplicar corrección**. Revisa las vueltas antes de aplicar: una interferencia también puede producir un pico.

Cada tarjeta permite **Aplicar**, **Descartar** o **Restaurar original** exclusivamente para ese piloto. Aplicar una corrección conserva los resultados y los borradores pendientes de los demás. Guardar sus umbrales para próximas mangas es opcional, con la casilla **Usar en próximas mangas** de su tarjeta. La clasificación con finales ya creadas y las fases de finales anteriores solo admiten consulta y vista previa; no se modifican cruces ya cerrados. Una corrección en la fase final actual recalcula los clasificados o el ganador; si produce un empate en el corte o faltan finalistas, exige revisión manual.

Desde esta versión se registra la señal simulada completa a 10 Hz. Se guarda junto a cada manga y se actualiza el punto de recuperación como máximo cada dos segundos y en cada paso. **Las mangas antiguas no contienen esa señal completa y no se puede reconstruir**: muestran sus tiempos, pero no permiten recalcular desde señal. Una captura incompleta tampoco permite aplicar una corrección. El firmware C5 registra tiempos de captura reales; la simulación mantiene muestras cada 100 ms.

### Calibrar los participantes de una manga

El panel de Carrera centra el reloj y dispone de cuatro botones en dos filas: **Iniciar / Siguiente manga**, **Repetir manga**, **Revisar señal y vueltas** y **Ver mangas**. Exportar CSV está junto a los participantes.

La sección **Calibración** del menú mantiene el ajuste previo a la salida, con una gráfica independiente de cada participante de la parrilla cargada (cuatro en una manga de cuatro). Muestra los últimos 20 segundos, nivel actual, mínimo, pico y cruces de prueba. Puedes pausar las gráficas y ajustar **Entrada** y **Salida** con el control deslizante o el valor numérico; las líneas se actualizan en la gráfica. Entrada abre un cruce y salida rearma la detección, evitando contar varias veces el mismo pico. Las vueltas se fechan en el máximo de ese cruce.

Los cambios son un borrador hasta pulsar **Guardar umbrales**. **Descartar cambios** devuelve los valores guardados. Se requiere entrada mayor que salida, entre 0 y 100. Los sliders y las líneas de la gráfica se detienen antes de cruzar el otro umbral, tanto en el popup como en Calibración y en la revisión de mangas. La página de Calibración conserva el ajuste previo a la salida. Durante una manga, pulsa la gráfica de cualquier piloto en **Carrera** para abrir una ventana ampliada: permite arrastrar las líneas de entrada/salida o usar los controles numéricos y deslizantes mientras el cronómetro continúa. Los valores válidos se aplican inmediatamente a las siguientes muestras, conservando las vueltas anteriores y cualquier pico ya abierto. **Guardar para próximas mangas** conserva el perfil de ese piloto y frecuencia. Cerrar la ventana con **Cerrar**, **Escape** o pulsando fuera mantiene el ajuste de la manga actual. La minigráfica se abre también antes de salir: muestra señal simulada en directo y permite preparar los umbrales para la próxima salida. Los umbrales se pueden ajustar en cualquier momento, incluida la cuenta atrás y después de terminar. En una manga finalizada, mover las líneas prepara un perfil que se guarda con **Guardar para próximas mangas**, conservando los tiempos y umbrales del resultado; las correcciones de vueltas se hacen desde la revisión de la manga. Los controles siguen disponibles al terminar; la revisión posterior permite corregir todo su histórico. Cada cambio queda fechado en el histórico de señal para recuperar el mismo criterio si se interrumpe la sesión.

Los perfiles se conservan en la placa y en el navegador por **piloto y frecuencia**, se recuperan al cargar otra manga y no se aplican a otro piloto por compartir canal. Una frecuencia nueva necesita su propio ajuste. Si cambia el dron o la potencia, revisa la calibración. Los resultados ya guardados mantienen los umbrales del intento original.

Sin USB, la demo utiliza intensidades ficticias y distintas por piloto. Con USB, las gráficas reciben la señal real del C5. Los cruces de prueba en Calibración no suman vueltas; la manga activa utiliza el detector nativo.

### Editar parrillas y probar con 20 pilotos

Al completar una manga, sus pilotos se muestran en orden de resultado, con posiciones 1.º, 2.º, 3.º… La clasificación usa su criterio de mejores N vueltas; las finales usan el orden de llegada. Los canales siguen ligados a los puestos originales. Las acciones **Señal y vueltas**, **Tiempos** y **Repetir** ocupan una misma fila.

Cada manga tiene un **lápiz a la izquierda de la papelera**. Las mangas pendientes se pueden editar individualmente aunque ya hayan volado otras de la fase. En el lápiz de una manga de finales puedes elegir **cualquier inscrito del evento**, aunque no haya avanzado automáticamente, para corregir un error. Se mantiene el número de participantes. Si el elegido está en otra manga pendiente de la ronda, ambos pilotos se intercambian; los resultados de mangas ya disputadas se conservan. En una ronda prevista, si el piloto añadido consigue después otra plaza automática, esa plaza se intercambia con el piloto sustituido para evitar duplicados. Las mangas con tiempos ofrecen **Cambiar pilotos y repetir manga**, que archiva el intento antes de editar su parrilla; los tiempos anteriores no se reasignan a otros pilotos. Las fases cerradas siguen protegidas.

En Entrenamientos, Clasificación o una fase de Finales, pulsa **Editar mangas y orden** antes de la primera salida de esa fase. Los desplegables cambian los pilotos de cada manga y su puesto/canal. **Mover antes / Mover después** cambia el orden de las salidas. Los puestos vacíos se eliminan al guardar, con los ocupados en el mismo orden. No se permite repetir un piloto dentro de la misma manga; en finales deben permanecer todos los clasificados exactamente una vez en esa fase. Una fase con tiempos o intentos archivados conserva su programa.

**+ Añadir manga**, junto a **Editar mangas y orden** en Entrenamientos y Clasificación, abre un editor para elegir pilotos y puestos de una nueva salida. En eliminación simple propone quienes tengan menos mangas asignadas en esa fase y, en empate, los que llevan más mangas sin aparecer. En GWL completa la ronda con los pilotos aún no asignados y, cuando todos tienen salida, comienza otra ronda variando compañeros y puestos. Los nuevos inscritos reciben prioridad. La selección se puede cambiar manualmente. Permite grupos incompletos y añadir mangas entre salidas sin alterar tiempos anteriores. La clasificación ya cerrada para finales permanece protegida. Al guardar se muestra la página de la manga añadida.

Entrenamientos y Clasificación muestran **cuatro rondas completas por página**, con un encabezado propio y todos sus grupos juntos. Cada ronda muestra todos sus grupos en una sola fila, con desplazamiento horizontal si hace falta. Anterior/Siguiente y el selector, disponibles encima y debajo de las rondas, permiten cambiar de página sin dividir rondas. La última página muestra las rondas restantes. El icono de papelera de la esquina superior derecha permite quitar una manga y conservarla en **Mangas en la papelera**, desde donde se restaura con sus tiempos e intentos. No se puede eliminar una manga en pista ni la última manga de clasificación/finales; las finales solo se modifican antes de la primera salida de la fase actual. La clasificación ya cerrada para finales se conserva.

### Guardado y recuperación

Cada paso actualiza un punto de recuperación síncrono en `localStorage` y una copia transaccional en IndexedDB con durabilidad estricta. Se conservan las vueltas de **todas las mangas del evento**, sin el límite de 30 del historial de sesiones libres. Repetir una manga archiva el intento anterior. Exportar evento JSON incluye resultados, pasos y esos intentos; CSV incluye las vueltas del resultado actual de clasificación.

Al abrir de nuevo, se elige la copia más reciente y la sesión queda **Interrumpida**. En Evento se revisan sus tiempos y se puede validar ese resultado o repetir conservando el intento. No se reanuda el reloj automáticamente. Haz exportaciones JSON para copias externas.

La copia confirmada en el ESP32 permite cambiar de ordenador; los cambios
pendientes y las gráficas completas dependen todavía de ese navegador. Conserva
exportaciones JSON como respaldo externo. Un corte durante un guardado del evento
conserva la versión anterior; el último paso puede perderse si el corte coincide
con su escritura en el registro de cronometraje.

## Pruebas

```sh
npm test
npm run check
```

Las pruebas incluyen reparto de mangas, puntuación configurable, avance del cuadro, archivo de intentos y recuperación de pasos, además de inicio, límites temporales, rechazo de vueltas cortas, clasificación, mejor tres consecutivas, duplicados, orden de eventos, validación de pilotos, exportación y traducciones.

## GitHub Pages

El workflow `.github/workflows/pages.yml` prueba el proyecto y publica la carpeta `dist/`. En el repositorio, selecciona **Settings → Pages → Source → GitHub Actions**. La dirección prevista para el repositorio de Diego es `https://diegomardev.github.io/laptimer-esp32/`; esta dirección solo estará disponible después de un despliegue correcto.

Todos los recursos utilizan rutas relativas, compatibles con el subdirectorio de un proyecto de GitHub Pages. No se requieren secretos, servidor de aplicación ni base de datos.

## Siguientes etapas

- Validar el paso físico y la precisión frente a un reloj de referencia.
- Calibrar en pista con dos, cuatro y ocho VTX, distintas potencias y antenas.
- Añadir mantenimiento y borrado controlado del registro después de exportarlo.
- Medir retención y rendimiento de los históricos con eventos largos en pista.

Los umbrales del simulador no son ajustes recomendados para una instalación física.

## Referencias y licencias

La aplicación combinada se distribuye bajo **GPL-3.0-or-later** al incorporar el componente Panorama de widscan58. El aviso MIT de los módulos originales de Laptimer se conserva en [LICENSE-MIT](LICENSE-MIT); el texto GPL está en [LICENSE](LICENSE). Las atribuciones, revisión de origen y modificaciones están en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No es una versión oficial de ninguno de los proyectos de referencia.

- Base del firmware: [widscan58, de CapnBry](https://github.com/CapnBry/widscan58), GPL-3.0-or-later, que a su vez reconoce a esp-sdr y C5VRX.
- Referencia RF: [C5VRX, de Twotoz y los colaboradores de C5VRX](https://github.com/Twotoz/C5VRX), GPL-3.0-only. El [sitio oficial de C5VRX](https://twotoz.github.io/C5VRX/) incluye su invitación a Discord.
- Referencias adicionales: [kepyur](https://github.com/gilankpam/kepyur), [FPVDesktopWiFiReceiver](https://github.com/Pwn3dP4nd4/FPVDesktopWiFiReceiver), [tinyviewplus](https://github.com/t-asano/tinyviewplus) y [RotorHazard](https://github.com/RotorHazard/RotorHazard).

La futura incorporación de firmware u otro material de terceros deberá preservar sus términos y atribuciones.

---

## English

ESP32-C5 FPV lap timer with Spanish/English and light/dark modes. Version 0.3.1
adds native USB communication, actual RF data, on-board timing and an append-only
flash journal. The simulator remains available. Physical finish-line detection
still needs validation with real VTX and a reference timer.

Use Chrome or Edge, click **Connect ESP32** and select the native USB serial port.
**Recover board** imports stored events after a disconnect or reboot. The board keeps compressed event snapshots, pilot names, calibration profiles and
brackets as well as native timing events. The browser keeps a local backup and
full RF history. Conflicting edits require an explicit choice before replacement. Interrupted races are recovered
without automatically resuming them. See the firmware source archive for build,
flash and protocol instructions. Run `npm test`, `npm run check` and
`npm run test:firmware` for the available automated checks.


### Reproducir los archivos del instalador

Con el firmware ya compilado en `firmware/.pio/build/esp32c5/`:

```sh
npm install --prefix work/flasher-tooling --ignore-scripts --save-exact esptool-js@0.7.1
node scripts/prepare-flasher.mjs work/flasher-tooling/node_modules/esptool-js
```

La orden copia el bundle oficial y sus licencias, las imágenes compiladas y genera
`dist/firmware-manifest.json` con los tamaños, posiciones y SHA-256. Los archivos
se sirven directamente: el navegador no necesita npm ni una CDN de terceros.

## Archivo limitado de señales · web 0.3.1

No requiere cambiar el firmware 0.3.1 ni repartir de nuevo la flash. La web comprime
las muestras, sus tiempos y los cambios de umbral al terminar una manga o sesión,
y las incluye en la copia transaccional del evento. No añade escrituras de señal
durante el vuelo. La transferencia necesita USB y termina al confirmar la placa.

En **Ajustes → Evento guardado en ESP32** se configura:

- Límite de señales: desactivado, 64, 128, 256 o 384 KiB comprimidos (256 por defecto).
- Máximo de sesiones: 10 por defecto, ampliable a 30 o 100.
- **Guardar históricos existentes** recoge las gráficas disponibles en Historial,
  mangas del evento, intentos y papelera, sin duplicar la misma sesión.

Se conservan las señales más recientes dentro de ambos límites. Los resultados y
el programa del evento tienen prioridad: si la copia completa no cabe en los
491.456 bytes, se retiran primero señales antiguas de la copia de la placa. Una
señal individual demasiado grande se conserva en el navegador. Cambiar los límites
no borra las gráficas originales del navegador ni los tiempos del ESP32.

Al recuperar el evento se reconstruyen las gráficas archivadas para la revisión
normal de señal y vueltas. No se inventan muestras que falten: una señal con huecos
sigue siendo incompleta y no permite corregir vueltas como si estuviese completa.
El ESP32 sigue guardando pasos cuando pierde USB, pero esta modalidad no registra
señal RF autónoma durante esa desconexión; archiva lo que recibió el navegador.
Las sesiones anteriores sin muestras no pueden reconstruirse.

Cada señal admite hasta 8 MiB descomprimidos y el archivo hasta 32 MiB en total,
además de los límites comprimidos anteriores. La comprobación de CRC y los límites
de expansión protegen la recuperación; un histórico dañado no impide recuperar
los tiempos del evento. Exporta JSON para conservar una copia externa.


### Fluidez durante las mangas

Durante una manga real, el ESP32 registra los pasos en su diario y la web mantiene la señal en memoria. Se aplazan el guardado del evento completo, la escritura del histórico de señal y las transferencias grandes hasta finalizar. Antes de salir se confirma la vinculación entre evento, manga y sesión en la placa.

Al iniciar se pausa el analizador RF y se desactiva la salida de espectro USB con `SPEC 0`; continúa la medida RSSI necesaria para cronometrar. El analizador se puede reanudar manualmente después. Las minigráficas conservan sus canvas entre vueltas y el dibujo se coordina con la animación del navegador; no se traduce todo el documento en cada refresco. La escritura completa de la copia local se realiza en IndexedDB mediante un worker.

Si se cierra la web durante una manga real, las vueltas se recuperan del diario del ESP32 al reconectar. La señal de esa manga permanece en RAM hasta finalizar y puede quedar parcial o perderse si se cierra la página antes de guardarla.


### Edición rápida en sesión libre

En Carrera → Sesión libre, cada tarjeta tiene un lápiz junto al nombre para elegir cualquier piloto inscrito y otro junto al canal para seleccionar banda/canal o MHz manuales. Elegir otro piloto conserva el canal del puesto; si ya está activo, se intercambian ambos pilotos manteniendo los canales de los puestos. Un canal ocupado por otro piloto activo se rechaza. Los cambios preparan una nueva sesión y conservan los resultados terminados en el historial.

Durante una sesión en curso o una operación USB pendiente, los lápices se desactivan. En modo Evento se utilizan los editores de mangas. Si el ESP32 está conectado, los canales se configuran también en la placa antes de confirmar el cambio.


### GWL configurable

Seleccionar Galicia Whoop League carga siempre 4 pilotos por manga, 1 vuelta para clasificar y 2 avances. Los tres valores se pueden editar antes de crear el evento. También se puede elegir si las vueltas de clasificación deben ser consecutivas.

Con 4 pilotos y 2 avances se conserva el cuadro oficial A–D/Winners/Losers, aunque se modifique la puntuación de clasificación. Si se cambia el reparto o el avance se genera una **repesca personalizada**, con mangas de 3 o 4 puestos, grupos incompletos y avances limitados al número de participantes menos uno para asegurar la progresión. La gran final conserva la ventaja de Winners y los puntos de liga se asignan por posición final. El reparto queda cerrado tras la primera salida; clasificación y avances GWL quedan cerrados al crear las finales.

Al conectar el ESP32, el analizador RF queda detenido. Pulsa **Iniciar barrido** en Analizador RF para activarlo manualmente; al comenzar una manga vuelve a pausarse. La recepción de señal para cronometraje sigue disponible.

Si el ESP32 estaba conectado, al recargar la misma pestaña la web intenta reconectarlo usando el puerto previamente autorizado. **Desconectar ESP32** cancela esa reconexión. Si hay varias placas indistinguibles o el permiso se ha revocado, se usa **Conectar ESP32** para elegir el puerto. El barrido RF continúa siendo manual.

La versión web 0.4.18 evita restaurar señales que ya están completas y abre un diagnóstico en **Ajustes → Ver estado de conexión**, sin cortar el USB. El firmware 0.3.1 mejora la salida en directo de vueltas ante saturación del USB y anuncia bloques de transferencia del evento de 192 bytes. Conserva las particiones, el formato de los registros y el SDK de 0.3.0.


### Ganancia del receptor · web 0.4.21 / firmware 0.3.2

En **Calibración** hay un deslizador de **30 a 45**, con pasos de uno y valor
predeterminado **35**. Afecta a todos los canales: revisa los umbrales de cada
piloto después de cambiarlo.

La ganancia se guarda por separado en NVS, en un registro lógico de **12 bytes**
(con la sobrecarga interna de NVS). La web envía `LT GAIN <valor>` y consulta el
valor aplicado. No comprime, transfiere ni vuelve a escribir el evento ni las
señales por mover el deslizador. La copia local y las nuevas copias generales conservan también la preferencia.
La ganancia guardada en la placa tiene prioridad al conectar desde otro ordenador.
Se recupera al reiniciar y entrar en el modo de cronometraje de la web. Ajustarla
no requiere flashear, pero esta forma de guardado requiere instalar una vez el
firmware 0.3.2 o posterior. Con firmware anterior el ajuste se aplica en RAM y se avisa de que
falta actualizar para conservarlo en la placa.

Durante una manga se conserva la sensibilidad existente y se inhabilita este
ajuste para evitar escrituras NVS en carrera. No afecta a los umbrales individuales
que se pueden modificar en directo. Los cambios del deslizador solo usan su
registro independiente; el siguiente guardado general incluye el valor actual.


### Fluidez y recuperación · web 0.4.26

Calibración agrupa el dibujo de las gráficas y conserva todas las muestras. Al
recuperar una versión más reciente de la placa se leen solo sus cambios cuando
la copia local confirmada sigue siendo válida. La lectura completa sigue
utilizándose en un navegador nuevo o cuando cambia la base de almacenamiento.
«Recuperar placa» conserva las revisiones manuales de vueltas ya archivadas. Las
conexiones USB cancelan comandos antiguos al cerrarse; estas mejoras usan el
firmware 0.3.3 existente.


## Analizador RF ampliado · web 0.4.27

- Panorama y cascada con regiones seleccionables y estimación de vídeo analógico,
  HDZero de 27/17 MHz, digital a ráfagas y otros emisores. Señales digitales sin
  identificar pueden incluir Walksnail; no se le asigna esa marca sin evidencia.
- Energía media, picos y actividad de las últimas 32 lecturas por zona; bloques
  compatibles con canales WiFi, recordados durante cinco minutos. No lee SSID.
- Asesor de canales para puestos analógicos, HDZero normal/narrow y digital de
  40 MHz, con canales fijados, separación, ocupación reciente y avisos de
  solapamiento e intermodulación prevista (2f₁ − f₂ entre analógicos).
- Vista separada **2,4 GHz · ELRS / WiFi**, con actividad en 80 frecuencias de
  referencia FHSS y canales WiFi 1–13. Evalúa interferencia ambiental; no decodifica
  ELRS, no mide pérdida de paquetes y no selecciona un canal fijo para el enlace.
- El C5 0.3.3 ya soporta las dos bandas: no requiere flashear. El barrido se inicia
  manualmente y se detiene durante las mangas. Los planes amplios de 5,8 GHz se
  recorren por páginas de hasta ocho pasos; solo se valoran ventanas medidas y
  la parte plana de ±24 MHz de cada captura. Analizar no guarda el evento ni cambia
  la ganancia. Al pausar se restablece el seguimiento de los pilotos.

La identificación es **orientativa**, basada en ancho, forma y cambios entre
capturas cortas. El detector DJI de Panda comprueba un patrón temporal de 2,5 ms;
este barrido del C5 no lo verifica. No se confirma DJI, HDZero, WiFi ni sincronismo
analógico, y no se decodifica vídeo. La actividad es una fracción de lecturas, no
una medición continua de tiempo de emisión. La clasificación necesita validación
con transmisores conocidos y señales solapadas en pista.

Ideas de análisis estudiadas en [FPV-PitScope / FPVDesktopWiFiReceiver](https://github.com/Pwn3dP4nd4/FPVDesktopWiFiReceiver).
La implementación de las heurísticas y del asesor es independiente; véase
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).


### Nombres WiFi · web 0.4.28 / firmware 0.3.4

En Analizador RF, **Buscar nombres WiFi** escucha los anuncios de las redes sin
conectarse a ellas ni enviar sondas. Muestra SSID, canal, frecuencia e intensidad
RSSI en dBm; las redes que no anuncian un nombre legible aparecen como **Red
oculta**. La búsqueda dura unos 2,1 segundos en 2,4 GHz y 4,5 segundos en 5 GHz,
con un máximo de 32 redes por búsqueda. Los canales que el controlador no admita
se cuentan como no disponibles.

El barrido de energía se pausa durante la escucha y se reanuda si estaba activo.
La búsqueda queda bloqueada durante las mangas. Los nombres se conservan solo
en la pestaña y no se guardan en la flash ni en la copia general del evento.
En la tabla de actividad se muestran las redes anunciadas en ese canal: varias
pueden compartir frecuencia, así que un nombre no atribuye por sí solo cada pico
a una red concreta. El firmware 0.3.4 ya está incluido en el instalador web.


### VRX integrado · web 0.5.0 / firmware único 0.3.8

La pestaña [VRX](https://diegomardev.github.io/laptimer-esp32/#vrx) recibe vídeo analógico PAL/NTSC por USB con el mismo firmware que cronometra. **No se cambia de firmware para alternar**: el receptor y USB cambian de propietario por comandos.

1. Instala una vez **Laptimer 0.3.8** desde **Flashear ESP32**. El instalador conserva NVS, ltevent y ltjournal; no borra el chip completo.
2. En **VRX**, elige el canal y pulsa **Conectar VRX** y **Iniciar vídeo**. Por defecto: R6 · 5843 MHz, D32, color, 128 píxeles por línea, ganancia 34 y sintonía 0.
3. **Volver a Laptimer**, o navegar a otra pestaña, detiene el vídeo, restaura el modo de cronometraje y reconecta el cronómetro cuando procede. No se puede iniciar una manga ni el analizador RF mientras VRX ocupa el USB. Tampoco se permite entrar en VRX durante una manga.

El navegador usa Web Serial en Chrome/Edge bajo HTTPS. Funciona directamente desde GitHub Pages; no necesita servidor local, ChatGPT ni instalar programas. Solo una pestaña puede ocupar el puerto USB. El proyecto independiente de vídeo permanece como banco de pruebas: https://github.com/diegomardev/esp32-c5-video-usb

El ESP ensambla una imagen reducida de un campo analógico (128/256 × 120 NTSC o × 144 PAL), calcula CRC y la envía completa. El navegador cambia la imagen de forma atómica; un paquete incompleto o corrupto no sustituye la última imagen válida. **El vídeo sigue siendo experimental**: no se garantiza imagen perfecta ni captura PAL/NTSC de resolución completa. La integración unificada se compiló y pasó pruebas automáticas y de interfaz, pero no se ensayó en la placa durante esta publicación porque estaba desconectada.

El binario de aplicación ocupa aproximadamente 739 KiB del hueco de 1 MiB. Se conservan las particiones del evento (960 KiB) y del registro (2 MiB). La memoria de trabajo de RF se comparte entre modos; los perfiles de calibración del laptimer se conservan.

Código y compilación: [fuente completo 0.3.8](firmware-source-0.3.8.zip), [binarios 0.3.8](firmware-c5-0.3.8.zip), [notas de VRX](docs/VRX.md). El conjunto que incorpora D32 y los módulos VRX se distribuye bajo GPL-3.0-only. El código previo mantiene sus avisos. Procedencia: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).


### Respaldo completo entre ordenadores · web 0.5.1

En **Ajustes → Respaldo completo del navegador**, **Descargar respaldo completo** exporta todos los eventos, pilotos, canales, calibraciones, resultados, señales conservadas y preferencias a un JSON con SHA-256. El archivo permanece local y no se sube a GitHub.

En el ordenador destino, abre la misma web, recárgala y utiliza **Restaurar desde archivo** en ese apartado. Con el ESP32 desconectado y sin sesión activa, selecciona el archivo, revisa su resumen y confirma **Restaurar este respaldo**. Antes de reemplazar los datos se conserva una copia anterior descargable desde el mismo panel. La importación modifica únicamente el navegador; al conectar después una placa con datos diferentes se elige qué copia utilizar. No hace falta actualizar el firmware.

Esta versión corrige además la recuperación desde ESP32 en un navegador nuevo cuando la copia previa y su versión son nulas.

### Memoria de VRX · firmware 0.3.6

Corrige `ERR vframe_memory` al iniciar vídeo con el firmware unificado. El
fotograma reutiliza 40 KiB de la memoria RF reservada; el área de trabajo queda
fuera del anillo DMA. Al volver al cronómetro se regeneran las tablas del
analizador sin volver a reservarlas. La cola USB admite un tamaño menor si
falta un bloque grande de RAM libre, manteniendo fotogramas completos y CRC.
No cambia las particiones ni los datos del evento. Requiere instalar 0.3.6
mediante **Flashear ESP32**; recargar la web solo no actualiza la placa.

Validado mediante compilación C5, pruebas de límites de memoria y restauración
de tablas, y pruebas de la web. Falta repetir el inicio del vídeo en la placa
real donde apareció el error.

### Sintonización de VRX · firmware 0.3.7

La integración había llamado directamente a una función PHY de bajo nivel,
omitiendo la preparación de banda del visor independiente. VRX vuelve a usar
la ruta 5 GHz de ESPsoup: habilita la banda dual, selecciona el canal WiFi de
referencia y programa la frecuencia FPV exacta. Las llamadas públicas al driver
se comprueban y la operación privada usa el bloqueo PHY. Una lectura de banda
y MHz impide iniciar captura si la sintonización no coincide. Al salir se
restauran banda/canal anteriores antes de devolver el receptor al cronómetro.

En **Diagnóstico**, `PCFG` añade `freq_mhz`, `phy_mhz`, `band_5g` y `error`.
Un flujo con bloques pero cero líneas y cero estándar indica falta de sincronismo,
aunque no haya pérdidas USB o DMA. La validación en placa con VTX sigue pendiente;
las pruebas de software no acreditan calidad de recepción.

La búsqueda de sincronismo D32 conserva ahora una ventana de muestras entre
bloques de búsqueda. Un bloque aislado de 204,8 µs no siempre contiene los
cuatro pulsos necesarios; la prueba PAL reproducía cero líneas antes del
cambio. La prueba sintética pasa en PAL/NTSC, las tres resoluciones y seis
fases de bloque, y rechaza una entrada constante. Comprueba sincronismo
horizontal; no sustituye una prueba RF, de color ni de fotogramas reales.

### Verificación del instalador · web 0.5.4

La descarga se valida con SHA-256 y
la flash se comprueba mediante `SPI_FLASH_MD5` del cargador Espressif, calculando
la huella esperada sobre los bytes descargados. Evita transferir de nuevo toda
la aplicación por USB después de grabar. Una falta de respuesta o huella distinta
sigue siendo un error; no se declara éxito ni se habilita reconectar al cronómetro.
El canal se cierra sin ordenar arrancar una aplicación sin verificar y se puede
volver a seleccionar/preparar la placa.

Las lecturas para preparar la placa y descargar respaldos consumen y validan
el paquete MD5 final de `READ_FLASH`, que esptool-js 0.7.1 dejaba pendiente.
La prueba con el lector real de esa biblioteca reproduce el paquete sobrante
antes de aplicar el adaptador. La placa de las pruebas está en otro equipo;
queda pendiente confirmar allí la instalación física.

### VRX exclusivo y referencia independiente · firmware 0.3.8

Tras comprobar vídeo con el firmware independiente 0.3.0, la integración
reutiliza sus módulos de recepción web, D32, color, montaje de fotogramas y
bombeo USB. La captura DMA vuelve a `0x40820000` (56 KiB) y los buffers de
salida tienen su capacidad original de 24 líneas. Imagen (40 KiB) y trabajo
(24 KiB) usan la mitad superior del área RF reservada. No dependen de encontrar
un bloque contiguo en el heap.

Durante VRX, escáner y reloj del cronómetro esperan una notificación; el bucle
web de carrera y calibración no se ejecuta. La entrada reinicia el estado
volátil del receptor como al arrancar el independiente. Al salir, se regeneran
tablas FFT y se invalidan las cachés RF/ganancia antes de reanudar el laptimer.
Pilotos, calibraciones guardadas, evento y vueltas no se borran. Las particiones
se mantienen. Se comprueba por pruebas de límites/restauración y compilación;
la recepción física integrada sigue pendiente en la placa del otro PC.

El analizador muestra el identificador S1/S2… y el tipo estimado en una sola línea en la zona inferior del espectro. Los tipos ambiguos conservan la incertidumbre (por ejemplo, DJI/WiFi), sin afirmar un protocolo no decodificado.

### Diagnóstico VRX entre ordenadores · web 0.5.5 / firmware 0.3.9

Tras detener el vídeo, **VRX → Diagnóstico → Leer diagnóstico** conserva los
últimos cuatro intentos (`VRUN 0` es el más reciente), no solo el último
reintento automático. Incluye duración, productor DMA, nodos/EOF, pérdidas,
líneas/sincronismos verticales, imágenes completas y la orden exacta que lo
paró en hexadecimal (`53544f50` es STOP). Se observan 64 bloques como máximo,
64 códigos por bloque; no se guarda una imagen ni se escribe flash. El muestreo
es acotado y no añade esperas al bucle. Es información del principio de cada
intento, no una medición RF de toda la sesión.

La web añade el historial de órdenes, respuestas y totales de imágenes/latidos,
con un límite de 80 entradas. **Copiar diagnóstico** copia el informe completo.
Las lecturas son compatibles con 0.3.8, que no ofrece el historial `VRUN`.
La versión 0.3.9 conserva las particiones y datos del evento.

Se corrige una carrera del visor compartido: `OK VFM` y `END VFM` recibidos en
un mismo bloque USB ya no dejan el estado Recibiendo después de una parada.
Una línea USB vacía tampoco termina una captura. Son fallos reproducibles del
control de la captura; no prueban por sí solos la causa de la ausencia de vídeo
en la placa remota. No se modifica la demodulación ni el programa D32.

Comparación con el independiente que sí recibe vídeo: los cinco módulos DSP,
color/fotogramas y D32 de referencia mantienen sus huellas; `libphy.a` de los
SDK locales 5.5.5 y 6.2 fijado tiene la misma huella SHA-256
`dbf33c418c8d408d4005c849d12a1432deea82e2e5e57de3c8ddf914d104fffb`.
Esto no demuestra igualdad de todo el entorno: inicialización previa, control
USB y versión del resto del SDK siguen siendo diferencias a investigar con RF.


Para aproximar el entorno al independiente, 0.3.9 desactiva únicamente la
persistencia interna de WiFi/PHY y calibra al arrancar, con cuatro buffers RX.
La NVS de la aplicación sigue activa: pilotos, ganancia, perfiles, eventos y
vueltas se conservan. Se prueban las huellas de 18 funciones de captura continua
contra el independiente 0.3.0. Esto reduce diferencias, pero no sustituye la
prueba de vídeo real en la placa remota.

La interfaz VRX reutiliza el componente del visor independiente (DOM, estilos,
controles, selección de captura IQ/D32 y sintonía fina, saturación, reducción de
rastros, entrelazado, métricas y renderizado). Sus módulos se copian con las mismas
huellas; solo se inyecta la sesión que reserva/libera el radio del cronómetro.
Los estilos se aíslan para que el CSS del laptimer no altere el visor.


### 0.3.10: generación del código crítico de VRX

El diagnóstico real de 0.3.9 muestra un productor de ~40 MB/s, sincronismo NTSC
y pérdidas del 42–48 % de las muestras. Un `late` cada ~1–1,5 ms impide completar
un campo de 16,7 ms: la protección contra mezcla de fotogramas se mantiene.
Los STOP del historial proceden de la readquisición de la web cada 1,5 s cuando
no llega ninguna imagen; no son prueba de un fallo CRC ni del VTX apagado.

La comparación de ELF revela dos diferencias de compilación frente al
independiente: GCC14 integra `vf_block_p8` en el bucle situado en flash, pese
a la anotación IRAM, y genera lecturas byte a byte/temporales de pila para los
`memcpy` de cuatro bytes. En el independiente GCC16 mantiene el bloque en IRAM
y emite dos cargas de palabra.

0.3.10 conserva explícitamente los límites de función: el bloque DMA queda en
IRAM y el detector grande de líneas se compila aparte. `video_cvbs_dma.h`
utiliza la alineación real del DMA para emitir dos cargas de 32 bits sin romper
las reglas de aliasing; las entradas no alineadas usan el discriminador original.
`video_cvbs_dsp.h`, D32 y las reglas de integridad del fotograma no se modifican.
La prueba contra un cálculo independiente cubre offsets 0–3, entrada aleatoria,
páginas protegidas y UBSan. No se inventan píxeles para ocultar pérdidas.

Cada compilación C5 ejecuta `tools/check_vrx_codegen.py` después del enlace.
El guard rechaza el ELF anterior y comprueba la ubicación IRAM, el tamaño del
bloque y las cargas de palabra del camino alineado. El informe `VRUN` añade CPU
en MHz, ciclos por byte multiplicados por 100 (`work_cpb_x100`, `disc`, `sync`,
`slice`, `color`) y el bloque de procesamiento más lento en microsegundos.
Son medidas acotadas con contadores existentes, sin escribir flash.
La mejora RF de la placa remota debe confirmarse con una prueba nueva.


### Entorno y memoria del visor independiente · web 0.5.7 / firmware 0.3.11

El C5 se compila con el mismo ESP-IDF 6.2 y GCC 16.1 del receptor independiente:
revisión IDF `25fe69f946311abdaf9ad56591f25fedbc20ac98`. La ruta reproducible es
[`firmware/tools/build_c5_idf.py`](firmware/tools/build_c5_idf.py); produce un
staging `build-c5-idf62/release` con bootloader, particiones, aplicación y ELF
comprobado. Las instrucciones PlatformIO de versiones anteriores se conservan
como contexto histórico; no describen el binario C5 publicado en 0.3.11.

Los buffers DSP y el estado activo se asignan primero en SRAM principal con
capacidad DMA, como en el independiente. El scratch RF reservado conserva un
fallback acotado y la imagen sigue separada del anillo de recepción. El stack
de 6 KiB de la tarea de comandos/VRX se reserva antes de inicializar WiFi para
que no termine en la SRAM LP lenta. El despacho VRX evita retener durante toda
la captura el frame de pila de 1296 bytes del manejador de comandos normal.
El diagnóstico informa de las direcciones y del reparto de memoria utilizado.

La telemetría `VFS` informa de bloques, líneas, sincronismos, pérdidas e imágenes
completas mientras se recibe vídeo. Se serializa fuera de los payloads binarios;
no convierte contadores en imágenes ni mezcla campos. El visor conserva el
mismo puerto USB durante la recuperación de señal y distingue ese estado de
una desconexión física. Sigue mostrando únicamente fotogramas completos válidos.

ESP-DSP se fija a 1.6.4, commit `eedf2a50811195224f07f941250a99bf1368d69e`, con tres
includes explícitos en `ekf.h` (`string.h`, `cstring`, `cmath`) para compilar con
el mismo toolchain. Estos cambios eliminan diferencias verificables de entorno
y memoria. La compilación, el código generado y las pruebas host no certifican
por sí solos la recepción RF completa en el equipo remoto.

### Corrección de arranque 0.3.12

Se inicializan primero los drivers USB/UART mínimos y WiFi. La pila DMA de comandos y la cola USB de 16 KiB se reservan después del pico transitorio de inicialización de WiFi. Los errores tempranos salen directamente por el driver, incluso sin cola. Corrige el orden de reservas de 0.3.11; la validación del arranque y vídeo en la placa remota sigue pendiente.
