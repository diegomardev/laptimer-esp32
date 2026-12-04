# VRX y Laptimer: un solo firmware

Web: https://diegomardev.github.io/laptimer-esp32/#vrx

## Uso

Actualizar una vez mediante **Flashear ESP32** a 0.3.5. Después, entrar en VRX, conectar y comenzar el vídeo. Se usa el mismo selector de canales FPV que en el resto del proyecto. Se puede ajustar ganancia, estándar PAL/NTSC, resolución y color con el vídeo detenido. Restaurar recomendados vuelve a R6, 128 píxeles, color automático, D32 y ganancia 34.

Salir de VRX detiene la captura y devuelve receptor/USB al cronómetro. Los datos del evento permanecen en la web y la placa. Se comprueba que no hay carrera, cuenta atrás ni transferencia de evento en curso antes de cambiar de modo. El firmware repite la comprobación de carrera, aunque el cliente envíe comandos manuales.

Si el navegador dice que no puede abrir el puerto, cerrar otras pestañas o programas que estén usando el ESP32. Si la placa conserva VRX después de cerrar el navegador, una nueva conexión del cronómetro con `LT INFO` recupera el modo normal. Una captura sin lector se detiene por el límite de estancamiento USB.

## Protocolo

- Arranque: Laptimer, protocolos existentes intactos; `LT INFO` añade `vrx: 1` y versión 0.3.5.
- `VRX ENTER`: rechaza carreras activas o pines ocupados; espera un punto seguro del escáner, pausa la producción normal, libera su cola USB y activa transporte de vídeo. Devuelve `OK VRX ENTER` cuando el receptor y USB ya están reservados.
- En VRX: `INFO`, `CAPS`, `FREQ`, `GAIN MANUAL`, `VFMSRC 1`, `PLSB AUTO`, `PVBS`, `PVFRAME`, `VFM`, `STOP` y diagnóstico. `LT START` y las escrituras del evento se rechazan.
- `STOP`: detiene PARLIO/BitScrambler, devuelve los GPIO, completa el paquete pendiente con límite temporal y libera los buffers de vídeo.
- `VRX EXIT`: reinstala la cola/driver USB normal, invalida la calibración RF transitoria y reanuda el escáner. `LT INFO` hace también esta recuperación. El evento no se reescribe al cambiar de modo.

La imagen VFR contiene todas las filas Y y su plano de color reducido, una longitud acotada y CRC del conjunto. El ESP descarta campos incompletos, cruces de campo, muestras sobrescritas, retrocesos de fila y capturas que exceden la duración de un campo. El navegador conserva el último fotograma completo si el siguiente falla.

## Calidad y pruebas

Recepción experimental a resolución reducida. Un CRC correcto acredita el transporte; no garantiza sincronismo RF o calidad óptica. El color procede del burst analógico, con menor resolución de crominancia. No es vídeo digital DJI/HDZero.

La ruta original independiente recibió imagen real del dron en R6. La integración de ambos modos en 0.3.5 solo pudo validarse mediante compilación, pruebas C/JS e interfaz Chrome con la placa desconectada. Queda pendiente comprobar físicamente arranque, memoria libre, cambios repetidos entre modos y recepción con VTX.

Para incidencias: detener vídeo, abrir **Diagnóstico**, leer el informe y anotar resolución/estándar/canal/ganancia. No se graban imágenes ni se envían a terceros.

## Procedencia

Captura/DSP/USB de ESPsoup y colaboradores; D32 y ruta de investigación RX de **Twotoz/C5VRX y colaboradores**: https://github.com/Twotoz/C5VRX · https://twotoz.github.io/C5VRX/ (incluye acceso a Discord). Coherencia de fotogramas y adaptación USB: diegomardev/esp32-c5-video-usb. Consulte THIRD_PARTY_NOTICES.md. No se incorpora código de Panda GPL-2.0-only.
