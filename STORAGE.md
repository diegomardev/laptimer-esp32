# Almacenamiento del evento

La versión 0.3.0 reserva 960 KiB de flash para copias del evento, en dos bancos alternos. Una copia comprimida admite hasta 491.456 bytes. El registro independiente de vueltas conserva sus 2 MiB.

Prueba sintética: 20 pilotos, 20 perfiles, 25 mangas completadas y 800 vueltas ocuparon 115.743 bytes en JSON y 3.773 bytes en gzip. La lectura física por USB devolvió exactamente los mismos datos después de reiniciar durante una sustitución incompleta.

El histórico RF completo permanece en el navegador; una selección limitada también se copia a la placa. El guardado del evento incluye pilotos, canales, calibración, configuración, mangas, intentos, resultados y cuadro.

Desde la web 0.3.1 se puede dedicar hasta 384 KiB comprimidos a señales al finalizar
las sesiones, dentro de esa misma copia de 491.456 bytes. Los eventos y los tiempos
tienen prioridad. Se conservan 10 sesiones por defecto, configurable hasta 100,
sin superar la cuota en bytes. No cambia la partición ni el firmware 0.3.0.



## Ganancia independiente · firmware 0.3.2

Namespace NVS `lt_receiver`, clave `gain`: blob de 12 bytes con esquema, valor y
revisión. Se conserva separado de las particiones ltevent y ltjournal. NVS añade
su propia sobrecarga, por lo que 12 bytes no equivalen a su ocupación física.
`LT GAIN?` consulta la preferencia; `LT GAIN n` valida 30–45, confirma la escritura
y aplica la ganancia. Repetir el mismo valor no vuelve a escribir NVS. Se rechazan
cambios durante una manga activa. Un error de NVS no confirma un guardado.
El campo gain_store=1 de LT STATUS anuncia esta capacidad.

La igualdad del evento excluye settings.receiverGain; desde web 0.4.23 la copia
general sí lo incluye para disponer de un respaldo completo. Las copias antiguas
siguen siendo legibles. Cambiar solo este ajuste mantiene el hash y la
revisión del evento. Al conectar, la preferencia NVS de la placa tiene prioridad
sobre la copia local. Si aún no existe, se migra el ajuste local o se usa 35.


## Cambios incrementales · web 0.4.23 / firmware 0.3.3

Se conserva la partición de 960 KiB y sus dos bancos. El protocolo STORE de
esquema 2 distingue la revisión de la base y la revisión actual. Cada cambio
confirmado incrementa esta última: no se decide la igualdad por el nombre del
evento. Una conexión con la misma identidad, revisión y CRC no vuelve a enviarlo.

La web compara con la última copia confirmada y transmite un paquete gzip con
las operaciones necesarias. Los arrays identificados por id conservan las
mangas, históricos y señales que no cambian. Al terminar una manga se añaden sus
resultados y su señal, y se actualizan las plazas afectadas en las siguientes
rondas. La ganancia mantiene su pequeño registro NVS independiente.

`LT STORE PATCH <revision-base> <bytes> <crc>` inicia un cambio. PUT y COMMIT
conservan su confirmación transaccional. `LT STORE DELTA INFO/GET` permite recuperar
los cambios desde otro ordenador. Se comprueban CRC, continuidad de revisiones,
esquema y hash del resultado reconstruido. El evento reconstruido incluye todos
los datos de la copia general, también los ajustes guardados por separado.

Los cambios ocupan múltiplos de 256 bytes en flash; la base usa múltiplos de
4096. Un cambio incompleto no sustituye al último confirmado. Al faltar espacio,
o al llegar a 256 cambios, se escribe una base consolidada y se rota si hace
falta. No se aumenta la cuota de señales ni se eliminan resultados para guardar
una señal. Los guardados del evento están bloqueados durante la manga: el
cronometraje sigue utilizando su registro nativo independiente.

Una web anterior no entiende el esquema 2: debe recargarse tras actualizar el
firmware. La web nueva sigue leyendo placas con el esquema 1, con guardados
completos hasta actualizar su firmware.
