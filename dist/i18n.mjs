const pairs = [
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
 ['ÚLTIMA VUELTA · SEGUNDOS','LAST LAP · SECONDS'],['VUELTAS','LAPS'],['MEJOR','BEST'],['PROMEDIO','AVERAGE'],['+ Simular paso manual','+ Simulate manual pass'],['Clasificación','Leaderboard'],['Vueltas / tiempo acumulado','Laps / total lap time'],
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
    .replace(/^Señal y umbrales simulados de (.*)$/, 'Simulated signal and thresholds for $1')
    .replace(/^Señal simulada de (.*)$/, 'Simulated signal for $1')
    .replace(/^Eliminar (.+)$/, 'Remove $1')
    .replace(/^Inicio individual(.*)$/, 'Individual start$1')
    .replace(/^Descartada · vuelta corta(.*)$/, 'Rejected · short lap$1')
    .replace(/^Vuelta (\d+)(.*)$/, 'Lap $1$2');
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
