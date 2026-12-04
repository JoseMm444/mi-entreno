// Rutinas de Jose (leídas de sus capturas/vídeos de Hevy).
// m: 'pair' = dos mancuernas iguales · 'single' = una mancuerna con todos los discos
//    'body' = peso corporal · 'time' = segundos · 'cardio' = minutos
// r: reps (o segundos) objetivo por serie · kg: peso inicial por mancuerna · rest: descanso en s · x: peso extra (+kg)
var EX = {
  // LUNES
  L_remo:{n:'Remo con mancuerna',m:'single',r:[12,12,12,12],kg:25,rest:90},
  L_remoInc:{n:'Remo inclinado con apoyo de pecho',m:'pair',r:[12,12,12,12],kg:15,rest:90},
  L_rdl:{n:'Peso muerto rumano',m:'pair',r:[15,15,15],kg:19,rest:90},
  L_curlPred:{n:'Curl predicador',m:'single',r:[10,8,8,8],kg:19,rest:180},
  L_curlInc:{n:'Curl de bíceps inclinado',m:'pair',r:[10,10,8,6],kg:15,rest:180},
  L_muneca:{n:'Curl de muñeca palmas arriba',m:'single',r:[15,15],kg:10,rest:90},
  L_deadbug:{n:'Dead bug',m:'body',r:[14,14,14],rest:30},
  L_abdPeso:{n:'Abdominal corto con peso',m:'single',x:1,r:[15,15,15],kg:2.5,rest:30},
  L_toque:{n:'Abdominales toque al talón',m:'body',r:[20,20,20],rest:30},
  L_elev:{n:'Elevación de piernas tumbado',m:'body',r:[10,10,10],rest:90},
  // MARTES
  M_banca:{n:'Press de banca',m:'pair',r:[12,12,12,12],kg:19,rest:90},
  M_bancaInc:{n:'Press de banca inclinado',m:'pair',r:[12,12,12],kg:19,rest:90},
  M_aperturas:{n:'Aperturas',m:'pair',r:[12,12,12],kg:15,rest:90},
  M_frances:{n:'Press francés',m:'single',r:[12,12,12,12],kg:15,rest:180},
  M_extTri:{n:'Extensión de tríceps',m:'single',r:[12,12,12,12],kg:8.5,rest:180},
  M_lateral:{n:'Elevación lateral',m:'pair',r:[12,12,12,12],kg:10,rest:120},
  M_pressH:{n:'Press de hombros',m:'pair',r:[10,10,10],kg:10,rest:90},
  // MIÉRCOLES
  W_deadbug:{n:'Dead bug',m:'body',r:[10,10,10],rest:30},
  W_plancha:{n:'Plancha',m:'time',r:[30,30,30],rest:30},
  W_abdPeso:{n:'Abdominales con peso',m:'single',x:1,r:[15,15,15],kg:2.5,rest:30},
  W_giro:{n:'Russian twist',m:'single',x:1,r:[20,20,20],kg:5,rest:30},
  W_toque:{n:'Abdominales toque al talón',m:'body',r:[20,20,20],rest:30},
  W_elev:{n:'Elevación de piernas tumbado',m:'body',r:[10,10,10],rest:30},
  W_bici:{n:'Bicicleta',m:'cardio',min:30,r:[1],rest:0},
  // JUEVES
  J_remo:{n:'Remo con mancuerna',m:'single',r:[15,15,15,15],kg:24,rest:120},
  J_pullover:{n:'Pullover',m:'single',r:[15,15,15,15],kg:12,rest:120},
  J_vuelos:{n:'Vuelos posteriores con apoyo de pecho',m:'pair',r:[15,13,12],kg:10,rest:120},
  J_martillo:{n:'Curl martillo',m:'pair',r:[12,10,9,10],kg:19,rest:180},
  J_curlPred:{n:'Curl predicador',m:'single',r:[10,10,10,8],kg:15,rest:180},
  J_extMuneca:{n:'Extensión de muñeca sentado',m:'single',r:[15,15],kg:5,rest:90},
  J_deadbug:{n:'Dead bug',m:'body',r:[14,14,14],rest:30},
  J_plancha:{n:'Plancha',m:'time',r:[30,30,30],rest:30},
  J_giro:{n:'Giro ruso con peso',m:'single',x:1,r:[20,20,20],kg:5,rest:30},
  J_elev:{n:'Elevación de piernas tumbado',m:'body',r:[10,10,10],rest:90},
  // VIERNES
  V_declive:{n:'Press de banca en declive',m:'pair',r:[14,12,12],kg:19,rest:120},
  V_banca:{n:'Press de banca',m:'pair',r:[15,15,15],kg:19,rest:120},
  V_aperInc:{n:'Aperturas inclinadas',m:'pair',r:[15,12,12],kg:15,rest:120},
  V_frances:{n:'Press francés',m:'single',r:[12,12,10,8],kg:15,rest:180},
  V_patada:{n:'Patada de tríceps',m:'single',r:[10,10,10,10],kg:19,rest:180},
  V_lateral:{n:'Elevación lateral',m:'pair',r:[15,15,14],kg:10,rest:120},
  V_pressH:{n:'Press de hombros',m:'pair',r:[10,10,10],kg:10,rest:90},
  V_encog:{n:'Encogimientos de hombros',m:'pair',r:[10,10,10],kg:10,rest:90},
  // OTROS (de tu historial de Hevy)
  X_extTri1:{n:'Extensión de tríceps a un brazo',m:'single',r:[12,12,12],kg:5,rest:90},
  X_flex:{n:'Flexiones',m:'body',r:[15,15,15],rest:60},
  X_apreton:{n:'Press de apretón con mancuernas',m:'pair',r:[12,12,12],kg:15,rest:90},
  X_elevY:{n:'Elevación en Y con soporte en el pecho',m:'pair',r:[12,12,12],kg:5,rest:60},
  X_curl:{n:'Curl de bíceps',m:'pair',r:[10,10,10],kg:19,rest:120},
  X_curlAr:{n:'Curl araña',m:'pair',r:[10,10,10],kg:10,rest:90},
  X_curlBarra:{n:'Curl de bíceps detrás de la espalda (barra)',m:'single',r:[12,12,12],kg:5,rest:90},
  X_remoMan:{n:'Remo inclinado (mancuerna)',m:'pair',r:[12,12,12],kg:15,rest:90},
  X_remoBarra:{n:'Remo inclinado (barra)',m:'single',r:[12,12,12],kg:15,rest:90}
};
var _L=['L_remo','L_remoInc','N_pullRectos','L_rdl','J_vuelos','L_curlPred','L_curlInc','L_muneca','L_deadbug','L_abdPeso','L_elev'];
var _M=['M_banca','M_bancaInc','M_aperturas','M_frances','M_extTri','M_lateral','M_pressH'];
var _W=['W_deadbug','W_plancha','W_abdPeso','W_giro','W_toque','W_elev','W_bici'];
var _J=['J_remo','N_remo2Neutro','J_pullover','J_vuelos','J_martillo','J_curlPred','J_extMuneca','J_deadbug','J_plancha','J_giro','J_elev'];
var _V=['V_declive','V_banca','V_aperInc','V_frances','V_patada','V_lateral','V_pressH','V_encog'];
var PLANS = {
  5:{label:'5 días',days:[
    {id:'5L',name:'Lunes',tag:'Tirón, brazos y core',ex:_L},
    {id:'5M',name:'Martes',tag:'Empuje',ex:_M},
    {id:'5X',name:'Miércoles',tag:'Piernas y core',ex:['N_sentadilla','L_rdl','N_dividida','N_puente','N_zancadaAtras','N_subidas','N_gemelos','W_deadbug','W_plancha','W_abdPeso','W_giro','W_toque','W_elev']},
    {id:'5J',name:'Jueves',tag:'Tirón, brazos y core',ex:_J},
    {id:'5V',name:'Viernes',tag:'Empuje y hombros',ex:_V}]},
  4:{label:'4 días',days:[
    {id:'4L',name:'Lunes',tag:'Tirón, core y piernas',ex:_L.filter(function(k){return k!=='L_muneca';}).filter(function(k){return k!=='L_elev';}).concat(['N_sentadilla','N_zancadaAtras'])},
    {id:'4M',name:'Martes',tag:'Empuje y piernas',ex:_M.concat(['N_puente','N_gemelos'])},
    {id:'4J',name:'Jueves',tag:'Tirón, brazos y core',ex:_J.filter(function(k){return k!=='J_extMuneca';})},
    {id:'4V',name:'Viernes',tag:'Empuje y hombros',ex:_V}]},
  3:{label:'3 días',days:[
    {id:'3A',name:'Día 1',tag:'Tirón y piernas',ex:['L_remo','L_remoInc','L_rdl','L_curlPred','L_curlInc','N_sentadilla','N_gemelos','L_deadbug','L_abdPeso','L_elev']},
    {id:'3B',name:'Día 2',tag:'Empuje',ex:_M.concat(['J_plancha','J_giro'])},
    {id:'3C',name:'Día 3',tag:'Mixto',ex:['J_remo','J_pullover','J_vuelos','V_declive','J_martillo','V_patada','J_deadbug','J_plancha','L_toque']}]},
  1:{label:'1 día',days:[
    {id:'1A',name:'Día único',tag:'Cuerpo completo',ex:['M_banca','L_remo','N_sentadilla','L_rdl','M_pressH','L_remoInc','M_bancaInc','J_martillo','M_frances','L_deadbug']}]},
  2:{label:'2 días',days:[
    {id:'2A',name:'Día A',tag:'Cuerpo completo',ex:['L_remo','M_banca','L_rdl','M_pressH','L_curlPred','M_frances','L_deadbug','L_abdPeso','L_elev']},
    {id:'2B',name:'Día B',tag:'Cuerpo completo',ex:['J_remo','M_bancaInc','J_pullover','M_lateral','J_martillo','V_patada','J_plancha','J_giro','L_toque']}]}
};
if (typeof module !== 'undefined') module.exports = { EX: EX, PLANS: PLANS };
// Ilustraciones (free-exercise-db, dominio público): dos posturas por ejercicio en img/<id>_0.jpg y _1.jpg
var VID = {
  L_remo:'One-Arm_Dumbbell_Row', J_remo:'One-Arm_Dumbbell_Row', L_remoInc:'Dumbbell_Incline_Row', L_rdl:'Stiff-Legged_Dumbbell_Deadlift',
  L_curlPred:'One_Arm_Dumbbell_Preacher_Curl', J_curlPred:'One_Arm_Dumbbell_Preacher_Curl', L_curlInc:'Incline_Dumbbell_Curl',
  L_muneca:'Seated_Dumbbell_Palms-Up_Wrist_Curl', J_extMuneca:'Seated_Palms-Down_Barbell_Wrist_Curl',
  L_deadbug:'Dead_Bug', W_deadbug:'Dead_Bug', J_deadbug:'Dead_Bug', L_abdPeso:'Crunches', W_abdPeso:'Crunches',
  L_toque:'Alternate_Heel_Touchers', W_toque:'Alternate_Heel_Touchers', L_elev:'Flat_Bench_Lying_Leg_Raise', W_elev:'Flat_Bench_Lying_Leg_Raise', J_elev:'Flat_Bench_Lying_Leg_Raise',
  M_banca:'Dumbbell_Bench_Press', V_banca:'Dumbbell_Bench_Press', M_bancaInc:'Incline_Dumbbell_Press', M_aperturas:'Dumbbell_Flyes', V_aperInc:'Incline_Dumbbell_Flyes',
  M_frances:'Lying_Dumbbell_Tricep_Extension', V_frances:'Lying_Dumbbell_Tricep_Extension', M_extTri:'Standing_Dumbbell_Triceps_Extension',
  M_lateral:'Side_Lateral_Raise', V_lateral:'Side_Lateral_Raise', M_pressH:'Dumbbell_Shoulder_Press', V_pressH:'Dumbbell_Shoulder_Press',
  W_plancha:'Plank', J_plancha:'Plank', W_giro:'Russian_Twist', J_giro:'Russian_Twist', W_bici:'Bicycling_Stationary',
  J_pullover:'Bent-Arm_Dumbbell_Pullover', J_vuelos:'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench', J_martillo:'Hammer_Curls',
  V_declive:'Decline_Dumbbell_Bench_Press', V_patada:'Tricep_Dumbbell_Kickback', V_encog:'Dumbbell_Shrug',
  X_remoMan:'Dumbbell_Incline_Row', X_remoBarra:'Dumbbell_Incline_Row', X_extTri1:'Standing_Dumbbell_Triceps_Extension'
};
var TIPS = {
  'One-Arm_Dumbbell_Row':'Apoya una mano y una rodilla en el banco con la espalda recta y paralela al suelo. Tira de la mancuerna hacia la cadera con el codo pegado al cuerpo y baja controlado.',
  'Dumbbell_Incline_Row':'Pecho apoyado en el banco inclinado. Tira de las dos mancuernas hacia las costillas juntando los omóplatos y baja despacio, sin balancear.',
  'Stiff-Legged_Dumbbell_Deadlift':'De pie con una mancuerna en cada mano y las rodillas casi estiradas. Lleva la cadera hacia atrás y baja las mancuernas pegadas a las piernas con la espalda recta; sube empujando la cadera.',
  'One_Arm_Dumbbell_Preacher_Curl':'Apoya todo el brazo en el banco predicador. Sube la mancuerna sin despegar el codo y baja despacio hasta casi estirar el brazo.',
  'Incline_Dumbbell_Curl':'Sentado en el banco inclinado con los brazos colgando. Sube las mancuernas sin adelantar los codos y baja del todo para estirar el bíceps.',
  'Seated_Dumbbell_Palms-Up_Wrist_Curl':'Antebrazos apoyados sobre los muslos con las palmas hacia arriba. Flexiona solo la muñeca para subir la mancuerna y baja despacio.',
  'Seated_Palms-Down_Barbell_Wrist_Curl':'Antebrazos apoyados con las palmas hacia abajo. Sube el peso moviendo solo la muñeca y baja controlado.',
  'Dead_Bug':'Tumbado boca arriba, brazos hacia el techo y rodillas a 90º. Baja a la vez un brazo y la pierna contraria sin despegar la zona lumbar del suelo, y alterna.',
  'Crunches':'Tumbado con las rodillas flexionadas. Despega solo los hombros del suelo contrayendo el abdomen, sin tirar del cuello. Sujeta el peso contra el pecho.',
  'Alternate_Heel_Touchers':'Tumbado con las rodillas flexionadas y los hombros ligeramente elevados. Inclínate hacia un lado y luego hacia el otro para tocar cada talón con la mano.',
  'Flat_Bench_Lying_Leg_Raise':'Tumbado con la espalda baja pegada al banco o al suelo. Sube las piernas casi estiradas hasta unos 90º y bájalas despacio sin apoyarlas.',
  'Dumbbell_Bench_Press':'Tumbado en el banco con las mancuernas a la altura del pecho. Empuja hacia arriba juntándolas sin que choquen y baja controlado hasta notar el estiramiento del pecho.',
  'Incline_Dumbbell_Press':'Banco inclinado unos 30-45º. Empuja las mancuernas hacia arriba y baja controlado a los lados de la parte alta del pecho.',
  'Dumbbell_Flyes':'Tumbado con los brazos casi estirados y los codos ligeramente flexionados. Abre en arco hasta sentir el estiramiento y cierra como si abrazaras un árbol.',
  'Incline_Dumbbell_Flyes':'Banco inclinado, brazos casi estirados y codos ligeramente flexionados. Abre en arco hasta notar el estiramiento del pecho y cierra juntando las mancuernas arriba.',
  'Lying_Dumbbell_Tricep_Extension':'Tumbado con los brazos extendidos hacia el techo. Baja el peso hacia la frente doblando solo los codos y vuelve a extender sin abrirlos.',
  'Standing_Dumbbell_Triceps_Extension':'De pie con una mancuerna sujeta con las dos manos sobre la cabeza. Baja detrás de la nuca doblando solo los codos y extiende hacia arriba.',
  'Side_Lateral_Raise':'De pie con las mancuernas a los lados y los codos ligeramente flexionados. Sube los brazos hasta la altura de los hombros sin balancear y baja despacio.',
  'Dumbbell_Shoulder_Press':'Sentado con la espalda apoyada. Empuja las mancuernas desde los hombros hacia arriba sin chocarlas y baja controlado hasta la altura de las orejas.',
  'Plank':'Apoya los antebrazos y las puntas de los pies. Cuerpo recto de cabeza a talones, abdomen y glúteos apretados, sin hundir la cadera.',
  'Russian_Twist':'Sentado con el tronco inclinado hacia atrás y la espalda recta. Gira el torso de un lado a otro llevando el peso junto a la cadera.',
  'Bicycling_Stationary':'Pedalea a ritmo constante y cómodo, con la espalda recta y una resistencia que te deje hablar.',
  'Bent-Arm_Dumbbell_Pullover':'Tumbado en el banco con una mancuerna sujeta con las dos manos sobre el pecho. Llévala hacia atrás por encima de la cabeza con los codos algo flexionados y vuelve.',
  'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench':'Pecho apoyado en el banco inclinado. Abre los brazos hacia los lados con los codos ligeramente flexionados hasta la altura de los hombros y baja despacio.',
  'Hammer_Curls':'De pie con las mancuernas en agarre neutro (palmas enfrentadas). Sube sin mover el codo y baja controlado.',
  'Decline_Dumbbell_Bench_Press':'Tumbado en banco declinado. Empuja las mancuernas hacia arriba y baja controlado hasta la parte baja del pecho.',
  'Tricep_Dumbbell_Kickback':'Tronco inclinado con la espalda recta y el codo pegado al costado. Extiende el brazo hacia atrás hasta estirarlo y vuelve sin mover el codo.',
  'Dumbbell_Shrug':'De pie con las mancuernas a los lados. Sube los hombros hacia las orejas, pausa un segundo y baja lento sin rotarlos.'
};
if (typeof module !== 'undefined') { module.exports.VID = VID; module.exports.TIPS = TIPS; }
