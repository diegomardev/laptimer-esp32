const pairs = [
 ['Reparto adaptado con repesca','Adapted repechage distribution'],
 ['Valores por defecto GWL: 4 pilotos por manga, 1 vuelta para clasificar y 2 avances. Puedes personalizarlos. Cambiar pilotos por manga o avances adapta el cuadro de repesca; la gran final conserva la ventaja de Winners.','GWL defaults: 4 pilots per heat, 1 qualifying lap and 2 advancing. These can be customized. Changing heat size or advancement adapts the repechage bracket; Winners keep their grand final advantage.'],
 ['Repesca personalizada','Custom repechage'],
 ['El número de avances se aplica a cada manga; en grupos incompletos queda limitado para que siempre haya eliminación. Los descartados de Winners pasan a repesca.','Advancement applies to each heat; incomplete groups are capped so someone is always eliminated. Pilots dropping from Winners enter repechage.'],
 ['Selecciona todos los pilotos una sola vez en orden de llegada.','Select every pilot once in finishing order.'],

 ['Espera a que termine la conexión o el guardado.','Wait for the connection or save to finish.'],
 ['Cambiar piloto','Change pilot'],['Cambiar canal','Change channel'],['Guardar cambios','Save changes'],
 ['Se conserva el canal del puesto. Si eliges otro piloto activo, se intercambian los puestos.','The seat channel is retained. Choosing another active pilot swaps their seats.'],
 ['Termina la sesión antes de cambiar pilotos o canales.','Finish the session before changing pilots or channels.'],
 ['La selección de pilotos ha cambiado. Abre de nuevo el editor.','The pilot selection has changed. Open the editor again.'],
 ['Sesión libre preparada con los cambios.','Free session prepared with the changes.'],

 ['Analizador RF pausado durante la manga.','RF analyzer is paused during the heat.'],['RF · PAUSADO DURANTE LA MANGA','RF · PAUSED DURING HEAT'],['El evento se guarda al terminar la manga.','The event is saved after the heat.'],
 ['Los ajustes de esta fase de finales quedan fijos después de su primera salida.','This finals stage is locked after its first start.'],
 ["Formato de finales", "Finals format"],
 ["Eliminación simple", "Single elimination"],
 ["Galicia Whoop League · Top 16 con repesca", "Galicia Whoop League · Top 16 with repechage"],
 ["GWL: 16 clasificados por vuelta rápida, 4 pilotos por manga y 2 avances. Bloques A–D, Winners y Losers. Gran final: 1 victoria desde Winners o 2 desde Losers, hasta 3 mangas.", "GWL: top 16 by fastest lap, 4 pilots per heat, 2 advance. Groups A–D, Winners and Losers. Grand final: 1 win from Winners or 2 from Losers, up to 3 heats."],
 ["Según cuadro GWL · A: 1, 16, 8, 9", "GWL chart · A: 1, 16, 8, 9"],
 ["Cuadro con repesca", "Repechage bracket"],
 ["Bloques A–D", "Groups A–D"],
 ["Bloques", "Groups"],
 ["Cuartos / Repesca 1", "Quarter-finals / Repechage 1"],
 ["Semifinal / Repesca 2", "Semifinal / Repechage 2"],
 ["Repesca 3", "Repechage 3"],
 ["Semifinal de repesca", "Repechage semifinal"],
 ["Gran final", "Grand final"],
 ["Gran final · F1", "Grand final · F1"],
 ["Gran final · F2", "Grand final · F2"],
 ["Gran final · F3", "Grand final · F3"],
 ["Repesca · Losers", "Repechage · Losers"],
 ["Finalista de F1", "F1 finalist"],
 ["Los dos primeros de cada manga avanzan. En Winners, tercero y cuarto bajan a repesca. En Losers, quedan eliminados.", "The top two in each heat advance. In Winners, third and fourth enter repechage. In Losers, they are eliminated."],
 ["Winners: 1 victoria · Losers: 2 victorias · Máximo 3 mangas", "Winners: 1 win · Losers: 2 wins · Up to 3 heats"],
 ["Resultado GWL y puntos de liga", "GWL results and league points"],
 ["RONDA", "ROUND"],
 ["PUNTOS FINAL", "FINAL POINTS"],
 ["PUNTOS LIGA", "LEAGUE POINTS"],
 ["Orden oficial de llegada", "Official finishing order"],
 ["Confirmar orden", "Confirm order"],
 ["Empate de llegada: confirma el orden con el lápiz.", "Tied finish: confirm the order with the pencil."],
 ["Revisa el orden de llegada con el lápiz.", "Review the finishing order with the pencil."],
 ["Las mangas del cuadro GWL son necesarias para la repesca. Puedes repetirlas o editar sus pilotos.", "GWL bracket heats are required for repechage. You can repeat them or edit their pilots."],
 ["Confirma el orden completo de llegada en el editor de la manga GWL.", "Confirm the full finishing order in the GWL heat editor."],
 ["Completa y revisa los resultados de esta fase antes de avanzar.", "Complete and review this stage before advancing."],
 ["Solo se puede corregir el orden de la fase actual terminada.", "Only finished heats in the current stage can have their order corrected."],
 ["Selecciona los cuatro pilotos una sola vez en orden de llegada.", "Select each of the four pilots once in finishing order."],
 ["En las siguientes mangas de la gran final se conservan los mismos cuatro finalistas.", "The same four finalists remain in subsequent grand final heats."],
 ["El formato GWL necesita al menos 16 pilotos inscritos.", "The GWL format needs at least 16 registered pilots."],
 ["El formato GWL necesita 16 pilotos con tiempo válido.", "The GWL format needs 16 pilots with valid times."],
 ["Formato de finales no válido.", "Invalid finals format."],

 ['Flashear ESP32','Flash ESP32'],

 ['Conecta el ESP32 para iniciar o terminar la manga.','Connect the ESP32 to start or stop the heat.'],
 ['Resultados de la placa recuperados.','Board results recovered.'],
 ['Recuperar placa','Recover board'],['ESP32 desconectado','ESP32 disconnected'],['Desconectar ESP32','Disconnect ESP32'],
 ['Iniciar barrido RF','Start RF scan'],['SEÑAL RF REAL','LIVE RF SIGNAL'],['RF · PAUSADO','RF · PAUSED'],['RF · ESPERANDO DATOS','RF · WAITING FOR DATA'],
 ['Cronometraje ESP32-C5 · USB','ESP32-C5 timing · USB'],['+ Paso manual','+ Manual pass'],['OCUPACIÓN','OCCUPANCY'],
 ['Medición RF real. Las sugerencias comparan energía y separación; no garantizan un canal libre.','Live RF measurement. Suggestions compare energy and spacing; they do not guarantee a clear channel.'],
 ['Canales medidos con menor energía. Solo se comparan frecuencias cubiertas por el barrido.','Measured channels with lower energy. Only frequencies covered by the scan are compared.'],
 ['Escala normalizada 0–100. Con USB conectado se muestra la señal de la placa.','Normalized 0–100 scale. When USB is connected, this shows the board signal.'],['SEÑAL · 0–100','SIGNAL · 0–100'],
 ['Últimas 30 sesiones, guardadas en este navegador.','Last 30 sessions, saved in this browser.'],
 ['Termina la manga antes de volver al simulador.','Finish the heat before returning to the simulator.'],

 ['Vueltas registradas','Recorded laps'],['Vueltas registradas en esta ventana','Recorded laps in this window'],
 ['Historial del espectro','Waterfall'],
 ['Panorama de banda','Band panorama'],['Máximo retenido','Max hold'],['Promedio','Average'],['Autoescala','Auto scale'],['Reiniciar retenciones','Reset holds'],
 ['Actual (máximo por punto)','Live (max of each display bin)'],['Ruido por punto del espectro','Noise floor per spectrum bin'],['Ventana RSSI','RSSI window'],
 ['Más reciente arriba · una fila por barrido','Newest at top · one row per sweep'],['Inicia el barrido para ver el espectro…','Start scanning to view the spectrum…'],
 ['Canal seleccionado','Selected channel'],['Gráfica original de widscan58','Original widscan58 chart'],['Licencia y código fuente','License and source code'],
 ['actual','live'],['máximo retenido','max hold'],['promedio','average'],['ruido / punto','floor / bin'],['Panorama de banda simulado','Simulated band panorama'],

 ['Ajuste para próximas mangas','Settings for future heats'],
 ['Ajusta los umbrales y guarda el perfil para próximas mangas. Los tiempos guardados se conservan.','Adjust the thresholds and save the profile for future heats. Saved times are retained.'],
 ['SEÑAL Y UMBRALES','SIGNAL AND THRESHOLDS'],['Señal y umbrales','Signal and thresholds'],
 ['Los cambios se aplican a la próxima salida. Guarda el perfil para usarlo también en otras mangas.','Changes apply to the next start. Save the profile to use it in other heats too.'],
 ['Los resultados guardados se conservan. Revisa la manga para corregir sus vueltas.','Saved results are retained. Review the heat to correct its laps.'],
 ['Pasar a Final','Go to final'],['Pasar a Semifinales','Go to semifinals'],['Pasar a Cuartos de final','Go to quarter-finals'],
 ['Umbrales en directo','Live thresholds'],['UMBRALES EN DIRECTO','LIVE THRESHOLDS'],
 ['Ampliar señal y editar umbrales','Enlarge signal and edit thresholds'],
 ['Los cambios se aplican desde ahora. Las vueltas anteriores se conservan.','Changes apply from now on. Earlier laps are retained.'],
 ['Guardar para próximas mangas','Save for future heats'],['Aplicando en directo','Applying live'],['Manga finalizada','Heat finished'],
 ['Últimos 20 segundos','Last 20 seconds'],['Tiempo de sesión','Session time'],
 ['La manga ha terminado. Los umbrales en directo están bloqueados.','The heat has ended. Live thresholds are locked.'],
 ['Configuración del evento','Event settings'],['Guardar configuración','Save settings'],['Configuración del evento guardada.','Event settings saved.'],
 ['Los cambios se guardan en el evento seleccionado.','Changes are saved to the selected event.'],
 ['Pilotos que pasan a finales','Pilots advancing from qualifying'],['Todos los pilotos con tiempo válido','All pilots with a valid time'],
 ['Pasan los primeros de la clasificación hasta el máximo indicado. Un empate en el corte se resuelve en Clasificación antes de crear las finales.','The top-ranked pilots advance up to the specified limit. A tie at the cutoff must be resolved in Qualifying before creating the finals.'],
 ['Hay empate en el corte de acceso a finales. Ordena ese empate en Clasificación.','There is a tie at the finals cutoff. Resolve that tie in Qualifying.'],
 ['La puntuación y el acceso a finales quedan fijos al crear las finales.','Scoring and the finals cutoff are locked once the finals are created.'],
 ['El reparto y el número de mangas quedan fijos después de la primera salida.','Heat sizes and counts are locked after the first start.'],
 ['Cambiar pilotos por manga reorganiza el programa pendiente y conserva las parrillas anteriores en la papelera.','Changing heat size reorganizes the pending schedule and keeps the previous grids in the trash.'],
 ['Termina la manga antes de editar la configuración del evento.','End the heat before editing event settings.'],
 ['Los entrenamientos no puntúan. Los canales por puesto se toman de Pilotos al crear el programa.','Practice does not count towards qualifying. Seat channels are taken from Pilots when creating the schedule.'],
 ['La manga archivada supera los pilotos por manga actuales.','The archived heat exceeds the current heat size.'],
 ['Esta manga todavía no tiene todos sus pilotos.','This heat does not have all its pilots yet.'],
 ['Solo se pueden intercambiar pilotos con otras mangas completas de esta ronda.','Pilots can only be swapped with other fully populated heats in this round.'],
 ['FINALES','FINALS'],['Dentro','In'],['Fuera','Out'],['Sin tiempo','No time'],['En empate','Tied'],
 ['Señal y vueltas','Signal & laps'],['Tiempos','Times'],['Repetir','Repeat'],
 ['Preparada','Ready'],
 ['Solo se modifican mangas pendientes.','Only pending heats are changed.'],
 ['Cambiar pilotos y repetir manga','Change pilots and repeat heat'],
 ['Para cambiar pilotos se conserva el intento anterior y se repite la manga.','To change pilots, the previous attempt is retained and the heat is repeated.'],
 ['Puedes elegir cualquier inscrito del evento para corregir la parrilla. Si está en otra manga pendiente, se intercambian los pilotos. Los resultados disputados se conservan. El orden asigna los canales.','Choose any event entrant to correct the grid. If they are in another pending heat, the pilots swap places. Completed results are retained. Seat order assigns channels.'],
 ['Solo se pueden editar mangas pendientes. Repite la manga para conservar sus tiempos y cambiar los pilotos.','Only pending heats can be edited. Repeat the heat to retain its times and change pilots.'],
 ['Conserva el número de pilotos de esta manga de finales.','Keep the number of pilots in this finals heat.'],
 ['Solo se pueden intercambiar pilotos con otras mangas pendientes de esta fase.','Pilots can only be swapped with other pending heats in this round.'],
 ['Configuración de finales','Finals settings'],
 ['Vueltas por manga de finales','Laps per finals heat'],
 ['Guardar configuración de finales','Save finals settings'],
 ['Configuración de finales guardada.','Finals settings saved.'],
 ['Crear otro evento','Create another event'],
 ['Salida conjunta. Cada piloto termina al completar las vueltas y queda ordenado por su llegada. La manga se cierra cuando todos terminan; puedes terminarla antes si hay abandonos.','Mass start. Each pilot finishes on completing the lap target and is ranked by finish order. The heat closes when everyone finishes; you can end it earlier for retirements.'],
 ['Las vueltas solo se pueden cambiar antes de iniciar la fase de finales.','The lap target can only be changed before the finals round starts.'],
 ['Configura entre 1 y 100 vueltas para las finales.','Set between 1 and 100 laps for the finals.'],
 ['Clasificados automáticamente','Automatically qualified'],
 ['Selección manual guardada','Manual selection saved'],
 ['Empate en el corte: elige quién avanza.','Tie at the cutoff: choose who advances.'],
 ['No hay suficientes pilotos con las vueltas necesarias. Revisa los clasificados.','Not enough pilots have completed the required laps. Review the advancers.'],
 ['Cambiar clasificados','Change advancers'],
 ['Usar resultado automático','Use automatic result'],
 ['Revisa las mangas con empate o sin tiempos suficientes para avanzar.','Review heats with tied or insufficient results before advancing.'],
 ['Los primeros avanzan automáticamente al terminar la manga. Solo necesitas intervenir ante empates, tiempos insuficientes o incidencias. En la última final gana el primero en completar las vueltas.','The top finishers advance automatically when the heat ends. You only need to intervene for ties, insufficient results or incidents. The first pilot to complete the lap target wins the last final.'],
 ['Completa las vueltas para cruzar la meta.','Complete the laps to reach the finish.'],
 ['Meta','Finish'],['Finalizado','Finished'],['Final por vueltas','Lap-count final'],
 ["Correcciones de piloto", "Pilot corrections"],
 ["Descartar", "Discard"],
 ["Restaurar original", "Restore original"],
 ["Aplicar", "Apply"],
 ["Usar en próximas mangas", "Use in future heats"],
 ["Corrección del piloto guardada.", "Pilot correction saved."],
 ["Resultado original del piloto restaurado.", "Pilot’s original result restored."],
 ["El paso se fecha en el máximo de cada cruce. Entrada abre la detección y salida confirma el pico.", "The pass is timed at each crossing’s maximum. Entry opens detection and exit confirms the peak."],
 ["Vueltas", "Laps"],
 ["Guardadas", "Saved"],
 ["Arrastra las líneas de entrada y salida para ajustar los umbrales.", "Drag the entry and exit lines to adjust thresholds."],
 ["Umbrales automáticos", "Automatic thresholds"],
 ["No se detectan picos claros. Ajusta los umbrales manualmente.", "No clear peaks detected. Adjust thresholds manually."],
 ["Propuesta automática · revisa las vueltas antes de aplicar.", "Automatic suggestion · review the laps before applying."],
 ["Revisión de señal y vueltas", "Signal and lap review"],
 ["Revisar señal y vueltas", "Review signal and laps"],
 ["Abre una manga disputada desde Carrera o Mangas.", "Open a completed heat from Race or Heats."],
 ["REVISIÓN DE MANGA", "HEAT REVIEW"],
 ["Señal completa desde la salida hasta el final de la manga.", "Full signal from the start to the end of the heat."],
 ["Volver", "Back"],
 ["Ajusta los umbrales para recalcular las vueltas de esta manga. Los pasos manuales se mantienen. El resultado cambia solo al aplicar la corrección.", "Adjust thresholds to recalculate this heat’s laps. Manual passes are retained. The result changes only when you apply the correction."],
 ["Esta manga no tiene un histórico completo de señal. Se registra en las nuevas mangas a partir de esta versión.", "This heat has no complete signal history. New heats record it from this version onwards."],
 ["Esta manga no tiene un histórico completo de señal.", "This heat has no complete signal history."],
 ["Esta fase está cerrada. La revisión es de solo lectura.", "This round is closed. Review is read-only."],
 ["Vueltas guardadas", "Saved laps"],
 ["Vista previa", "Preview"],
 ["Señal", "Signal"],
 ["Marcas verticales: pasos detectados", "Vertical markers: detected passes"],
 ["Umbrales guardados", "Saved thresholds"],
 ["Vista previa · sin aplicar", "Preview · not applied"],
 ["Usar también estos umbrales en próximas mangas", "Also use these thresholds in future heats"],
 ["Restaurar resultado original", "Restore original result"],
 ["Aplicar corrección a esta manga", "Apply correction to this heat"],
 ["Corrección guardada. El resultado original se conserva.", "Correction saved. The original result is retained."],
 ["Resultado original restaurado.", "Original result restored."],
 ["El resultado ha cambiado. Abre de nuevo la revisión.", "The result has changed. Reopen the review."],
 ["No hay una corrección anterior.", "There is no earlier correction."],
 ["Termina la manga en pista antes de aplicar correcciones.", "End the current heat before applying corrections."],
 ["Sin histórico de señal", "No signal history"],
 ["Ver mangas", "View heats"],
 ["Repetir sesión", "Repeat session"],
 ["Seleccionar umbrales", "Set signal thresholds"],
 ["Una gráfica por participante de la manga actual.", "One chart for each participant in the current heat."],
 ["Volver a Carrera", "Back to Race"],
 ["Calibración por piloto y frecuencia", "Calibration by pilot and frequency"],
 ["Entrada detecta el paso; salida rearma la detección. Se guardan los ajustes de este piloto en este canal. Revisa la calibración si cambia el dron o su potencia.", "Enter detects a pass; exit rearms detection. Settings are saved for this pilot on this channel. Review calibration if the drone or its power changes."],
 ["Demostración con distinta intensidad por piloto. No mide la señal real del C5.", "Demo with different strengths per pilot. This does not measure real C5 signal."],
 ["Reanudar gráficas", "Resume charts"],
 ["Pausar gráficas", "Pause charts"],
 ["Nivel actual", "Current level"],
 ["Mínimo", "Minimum"],
 ["Pico", "Peak"],
 ["Cruces de prueba", "Test crossings"],
 ["Últimos 20 segundos · no suma vueltas", "Last 20 seconds · does not add laps"],
 ["Sin cambios pendientes", "No pending changes"],
 ["Cambios sin guardar", "Unsaved changes"],
 ["Termina la manga antes de guardar umbrales.", "End the heat before saving thresholds."],
 ["Descartar cambios", "Discard changes"],
 ["Guardar umbrales", "Save thresholds"],
 ["Revisa los umbrales: entrada debe superar salida, entre 0 y 100.", "Check thresholds: enter must exceed exit, between 0 and 100."],
 ["Umbrales guardados para cada piloto y frecuencia.", "Thresholds saved for each pilot and frequency."],
 ["Sin guardar", "Unsaved"],
 ["Calibrado y guardado", "Calibrated and saved"],
 ["Umbrales iniciales", "Initial thresholds"],
 ["Ahora", "Now"],
 ["Esperando señal", "Waiting for signal"],
 ["Sobre entrada", "Above enter"],
 ["Por debajo de salida", "Below exit"],
 ["Entre umbrales", "Between thresholds"],
 ['Termina la manga antes de repetirla.','Finish the heat before repeating it.'],['Intento anterior archivado. La misma manga está preparada para repetir.','Previous attempt archived. The same heat is ready to repeat.'],
 ["Modo de carrera", "Race mode"],
 ["Sesión libre", "Standalone session"],
 ["Evento en curso", "Current event"],
 ["Organizar evento", "Organize event"],
 ["Ver programa", "View schedule"],
 ["Programa del evento", "Event schedule"],
 ["Entrenamiento", "Practice"],
 ["Evento · Entrenamiento", "Event · Practice"],
 ["Evento · Clasificación", "Event · Qualifying"],
 ["Evento · Finales", "Event · Finals"],
 ["Manga completada", "Heat completed"],
 ["Programa completado", "Schedule completed"],
 ["Pasar a clasificación", "Go to qualifying"],
 ["Pasar a finales", "Go to finals"],
 ["Ver resultado final", "View final result"],
 ["Preparar finales", "Manage finals"],
 ["Termina la manga antes de eliminarla.", "Finish the heat before deleting it."],
 ["Debe quedar al menos una manga en esta fase.", "At least one heat must remain in this phase."],
 ["Manga enviada a la papelera. Puedes restaurarla.", "Heat moved to trash. You can restore it."],
 ["Manga restaurada.", "Heat restored."],
 ["Restaurar manga", "Restore heat"],
 ["Se conservan los pilotos, vueltas e intentos. Restaurar devuelve la manga al programa. En finales solo se puede modificar la fase actual antes de su primera salida.", "Pilots, laps and attempts are retained. Restore returns the heat to the schedule. In finals, only the current round can be changed before its first start."],
 ["Editar mangas y orden", "Edit heats and order"],
 ["Cancelar", "Cancel"],
 ["Guardar programa", "Save schedule"],
 ["Mover antes", "Move earlier"],
 ["Mover después", "Move later"],
 ["Sin piloto", "No pilot"],
 ["Disponible antes de la primera salida de esta fase.", "Available before the first start of this phase."],
 ["Elige los pilotos de cada manga. El orden de los puestos asigna los canales; las mangas se vuelan de arriba abajo. Los puestos vacíos se eliminan al guardar, permitiendo grupos incompletos.", "Choose the pilots for each heat. Seat order assigns channels; heats run from top to bottom. Empty seats are removed on save, allowing incomplete groups."],
 ["Termina la sesión antes de editar el programa.", "End the session before editing the schedule."],
 ["Solo se puede editar el programa antes de la primera salida de esa fase.", "The schedule can only be edited before the first start of that phase."],
 ["Conserva todas las mangas del programa.", "Keep all heats in the schedule."],
 ["Cada manga necesita pilotos inscritos distintos y al menos un puesto ocupado.", "Each heat needs distinct registered pilots and at least one occupied seat."],
 ["Conserva todos los clasificados una sola vez en esta fase, con al menos dos por manga.", "Keep every qualified pilot exactly once in this round, with at least two per heat."],
 ["Programa guardado. Los puestos determinan el canal de cada piloto.", "Schedule saved. Seats determine each pilot’s channel."],
 ["Prueba una carrera completa", "Try a complete event"],
 ["Añade 20 pilotos ficticios y crea un evento solo con ellos. Tus pilotos y eventos anteriores se conservan.", "Add 20 fictional pilots and create an event just for them. Your existing pilots and events are retained."],
 ["Crear carrera demo · 20 pilotos", "Create demo event · 20 pilots"],
 ["Termina la sesión antes de crear la carrera de demostración.", "End the session before creating the demo event."],
 ["Carrera demo creada con 20 pilotos. Puedes editar sus mangas antes de empezar.", "Demo event created with 20 pilots. You can edit its heats before starting."],
 ['Evento','Event'],['Toda la carrera, de un vistazo.','The whole event at a glance.'],['Entrenamientos, clasificación y eliminatorias hasta la final.','Practice, qualifying and knockout rounds through to the final.'],['Ver evento','View event'],
 ['Todos los inscritos del evento. Activo indica quién está ahora en el cronómetro.','All event entrants. Active indicates who is currently in the timer.'],['Añadir varios pilotos','Add multiple pilots'],['Un nombre por línea','One name per line'],['Añadir inscritos','Add entrants'],['Inscritos añadidos. Las mangas seleccionan quién vuela.','Entrants added. Heats select who flies.'],['Configura entre 1 y 128 pilotos inscritos.','Configure between 1 and 128 entrants.'],['Solo pueden estar activos hasta 8 puestos del cronómetro.','Only up to 8 timer seats can be active.'],
 ['ORGANIZACIÓN DE CARRERA','RACE ORGANIZATION'],['Evento guardado','Saved event'],['Sin eventos','No events'],['Guardado automático por paso','Automatic save after every pass'],['Guardando…','Saving…'],['Guardado en navegador','Saved in browser'],['Guardado local de respaldo','Local backup saved'],['Error al guardar · exporta el evento','Save error · export the event'],['Exportar evento JSON','Export event JSON'],['Configuración','Setup'],['Entrenamientos','Practice'],['Clasificación','Qualifying'],['Finales','Finals'],
 ['Organizar un evento','Organize an event'],['Se incluyen todos los pilotos de la sección Pilotos, estén activos o no.','Includes all pilots from the Pilots section, active or inactive.'],['Gestionar inscritos','Manage entrants'],['Nombre del evento','Event name'],['Pilotos por manga','Pilots per heat'],['Avanzan por eliminatoria','Advance from each knockout heat'],['Mangas de entrenamiento','Practice heats'],['Mangas de clasificación','Qualifying heats'],['Vueltas para clasificar','Laps for qualifying'],['Orden de las primeras eliminatorias','First knockout round seeding'],['Por columnas · 1, 5, 9, 13','By columns · 1, 5, 9, 13'],['Equilibrado · 1, 8, 9, 16','Balanced · 1, 8, 9, 16'],['Exigir vueltas consecutivas','Require consecutive laps'],
 ['Se toma el mejor resultado de una manga: suma de las mejores N vueltas, consecutivas si se exige. Los entrenamientos no puntúan. Las mangas se reparten por el orden de inscripción, equilibrando los grupos.','The best heat result counts: the sum of the best N laps, consecutive if required. Practice does not count. Heats follow registration order with balanced groups.'],['Los canales por puesto se toman de Pilotos al crear el programa. Una manga puede tener menos pilotos. Los eventos anteriores se conservan.','Seat channels come from Pilots when creating the schedule. A heat may have fewer pilots. Previous events are retained.'],['Crear programa con los inscritos','Create schedule with entrants'],
 ['Completada','Completed'],['Interrumpida','Interrupted'],['Por determinar','To be determined'],['Cargar en cronómetro','Load into timer'],['Ver tiempos','View times'],['Repetir manga','Repeat heat'],['Validar resultado guardado','Validate saved result'],['Confirmar avance','Confirm advancement'],['Anterior','Previous'],['Siguiente','Next'],['No hay mangas de entrenamiento programadas.','No practice heats scheduled.'],['Clasificación general','Overall qualifying'],['Exportar tiempos CSV','Export times CSV'],['TIEMPO','TIME'],['MEJOR VUELTA','BEST LAP'],['MANGAS','HEATS'],['DESEMPATE','TIEBREAK'],['Empate','Tie'],['Subir en el empate','Move up in tie'],['Bajar en el empate','Move down in tie'],
 ['Desempate por siguientes mejores mangas. Un empate exacto permite ordenar la parrilla manualmente antes de crear las finales.','Ties use the next-best heat results. Exact ties can be ordered manually before creating the finals.'],['Cuadro de eliminatorias','Knockout bracket'],['Los entrenamientos no afectan a este cuadro.','Practice does not affect this bracket.'],['Crear cruces desde clasificación','Seed bracket from qualifying'],['Crear siguiente fase','Create next round'],['GANADOR DEL EVENTO','EVENT WINNER'],['Vista previa hasta cerrar la clasificación. Confirma los pilotos que avanzan en cada manga. En la final se elige un ganador.','Preview until qualifying closes. Confirm who advances from each heat. One winner is selected in the final.'],['Final','Final'],['Semifinales','Semi-finals'],['Cuartos de final','Quarter-finals'],
 ['Configura pilotos y grupos de 3 o 4.','Configure pilots and groups of 3 or 4.'],['Revisa el nombre y la lista de inscritos.','Check the event name and entrant list.'],['Revisa las reglas del evento.','Check the event rules.'],['Configura suficientes canales diferentes para los puestos.','Configure enough distinct seat channels.'],['Manga no encontrada.','Heat not found.'],['Esta manga ya está cerrada. Reábrela para repetirla.','This heat is closed. Reopen it to repeat it.'],['La clasificación está cerrada para las finales.','Qualifying is closed for the finals.'],['Los resultados no corresponden a esta manga.','Results do not match this heat.'],['La siguiente fase ya se ha creado.','The next round has already been created.'],['Las finales ya están creadas.','The finals have already been created.'],['Completa o valida todas las mangas de clasificación.','Complete or validate all qualifying heats.'],['Se necesitan al menos dos pilotos con tiempo válido.','At least two pilots with valid times are required.'],['Termina la manga antes de confirmar quién avanza.','Finish the heat before confirming who advances.'],['Selecciona el número de clasificados indicado.','Select the indicated number of advancing pilots.'],['No hay otra fase pendiente.','No further round is pending.'],['Confirma los clasificados de todas las mangas.','Confirm advancers from all heats.'],['Solo se puede ordenar manualmente un empate exacto.','Only exact ties can be ordered manually.'],['Termina la sesión antes de cambiar de evento.','End the session before changing events.'],['Termina la sesión antes de cargar otra manga.','End the session before loading another heat.'],['Esta manga ya tiene datos. Reábrela para repetirla.','This heat already has data. Reopen it to repeat it.'],['Sesión recuperada como interrumpida. Revisa los tiempos en Evento.','Session recovered as interrupted. Review the times in Event.'],
 ['Analizador RF','RF analyzer'],['Elige dónde volar.','Choose where to fly.'],['Explora el espectro y compara canales antes de la salida.','Explore the spectrum and compare channels before takeoff.'],
 ['Banda de análisis','Analysis band'],['Todas las bandas','All bands'],['Separación mínima (MHz)','Minimum spacing (MHz)'],['Iniciar barrido simulado','Start simulated sweep'],['Pausar barrido','Pause sweep'],['Limpiar','Clear'],['Exportar barrido','Export sweep'],
 ['Espectro de radio','Radio spectrum'],['Señal actual, máximo retenido y ruido de referencia','Current signal, peak hold and reference noise'],['SIN BARRIDO','NO SWEEP'],['BARRIDO SIMULADO ACTIVO','SIMULATED SWEEP ACTIVE'],['BARRIDO SIMULADO PAUSADO','SIMULATED SWEEP PAUSED'],['NIVEL SIMULADO · dBFS','SIMULATED LEVEL · dBFS'],
 ['Actual','Current'],['Máximo','Peak hold'],['Ruido','Noise'],['Frecuencia · MHz','Frequency · MHz'],['Barridos:','Sweeps:'],['Ruido:','Noise:'],['Historial reciente · arriba lo más nuevo','Recent history · newest at the top'],['SELECCIÓN DE CANALES','CHANNEL SELECTION'],['Más espacio para volar.','More room to fly.'],
 ['Compara la energía del canal y deja separación entre los pilotos activos.','Compare channel energy and leave spacing between active pilots.'],['Aplicar a pilotos activos','Apply to active pilots'],['Simulación: no está midiendo tu entorno. Las sugerencias comparan energía y separación; no garantizan un canal libre.','Simulation: this is not measuring your surroundings. Suggestions compare energy and spacing; they do not guarantee a clear channel.'],['Referencia: FPVDesktopWiFiReceiver','Reference: FPVDesktopWiFiReceiver'],
 ['Comparativa por canal','Channel comparison'],['Ventana de análisis: ±10 MHz','Analysis window: ±10 MHz'],['ENERGÍA SOBRE RUIDO','ENERGY ABOVE NOISE'],['PICO · dBFS','PEAK · dBFS'],['OCUPACIÓN SIMULADA','SIMULATED OCCUPANCY'],['ESTADO','STATUS'],['Baja energía','Low energy'],['Actividad moderada','Moderate activity'],['Señal elevada','Strong signal'],
 ['Inicia un barrido para comparar los canales.','Start a sweep to compare channels.'],['Se necesitan datos del barrido.','Sweep data is required.'],['Sugerencia simulada con menor energía y separación entre canales.','Simulated suggestion with lower energy and channel spacing.'],['No hay suficientes canales con baja energía para esa separación.','Not enough low-energy channels are available at that spacing.'],['Todavía no hay datos de espectro.','No spectrum data yet.'],['Detén la sesión antes de asignar canales.','End the session before assigning channels.'],['Canales sugeridos aplicados a los pilotos activos.','Suggested channels applied to active pilots.'],['Espectro de radio simulado','Simulated radio spectrum'],['Historial del espectro simulado','Simulated spectrum history'],
 ['ÚLTIMA VUELTA','LAST LAP'],['VUELTA EN CURSO','CURRENT LAP'],
 ['Banda','Band'],['Canal','Channel'],['Frecuencia (MHz)','Frequency (MHz)'],['Banda o canal no válido.','Invalid band or channel.'],
 ['Selecciona banda y canal: los MHz se actualizan automáticamente. Usa Manual para introducir otra frecuencia.','Select a band and channel: MHz update automatically. Choose Manual to enter another frequency.'],
 ['TU CIRCUITO','YOUR TRACK'],['Carrera','Race'],['Pilotos y canales','Pilots & channels'],['Calibración','Calibration'],['Historial','History'],['Ajustes','Settings'],
 ['Una puerta.','One gate.'],['Todos tus tiempos.','All your times.'],['PROTOTIPO WEB · v0.1.0','WEB PROTOTYPE · v0.1.0'],['Simulador activo','Simulator active'],['Conectar ESP32','Connect ESP32'],
 ['LISTO PARA LA SIGUIENTE VUELTA','READY FOR THE NEXT LAP'],['Tu sesión de vuelo.','Your flight session.'],['Cada paso cuenta. Cada vuelta, un poco más rápido.','Every pass counts. Every lap, a little faster.'],['ANALÓGICO','ANALOG'],
 ['Estás en modo simulador','You are in simulator mode'],['Las señales y los tiempos son ficticios. El cronometraje con el C5 llegará con el firmware.','Signals and times are simulated. C5 timing will arrive with the firmware.'],['Cómo funciona','How it works'],
 ['ENTRENAMIENTO LIBRE','FREE PRACTICE'],['CARRERA POR TIEMPO','TIMED RACE'],['Una nueva oportunidad.','A fresh opportunity.'],['Una sesión más cerca.','One session closer.'],['Tu mejor vuelta te espera.','Your best lap awaits.'],
 ['Inicio al primer paso','Start on first pass'],['Salida conjunta','Simultaneous start'],['Preparado','Ready'],['Cuenta atrás','Countdown'],['En pista','On track'],['Finalizado','Finished'],['TIEMPO DE SESIÓN','SESSION TIME'],['TIEMPO RESTANTE','TIME REMAINING'],['PREPARADOS','GET READY'],
 ['Pulsa iniciar y despega.','Press start and take off.'],['Salida en unos segundos…','Starting in a few seconds…'],['Resultados guardados en este navegador.','Results saved in this browser.'],['Tiempos de simulación · reloj del navegador','Simulated timing · browser clock'],
 ['Iniciar sesión','Start session'],['Terminar sesión','End session'],['Cancelar salida','Cancel start'],['Nueva sesión','New session'],['Exportar CSV','Export CSV'],['⇩ Exportar CSV','⇩ Export CSV'],['Configurar pilotos','Configure pilots'],
 ['ÚLTIMA VUELTA · SEGUNDOS','LAST LAP · SECONDS'],['VUELTAS','LAPS'],['MEJOR','BEST'],['PROMEDIO','AVERAGE'],['+ Simular paso manual','+ Simulate manual pass'],['Clasificación de sesión','Session leaderboard'],['Vueltas / tiempo acumulado','Laps / total lap time'],
 ['POS.','POS.'],['PILOTO','PILOT'],['ÚLTIMA','LAST'],['MEJOR 3','BEST 3'],['TOTAL','TOTAL'],['La primera pasada inicia el tiempo individual. Las vueltas cortas se muestran como descartadas.','The first pass starts individual timing. Short laps are marked as rejected.'],
 ['La señal de salida inicia el tiempo individual. Las vueltas cortas se muestran como descartadas.','The start tone starts individual timing. Short laps are marked as rejected.'],['Pasos por meta','Gate passes'],['EN DIRECTO','LIVE'],['La meta está esperando.','The gate is waiting.'],['Inicia una sesión para ver los pasos.','Start a session to see passes.'],
 ['Tu parrilla','Your starting grid'],['Un canal diferente para cada piloto. Hasta 8 puestos.','A different channel for every pilot. Up to 8 seats.'],['+ Añadir piloto','+ Add pilot'],['Los cambios se aplican a la siguiente sesión. Los nombres y canales se guardan en este navegador.','Changes apply to the next session. Names and channels are saved in this browser.'],
 ['Nombre del piloto','Pilot name'],['Canal / MHz','Channel / MHz'],['Activo','Active'],['Eliminar','Remove'],['SEÑAL SIMULADA · 0–100','SIMULATED SIGNAL · 0–100'],['Encuentra el punto de paso.','Find the crossing point.'],
 ['El umbral de entrada abre la detección; el de salida la cierra. Estos valores sirven para explorar la interfaz y todavía no son medidas RSSI del C5.','The enter threshold opens detection; the exit threshold closes it. These values let you explore the interface and are not C5 RSSI measurements.'],
 ['Entrada','Enter'],['Salida','Exit'],['Umbrales de demostración. La detección automática del simulador usa estos valores en la siguiente sesión.','Demo thresholds. Automatic simulated detection uses these values in the next session.'],
 ['Sesiones guardadas','Saved sessions'],['Últimas 30 sesiones de simulación, guardadas en este navegador.','Last 30 simulated sessions, saved in this browser.'],['Exportar JSON','Export JSON'],['Tu historial empieza en la próxima salida.','Your history starts at the next takeoff.'],['Las sesiones aparecerán aquí cuando las termines.','Sessions appear here when you finish them.'],
 ['SIMULACIÓN','SIMULATION'],['Entrenamiento libre','Free practice'],['Carrera por tiempo','Timed race'],['Ver vueltas','View laps'],['Ocultar vueltas','Hide laps'],['CANAL','CHANNEL'],['VUELTAS · SEGUNDOS','LAPS · SECONDS'],['Sin vueltas completas','No completed laps'],
 ['Reglas de sesión','Session rules'],['Modalidad','Mode'],['Duración de carrera (segundos)','Race duration (seconds)'],['Vuelta mínima (segundos)','Minimum lap (seconds)'],['Inicio del cronometraje individual','Individual timing starts'],['Al primer paso por meta','On the first gate pass'],['Con la señal de salida','On the start tone'],['Anunciar las vueltas por voz','Announce laps by voice'],
 ['La carrera termina al agotarse el tiempo. Los cambios se aplican al iniciar una nueva sesión.','The race ends when time runs out. Changes apply when starting a new session.'],['Guardar ajustes','Save settings'],['PRÓXIMA ETAPA','NEXT STEP'],['Del simulador','From the simulator'],['a tu ESP32-C5.','to your ESP32-C5.'],
 ['Esta primera versión valida el uso de la web. El siguiente paso es conectar el firmware y hacer que la placa gestione los tiempos.','This first version validates the web experience. Next comes connecting the firmware and moving timing to the board.'],['Transporte previsto','Planned transport'],['Vídeo','Video'],['Analógico · 5,8 GHz','Analog · 5.8 GHz'],['Canales previstos','Planned channels'],['Hasta 8','Up to 8'],['Estado del firmware','Firmware status'],['Pendiente','Pending'],['Ver estado de conexión','View connection status'],
 ['HECHO PARA VOLAR.','BUILT TO FLY.'],['v0.1.0 · Simulación local','v0.1.0 · Local simulation'],['Primero la web.','The web comes first.'],['Después, la pista.','The track comes next.'],['Ya puedes probar pilotos, carreras y resultados con señales simuladas.','You can already try pilots, races and results with simulated signals.'],
 ['La conexión USB y la instalación del firmware aún no están implementadas. Esta web no se comunica todavía con widscan58 ni con una placa física.','USB connectivity and firmware installation are not implemented yet. This web app does not communicate with widscan58 or a physical board yet.'],['El objetivo es que el ESP32-C5 detecte y cronometre los pasos; la web configurará la carrera y mostrará sus resultados.','The goal is for the ESP32-C5 to detect and time passes; the web app will configure the race and display results.'],['Seguir probando','Keep exploring'],
 ['Tu equipo, en frecuencia.','Your team, on frequency.'],['Prepara la parrilla antes de la siguiente salida.','Set up your grid before the next takeoff.'],['El momento exacto.','The exact moment.'],['Explora cómo cambia la detección con la señal.','Explore how the signal changes detection.'],['Cada sesión deja huella.','Every session leaves a mark.'],['Vuelve a tus tiempos. Encuentra dónde has mejorado.','Revisit your times. See where you improved.'],['A tu manera de volar.','Your way to fly.'],['Define las reglas y prepara tu siguiente sesión.','Set the rules and prepare your next session.'],
 ['El navegador no ha podido guardar los datos. Exporta tus resultados.','The browser could not save your data. Export your results.'],['Salida cancelada.','Start cancelled.'],['Detén o cancela la sesión antes de crear otra.','End or cancel the session before creating another.'],['Nueva sesión preparada.','New session ready.'],['Tiempo agotado. Sesión guardada.','Time is up. Session saved.'],['Sesión finalizada y guardada.','Session finished and saved.'],['Paso descartado: inferior al tiempo mínimo de vuelta.','Pass rejected: below the minimum lap time.'],['Ajustes guardados para la siguiente sesión.','Settings saved for the next session.'],['Ajustes guardados.','Settings saved.'],
 ['Configura entre 1 y 8 pilotos.','Configure between 1 and 8 pilots.'],['Activa al menos un piloto.','Enable at least one pilot.'],['Los identificadores de piloto deben ser únicos.','Pilot IDs must be unique.'],['Cada piloto activo necesita una frecuencia diferente.','Each active pilot needs a different frequency.'],['El nombre debe tener entre 1 y 32 caracteres.','Names must have between 1 and 32 characters.'],['Frecuencia fuera de rango (5300–6000 MHz).','Frequency out of range (5300–6000 MHz).'],['Entrada debe ser mayor que salida, entre 0 y 100.','Enter must be greater than exit, between 0 and 100.'],['Reglas de carrera no válidas.','Invalid race rules.'],['Cerrar','Close'],['Tiempo de sesión','Session time'],['Laptimer ESP32, carrera','Laptimer ESP32, race'],
];
const dictionary = new Map(pairs);
export function translate(text, language) {
  if(language!=='en') return text;
  if(dictionary.has(text)) return dictionary.get(text);
  return text.replace(/^(\d+) pilotos activos$/, '$1 active pilots')
    .replace(/^(\d+) pilotos$/, '$1 pilots')
    .replace(/^(\d+) pilotos · (\d+) vueltas$/, '$1 pilots · $2 laps')
    .replace(/^(.*) s de sesión$/, '$1 s session time')
    .replace(/^Histórico completo de señal de (.*)$/, 'Complete signal history for $1')
    .replace(/^Señal y umbrales simulados de (.*)$/, 'Simulated signal and thresholds for $1')
    .replace(/^Señal simulada de (.*)$/, 'Simulated signal for $1')
    .replace(/^Cambiar piloto: (.+)$/, 'Change pilot: $1')
    .replace(/^Cambiar canal: (.+)$/, 'Change channel: $1')
    .replace(/^Winners · Ronda (\d+)$/, 'Winners · Round $1')
    .replace(/^Repesca · Ronda (\d+)$/, 'Repechage · Round $1')
    .replace(/^Evento · (.+)$/,(_,phase)=>`Event · ${translate(phase,language)}`)
    .replace(/^Mangas en la papelera · (\d+)$/, 'Heats in trash · $1')
    .replace(/^Editar manga ([A-D]|[WLF]\d+|\d+)$/, 'Edit heat $1')
    .replace(/^Eliminar manga ([A-D]|[WLF]\d+|\d+)$/, 'Delete heat $1')
    .replace(/^Eliminar (.+)$/, 'Remove $1')
    .replace(/^Inicio individual(.*)$/, 'Individual start$1')
    .replace(/^Descartada · vuelta corta(.*)$/, 'Rejected · short lap$1')
    .replace(/^Vuelta (\d+)(.*)$/, 'Lap $1$2')
    .replace(/^Puesto (\d+)$/, 'Seat $1')
    .replace(/^Repetir manga ([A-D]|[WLF]\d+|\d+)$/, 'Repeat heat $1')
    .replace(/^Iniciar manga ([A-D]|[WLF]\d+|\d+)$/, 'Start heat $1')
    .replace(/^Terminar manga ([A-D]|[WLF]\d+|\d+)$/, 'End heat $1')
    .replace(/^Revisar manga ([A-D]|[WLF]\d+|\d+)$/, 'Review heat $1')
    .replace(/^Siguiente manga · ([A-D]|[WLF]\d+|\d+)$/, 'Next heat · $1')
    .replace(/^Manga ([A-D]|[WLF]\d+|\d+)$/, 'Heat $1')
    .replace(/^(\d+)\.º ([A-D]|[WL]\d+)$/, '$1 · $2')
    .replace(/^Clasificado (\d+)$/, 'Qualifier $1')
    .replace(/^Eliminatoria (\d+)$/, 'Knockout round $1')
    .replace(/^Pasar a (.+)$/,(_,name)=>`Go to ${translate(name,language)}`)
    .replace(/^Pasar a Eliminatoria (\d+)$/, 'Go to knockout round $1')
    .replace(/^(\d+) inscritos$/, '$1 entrants')
    .replace(/^(\d+) \/ (\d+) completadas$/, '$1 / $2 completed')
    .replace(/^FINAL · (\d+) VUELTAS$/, 'FINAL · $1 LAPS')
    .replace(/^Confirmar clasificados · (\d+)$/, 'Confirm advancers · $1')
    .replace(/^Mejor suma por manga · (\d+) vueltas( consecutivas)?$/, (_,n,c)=>`Best heat sum · ${n} ${c?'consecutive ':''}laps`)
    .replace(/^Pasos registrados: (\d+) · Intentos anteriores: (\d+)$/, 'Recorded passes: $1 · Previous attempts: $2');
}
const textSources = new WeakMap();
const attrSources = new WeakMap();
export function localize(root, language) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while(walker.nextNode()) {
    const node=walker.currentNode;
    if(['SCRIPT','STYLE','INPUT','TEXTAREA'].includes(node.parentElement?.tagName)||node.parentElement?.closest('[data-user-text]'))continue;
    const prior=textSources.get(node);
    const source=prior && prior.last===node.data ? prior.source : node.data;
    const trimmed=source.trim();
    const output=trimmed?source.replace(trimmed,translate(trimmed,language)):source;
    if(output!==node.data)node.data=output;
    textSources.set(node,{source,last:output});
  }
  root.querySelectorAll('[aria-label]').forEach(element=>{
    if(element.id==='language-toggle'||element.id==='theme-toggle')return;
    const current=element.getAttribute('aria-label'),prior=attrSources.get(element);
    const source=prior&&prior.last===current?prior.source:current;
    const output=translate(source,language);element.setAttribute('aria-label',output);attrSources.set(element,{source,last:output});
  });
}
