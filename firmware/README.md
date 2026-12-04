# Laptimer ESP32-C5 + VRX · firmware 0.3.12

Derivado de **CapnBry/widscan58** (GPL-3.0-or-later), revisión
`4b101a29dd6fe2708d93a4231944e56bd3af0a25`. Conserva su radio, DSP y protocolo.
La ampliación `src/laptimer/` añade cronometraje autónomo y registro de pasos.
Solo se ha probado físicamente el ESP32-C5HF4 rev. 1.2, flash de 4 MB, sin PSRAM,
con USB nativo Serial/JTAG. No requiere RX5808 ni otro receptor externo.

## Compilar ESP32-C5 (0.3.11)

El C5 publicado utiliza exactamente el entorno del visor independiente:
**ESP-IDF 6.2**, revisión `25fe69f946311abdaf9ad56591f25fedbc20ac98`, y su
**GCC 16.1** (`esp-16.1.0_20260609`). Se necesita Python 3.11+ y la instalación
de herramientas de esa revisión de IDF. En una copia de ESP-IDF:

```sh
git checkout 25fe69f946311abdaf9ad56591f25fedbc20ac98
git submodule update --init --recursive
./install.sh esp32c5
. ./export.sh
```

Con ese entorno activado, desde la carpeta de este firmware:

```sh
python3 tools/build_c5_idf.py --build-dir build-c5-idf62 --jobs 4
```

El script rechaza un `IDF_PATH` con otra revisión. Materializa el componente
oficial ESP-DSP 1.6.4, commit `eedf2a50811195224f07f941250a99bf1368d69e`, y añade
solo los includes `<string.h>`, `<cstring>` y `<cmath>` que requiere `ekf.h` con
este compilador. Si ya se dispone de ese fuente oficial verificado, se puede
pasar `--dsp-dir /ruta/esp-dsp`; la opción por defecto obtiene el commit fijado.
El gestor de componentes se desactiva para esa compilación y no resuelve otra
versión de ESP-DSP.

Después del enlace se ejecuta `check_vrx_codegen.py`, que comprueba la ubicación
IRAM y las cargas por palabra de la ruta D32. La carpeta de staging
`build-c5-idf62/release` contiene `bootloader.bin`, `partitions.bin`, `firmware.bin`
y `firmware.elf`. Los tres `.bin` son los archivos separados para actualizar;
el ELF sirve para verificar e inspeccionar el código generado. La publicación
web incorpora tamaños y huellas SHA-256 en `dist/firmware-manifest.json`.

`platformio.ini` conserva la ruta anterior pioarduino 55.03.312-1 / IDF 5.5.5
para desarrollo de otras variantes y comparación histórica. Para reproducir
el C5 0.3.11 se utiliza el script IDF anterior. El proyecto no activa WiFi de
red ni un punto de acceso: la comunicación es USB. Cualquier cambio futuro de
SDK debe validar la captura RF y los límites de memoria del C5.

## Grabar

Primero guarda una copia completa de TU placa, fuera del repositorio público:

```sh
python -m esptool --chip esp32c5 --port /dev/ttyACM0 read-flash 0 0x400000 original.bin
python -m esptool --chip esp32c5 --port /dev/ttyACM0 --baud 921600 write-flash \
  0x2000 build-c5-idf62/release/bootloader.bin \
  0x8000 build-c5-idf62/release/partitions.bin \
  0x10000 build-c5-idf62/release/firmware.bin
```

Instala esptool en el entorno Python si no está disponible. Ajusta el puerto.
Cierra cualquier web o monitor serie que esté utilizando la placa.
No se necesita `erase-flash`, ni modificar eFuses. Se conservan NVS y PHY.
**No uses el binario combinado `firmware.factory.bin` para actualizar una placa
con datos**: su relleno puede borrar configuración entre las particiones.

El registro `ltjournal` ocupa `0x200000..0x3fffff`. Comprueba en tu copia que
esta zona está libre antes de instalar en una placa con otro firmware.

## Conectar la web

Abre https://diegomardev.github.io/laptimer-esp32/ en Chrome o Edge de escritorio,
pulsa **Conectar ESP32** y selecciona USB JTAG/serial debug unit (VID 303A).
Web Serial requiere HTTPS o localhost y un permiso del navegador.
Los datos de simulación y los del dispositivo se identifican por separado.
Rango de frecuencias del backend C5: **5345–5945 MHz**. Hasta 8 puestos activos.
La web configura canales, FFT y umbrales en RAM; no ejecuta `CONFIG SAVE/RESET`.
La calibración para próximas mangas se incluye en la copia del evento en la placa.

## Cronometraje

La placa mide y decide cada paso, incluso sin la web. Entrada abre un cruce y
salida lo confirma. El instante es el primer máximo más alto de ese cruce,
no la entrada al umbral. La vuelta aparece al cerrar la ventana de detección.
La vuelta mínima no desplaza el inicio de la siguiente vuelta al rechazar ruido.
Hay salida por primer paso o conjunta, entrenamiento, carrera por tiempo y
final por vueltas. Los pilotos que llegan a la meta dejan de sumar.
Los cambios de umbral se aplican hacia delante y conservan un pico ya abierto.
Los pasos manuales se identifican como tales, también en el registro.
La resolución de los eventos es 1 ms; **no equivale a una precisión RF de 1 ms**:
el muestreo depende del barrido. La web limita normalmente a 50 rotaciones/s,
y la carga de canales/FFT puede reducir esa tasa. Necesita calibración en pista.
RSSI normalizado: `round(clamp((dBFS + 63.75) * 400 / 255, 0, 100))`;
no es una medida de potencia en dBm.

## Persistencia y límites de esta primera versión

Cada inicio, configuración, paso, rechazo, umbral y fin se escribe en flash
antes de notificarse al host. Registros fijos de 64 bytes con CRC32; el arranque
ignora escrituras incompletas y continúa en un espacio nuevo. No sobrescribe
registros anteriores: hay **32.768 registros**, compartidos por todas las mangas.
Una vuelta consume un registro; el resto de eventos también consume espacio.
Al llenarse o fallar una escritura, el cronometraje se detiene y emite `LT FAULT`.
No se incluye aún una acción de borrado del registro: exporta antes de mantenerlo.

El espacio de trabajo se guarda comprimido en `ltevent`, una partición de 960 KiB
(`0x110000..0x1fffff`) con dos bancos de 480 KiB. La aplicación dispone de 1 MiB
(`0x10000..0x10ffff`). No cambia la ubicación ni capacidad del registro de vueltas.
La actualización comprueba que la nueva zona esté vacía o ya sea `ltevent`.

Cada versión lleva revisión, longitud y CRC32. Se reserva por páginas de 4 KiB,
se escribe por fragmentos de 96 bytes y se confirma con una marca final después
de verificar toda la carga. El arranque conserva el último registro completo;
una escritura incompleta nunca sustituye la copia anterior. Al rotar se borra
únicamente el banco que no contiene esa copia. No se borra durante una manga.
La revisión base evita sobrescribir una edición más reciente. Capacidad máxima
de carga: 491.456 bytes comprimidos; el navegador limita la expansión a 8 MiB.

La web sincroniza pilotos, ajustes, eventos y sus mangas/intentos, resultados,
cuadro, perfiles y vinculación de la sesión nativa. Otro ordenador recupera los
nombres y el evento. Ante dos versiones modificadas se exige elegir; se conserva
un respaldo local antes de sustituir la copia del navegador. Antes de la salida
se confirma el guardado de la vinculación a la manga. Durante el vuelo el registro
nativo es quien conserva los pasos; la copia completa del resultado se actualiza
al finalizar, evitando escribir una copia completa por cada muestra o vuelta.
Los perfiles modificados también se sincronizan; una rotación necesaria durante
el vuelo queda pendiente y se indica, sin afirmar que está guardada.

**Recuperar placa** permite importar registros de vueltas adicionales. Tras un
reinicio la sesión sin fin queda interrumpida, sin inventar tiempo ni pasos.
La señal completa para revisión permanece en el navegador mientras está conectado;
la flash no conserva aún ese histórico RF. Una desconexión deja un hueco en esa
señal. La exportación JSON sigue siendo un respaldo externo recomendable.

No se ha validado todavía el paso físico de drones por una meta ni su precisión
frente a un cronómetro de referencia. Las pruebas manuales y sintéticas no
sustituyen la calibración real con VTX, antena, ubicación y potencia elegidas.

## Protocolo añadido (ASCII entre tramas binarias widscan58)

- `LT INFO` / `LT STATUS`: JSON de versión, reloj, sesión y espacio libre.
- `LT CFG puesto MHz entrada salida`: puesto 0–7, solo antes de empezar.
- `LT START id puestos modo duración_ms mínima_ms salida vueltas retraso_ms`:
  modo 0 entrenamiento / 1 tiempo / 2 vueltas; salida 0 primer paso / 1 conjunta.
- `LT THR puesto entrada salida`: ajusta sin cerrar el pico en curso.
- `LT PASS puesto`: paso manual; `LT STOP`: termina y confirma picos abiertos.
- `LT READ cursor cantidad`: hasta 32 posiciones por página; termina con `LT END`.
- `LT EVENT {...}`: registro persistido con `boot`, `session` y `seq` para deduplicar.
- Trama binaria **7**: `uint32_le uptime_ms, uint8 puesto, uint8 nivel, uint16 reservado`.
  Comparte cabecera/CRC con widscan58. Usa el instante de captura del detector.

Tipos de evento: 1 inicio, 2 configuración, 3 primer paso, 4 vuelta,
5 vuelta corta, 6 fin, 7 cambio de umbral. No conectes dos clientes al mismo USB.

## Protocolo de copia del evento

- `LT STORE INFO`: placa, revisión, longitud, CRC, capacidad, uso y espacio de anexado.
- `LT STORE BEGIN revisión_base longitud crc32`: inicia una versión nueva.
- `LT STORE PUT offset hex`: fragmento secuencial de hasta 96 bytes.
- `LT STORE COMMIT`: verifica la carga, confirma y devuelve `LT STORE {...}`.
- `LT STORE ABORT`: cancela la carga sin tocar la última versión confirmada.
- `LT STORE GET revisión offset longitud`: lee hasta 96 bytes de la versión indicada.

El firmware trata la carga gzip/JSON como datos opacos; la web valida el esquema.

### Cambios de 0.3.1

La emisión en directo de eventos guardados usa la cola USB sin esperar si se llena; el registro en flash conserva el paso para recuperarlo. Las lecturas solicitadas del registro conservan su entrega normal. El almacenamiento anuncia bloques de 192 bytes; clientes antiguos siguen pudiendo usar 96. Se mantienen las particiones, el SDK y el formato de los datos.


### Laptimer 0.3.2: receiver preference

`LT STATUS` advertises `gain_store:1`. `LT GAIN?` returns `LT GAIN` JSON with
schema, value, revision, saved and fault. `LT GAIN 30..45` persists a separate
12-byte logical NVS blob, applies it, and returns the confirmed preference.
It refuses active native races. Monitor mode starts from the saved value (35
when absent). RotorHazard's separate CONFIG SAVE settings are preserved.
No event snapshot upload is needed for gain adjustments.


## Copia incremental · 0.3.3

STORE anuncia esquema 2: base gzip más cambios gzip confirmados, con revisión,
CRC y marcador de commit. PATCH añade registros con reserva de 256 bytes sin
borrar bancos. BEGIN sigue creando una base completa; la web consolida cuando
falta espacio o se alcanzan 256 cambios. DELTA INFO y DELTA GET recuperan cada
actualización. Nunca se inicia BEGIN/PATCH durante una manga activa. Se conservan
NVS, particiones, SDK y el registro de cronometraje independiente de 2 MiB.

Las pruebas nativas cubren interrupciones en cada byte, continuidad, CRC,
checkpoint no alineado a página, rotación y recuperación. Ejecuta las pruebas
web para comprobar también la reconstrucción JSON y las señales comprimidas.


## Nombres WiFi · 0.3.4

`WIFI SCAN 24` / `WIFI SCAN 58` escucha únicamente anuncios beacon en 13/28
canales, durante unos 2,1/4,5 segundos. No se conecta a redes ni envía sondas.
Hasta 32 respuestas `WIFI AP` contienen SSID hexadecimal, BSSID, canal y RSSI;
`WIFI END` confirma el total y los canales escuchados/no disponibles. Un SSID
vacío o con bytes cero representa una red oculta. La web trata el nombre como
texto, nunca HTML, y mantiene las redes vistas solamente en la pestaña.

La tarea de captura posee la radio durante la escucha y restablece después el
modo SDR y sus cachés. No se permite mientras corre una manga; LT START también
rechaza una búsqueda pendiente. No cambia NVS, ganancia, eventos ni vueltas.
El pequeño controlador del almacén se reserva en heap para mantener intacta la
protección de SRAM 0x40820000–0x40840000. La tabla de nombres se reserva solo
mientras se escucha y se libera al terminar.


## Firmware único: VRX y cronometraje

Este paquete incluye ambos modos. Arranca en Laptimer; `VRX ENTER` reserva el receptor y cambia el transporte a vídeo. `STOP` termina el flujo, `VRX EXIT` restaura el USB del cronómetro y libera el escáner. `LT INFO` recupera también el modo normal si se cerró el visor. No hace falta reflashear para cambiar de modo. Una manga activa impide entrar en VRX. Los comandos de evento no se ejecutan mientras VRX está activo. El vídeo no escribe en NVS, ltevent ni ltjournal.

La web de Laptimer incorpora instalador y visor: https://diegomardev.github.io/laptimer-esp32/#vrx

La compilación de esta integración es para ESP32-C5 y ESP-IDF 5.5.5 (PlatformIO Core 6.2.0 y plataforma pioarduino fijada en platformio.ini). No usar otro target. El programa `video_d32.bsasm` se ensambla mediante el componente BitScrambler del SDK.

### Memoria y exclusión

- 0x40820000–0x4082dfff: anillo DMA de 56 KiB en VRX, misma dirección que el independiente.
- 0x40830000–0x40839fff: fotograma completo reservado (40 KiB).
- 0x4083a000–0x4083ffff: buffers de trabajo (24 KiB, salidas de 24 líneas).

El área RF completa se cede exclusivamente al vídeo. Sus tablas FFT y cachés
de calibración/ganancia del analizador son temporales y se reconstruyen o
invalidan antes de devolverle el control. Los datos del evento permanecen en
sus particiones. Se mantiene el guard de enlazado que impide que IRAM, datos
o BSS invadan esta área. El reloj del cronómetro y el escáner no despiertan
periódicamente mientras VRX posee el receptor.

Los ocho pines de bucle PARLIO (0, 1, 3, 4, 5, 7, 10 y 23) deben estar libres. El firmware rechaza entrar si la configuración de GPIO los está usando. Se restablecen como entradas al terminar la captura.

### Validación y límites

La captura procede del firmware experimental de vídeo que recibió imagen real en R6. La integración unificada se compiló y pasó las pruebas automáticas de exclusión y fotogramas, pero no se pudo comprobar en la placa durante su publicación porque estaba desconectada. La calidad y estabilidad del vídeo siguen siendo experimentales; no se garantiza imagen perfecta ni resolución PAL/NTSC completa.

Ver THIRD_PARTY.md y LICENSE para procedencia y condiciones GPL.

## Memoria VRX 0.3.6

El fotograma usa el área RF reservada de 40 KiB, compartida exclusivamente con
el analizador detenido. Sus tablas FFT se regeneran antes de reanudarlo. Los
buffers de vídeo usan los últimos 8 KiB del banco de captura, fuera del anillo
DMA de 56 KiB. No se requiere un bloque contiguo del heap para la imagen.
Consulte [VRX](../docs/VRX.md) para el mapa y las comprobaciones pendientes.

## Sintonización VRX 0.3.7

Restablece la secuencia 5 GHz de `ESPsoup/main/targets/esp32c5/tuning.h`: driver
en banda dual, canal 140 de referencia, `phy_change_channel` a los MHz exactos y
aplicación posterior del modo RX y la ganancia. El bloqueo PHY no se mantiene
al llamar a las API públicas WiFi, evitando un bloqueo anidado. Se comprueba
la lectura de frecuencia y banda con los offsets del PHY C5 fijado. Los errores
del driver se devuelven al host y no se inicia DMA con una sintonización fallida.
Al salir se restauran banda y canal previos; no cambia ninguna partición o dato
del evento. `PCFG?` informa de frecuencia solicitada/aplicada, banda y error.

## Referencia independiente 0.3.8

La captura y salida usan el mismo anillo y la misma capacidad de líneas del
firmware independiente 0.3.0. El banco se presta a VRX con uso exclusivo; la
imagen no necesita reservarse en el heap. Los módulos de color, reconstrucción,
segmentación y protocolo son idénticos a esa referencia y se comprueban por
SHA-256 en las pruebas. No se afirma recepción integrada física sin repetirla
en la placa. Ver docs/VRX.md y las notas de la versión.


### 0.3.9: diagnóstico de los intentos VRX

`CAPS` anuncia `VRXTRACE`; `VRUN? 0` a `VRUN? 3` leen los cuatro últimos intentos
terminados. Se conservan en RAM únicamente mientras VRX está activo. El informe
no arranca una captura ni cambia el canal. Campos: duración en microsegundos,
bytes producidos y nodos/EOF de DMA, pérdida/late, líneas y VSYNC, imágenes,
códigos D32 muestreados al principio y orden de parada en hexadecimal. No es
una confirmación de recepción analógica ni un cálculo de calidad RF. No se
escribe nada en NVS ni en el evento. Una línea vacía no detiene `VFM`.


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


### 0.3.11: entorno común, memoria rápida y telemetría en directo

Se utiliza la revisión de IDF/GCC del independiente indicada arriba. El stack
comandos/VRX de 6144 bytes se reserva con capacidades DMA/INTERNAL/8BIT antes
de WiFi; una falta de memoria se notifica al arrancar. Se elimina el frame
retenido de 1296 bytes del manejador normal durante la captura VRX. Los buffers
DSP y el estado activo usan preferentemente SRAM principal con capacidad DMA,
y el scratch RF queda como fallback limitado. Imagen y DMA de entrada siguen
sin solaparse. `PCFG` y `VRUN` informan de direcciones/capacidades efectivas.

`CAPS` anuncia `LIVEVFS`. Durante la captura se puede emitir `VFS {JSON}` con
contadores de avance hasta cuatro veces por segundo, únicamente cuando no hay
un payload VFR pendiente. No realiza escrituras SPI ni rellena imágenes con
filas de otro campo. La web usa esos contadores para explicar qué está haciendo
el receptor y mantiene la misma conexión USB durante la recuperación de señal.
El cambio de modo conserva las particiones, el evento y el registro de vueltas.
La validación de RF integrada en una placa real sigue siendo necesaria.

### 0.3.12: pico de memoria del arranque

USB/UART se inicializan sin cola ni tarea de salida. WiFi se inicializa antes de reservar la pila DMA de comandos y la cola normal de 16 KiB. La pila sigue exigiendo SRAM principal DMA, sin aceptar SRAM LP. Los errores de arranque se notifican por los drivers mínimos. Es necesaria una prueba física del arranque remoto.
