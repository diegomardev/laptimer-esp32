# VRX y Laptimer: un solo firmware

Web: https://diegomardev.github.io/laptimer-esp32/#vrx

## Uso

Actualizar una vez mediante **Flashear ESP32** a 0.3.10. Después, entrar en VRX, conectar y comenzar el vídeo. Se usa el mismo selector de canales FPV que en el resto del proyecto. Se puede ajustar ganancia, estándar PAL/NTSC, resolución y color con el vídeo detenido. Restaurar recomendados vuelve a R6, 128 píxeles, color automático, D32 y ganancia 34.

Salir de VRX detiene la captura y devuelve receptor/USB al cronómetro. Los datos del evento permanecen en la web y la placa. Se comprueba que no hay carrera, cuenta atrás ni transferencia de evento en curso antes de cambiar de modo. El firmware repite la comprobación de carrera, aunque el cliente envíe comandos manuales.

Si el navegador dice que no puede abrir el puerto, cerrar otras pestañas o programas que estén usando el ESP32. Si la placa conserva VRX después de cerrar el navegador, una nueva conexión del cronómetro con `LT INFO` recupera el modo normal. Una captura sin lector se detiene por el límite de estancamiento USB.

## Protocolo

- Arranque: Laptimer, protocolos existentes intactos; `LT INFO` añade `vrx: 1` y versión 0.3.8.
- `VRX ENTER`: rechaza carreras activas o pines ocupados; espera un punto seguro del escáner, pausa la producción normal, libera su cola USB y activa transporte de vídeo. Devuelve `OK VRX ENTER` cuando el receptor y USB ya están reservados.
- En VRX: `INFO`, `CAPS`, `FREQ`, `GAIN MANUAL`, `VFMSRC 1`, `PLSB AUTO`, `PVBS`, `PVFRAME`, `VFM`, `STOP` y diagnóstico. `LT START` y las escrituras del evento se rechazan.
- `STOP`: detiene PARLIO/BitScrambler, devuelve los GPIO, completa el paquete pendiente con límite temporal y libera los buffers de vídeo.
- `VRX EXIT`: reinstala la cola/driver USB normal, invalida la calibración RF transitoria y reanuda el escáner. `LT INFO` hace también esta recuperación. El evento no se reescribe al cambiar de modo.

La imagen VFR contiene todas las filas Y y su plano de color reducido, una longitud acotada y CRC del conjunto. El ESP descarta campos incompletos, cruces de campo, muestras sobrescritas, retrocesos de fila y capturas que exceden la duración de un campo. El navegador conserva el último fotograma completo si el siguiente falla.

## Memoria (0.3.6)

`ERR vframe_memory` en 0.3.5 se debía a reservar un fotograma contiguo en el
heap compartido con el cronómetro. Ahora la imagen ocupa los primeros 40 KiB
del banco RF reservado, prestados por el analizador mientras está pausado. El
fotograma más grande de la web (256 × 144, color de 16 segmentos) usa 39.168
bytes. La caché RF de +0xa000 a +0xffff permanece intacta. El anillo de recepción
ocupa 56 KiB del banco superior; sus últimos 8 KiB albergan buffers de trabajo.
Las capturas de calibración terminan antes de inicializar esos buffers.
Al salir de VRX se regeneran los coeficientes FFT y se invalida la ventana PSD
antes de devolver el receptor al cronometraje. No se liberan ni reasignan las
tablas de índices del analizador.

La cola USB intenta 16, 8 y 4 KiB: una cola menor puede reducir FPS, pero no
permite enviar imágenes parciales. `DSTAT?` informa de heap libre, bloque mayor,
memoria reservada y cola USB seleccionada. No se modifican particiones.

## Calidad y pruebas

Recepción experimental a resolución reducida. Un CRC correcto acredita el transporte; no garantiza sincronismo RF o calidad óptica. El color procede del burst analógico, con menor resolución de crominancia. No es vídeo digital DJI/HDZero.

La ruta original independiente recibió imagen real del dron en R6. La corrección de memoria en 0.3.6 solo pudo validarse mediante compilación, pruebas C/JS e interfaz Chrome con la placa desconectada. Queda pendiente comprobar físicamente arranque, memoria libre, cambios repetidos entre modos y recepción con VTX.

Para incidencias: detener vídeo, abrir **Diagnóstico**, leer el informe y anotar resolución/estándar/canal/ganancia. No se graban imágenes ni se envían a terceros.

## Procedencia

Captura/DSP/USB de ESPsoup y colaboradores; D32 y ruta de investigación RX de **Twotoz/C5VRX y colaboradores**: https://github.com/Twotoz/C5VRX · https://twotoz.github.io/C5VRX/ (incluye acceso a Discord). Coherencia de fotogramas y adaptación USB: diegomardev/esp32-c5-video-usb. Consulte THIRD_PARTY_NOTICES.md. No se incorpora código de Panda GPL-2.0-only.

## Sin líneas ni sincronismo (0.3.7)

La 0.3.7 recupera la sintonización 5 GHz del visor independiente. `PCFG` informa
de la frecuencia pedida y la leída del PHY, `band_5g` y el último error. Para
R6 sin ajuste fino debe mostrar `freq_mhz 5843 phy_mhz 5843 band_5g 1`.
Esto verifica configuración, no la presencia o potencia de un VTX. `PSTAT peak`
se mide al iniciar cada captura; un pico bajo no permite concluir por sí solo
si el dron está apagado, emite en otro canal o existe un problema RF.

La corrección se ha compilado para C5 y se prueba la secuencia real de llamadas,
los errores, lectura incoherente y 1000 ciclos de restauración con driver simulado.
No se ha podido repetir la prueba con un dron en el equipo de desarrollo.

La búsqueda de sincronismo D32 conserva ahora una ventana de muestras entre
bloques de búsqueda. Un bloque aislado de 204,8 µs no siempre contiene los
cuatro pulsos necesarios; la prueba PAL reproducía cero líneas antes del
cambio. La prueba sintética pasa en PAL/NTSC, las tres resoluciones y seis
fases de bloque, y rechaza una entrada constante. Comprueba sincronismo
horizontal; no sustituye una prueba RF, de color ni de fotogramas reales.

## Integración alineada con el independiente (0.3.8)

VRX posee toda el área RF durante la captura. El anillo de 56 KiB usa la misma
base `0x40820000` del independiente 0.3.0. La imagen reserva 40 KiB en
`0x40830000` y el trabajo 24 KiB en `0x4083a000`; la capacidad de salida vuelve
a 24 líneas. Las notas de memoria 0.3.6 anteriores describen esa versión,
no este mapa. Las cachés RF y ganancia temporales se invalidan y las tablas FFT
se reconstruyen antes de devolver el área al analizador.

Escáner y reloj esperan una notificación mientras VRX está activo. La web
atiende el receptor de vídeo y no actualiza en segundo plano carrera o
calibración. El diagnóstico incluye la identidad del firmware y el último
`END VFM`, igual que el visor independiente. Se conserva la protección frente
a iniciar vídeo durante una manga. El firmware no borra el evento al cambiar
de modo. SDK fijado de la integración: ESP-IDF 5.5.5; la validación RF necesita
comparación física y no queda probada únicamente por igualdad del código DSP.


## Diagnóstico ampliado (web 0.5.5 / firmware 0.3.9)

Después de una prueba breve, detener el vídeo y pulsar **Leer diagnóstico** y
**Copiar diagnóstico**. El VTX puede estar apagado al leer: se consultan los
últimos intentos conservados en RAM. Mantener VRX conectado hasta copiar el
informe. `VRUN 0` es el más reciente, los siguientes permiten ver los intentos
anteriores a una readquisición. `WEB_TRACE` muestra cuándo se enviaron FREQ,
GAIN, VFM y STOP y qué contestó el ESP. No contiene fotogramas ni eventos.

El último intento de un solo bloque puede ser la parada durante una
readquisición, no el intento que agotó la espera sin imagen. No atribuir el
fallo a RF, RAM, sincronismo o USB solo a partir de ese contador. La corrección
web de `OK`+`END` simultáneos evita presentar como activa una captura terminada.
La causa de la falta de imagen necesita confirmación con los nuevos contadores.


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


Diferencias conservadas: el unificado se compila con ESP-IDF 5.5.5 y el
independiente 0.3.0 con su 6.2 fijado; la biblioteca PHY coincide, el SDK completo
no. El unificado mantiene la corrección de adquisición PAL/NTSC de 0.3.7 en
`demod_dsp.h`, validada con señal sintética, y añade el control de entrada/salida
y diagnóstico. No se afirma que ambos binarios sean iguales ni que esta
comparación confirme ya recepción real con el unificado.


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
