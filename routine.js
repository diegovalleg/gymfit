// Rutina semanal de Diego — edita aquí ejercicios, series y alternativas.
// rest: segundos de descanso entre series de ese ejercicio.
// img: foto en /img (base libre free-exercise-db). type y level: etiquetas del día.
// Índices como JS Date.getDay(): 0 = Domingo, 1 = Lunes ... 6 = Sábado.

export const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const ROUTINE = {
  1: {
    title: 'Pierna · Cuádriceps',
    type: 'Pierna', level: 'Intenso',
    cardio: 'Caminadora 20 min · inclinación 6–8 % · 5–5.5 km/h',
    exercises: [
      { id: 'prensa', img: 'Leg_Press', name: 'Prensa de piernas', sets: 4, reps: '10–12', rest: 120, tip: 'Pies al ancho de hombros, baja hasta 90° sin despegar la espalda.', alts: ['Sentadilla en Smith', 'Sentadilla hack (máquina)', 'Sentadilla goblet con mancuerna'] },
      { id: 'extension_cuad', img: 'Leg_Extensions', name: 'Extensión de cuádriceps', sets: 3, reps: '12–15', rest: 60, tip: 'Aprieta 1 segundo arriba y baja lento.', alts: ['Zancadas en Smith', 'Sentadilla búlgara asistida'] },
      { id: 'hack', img: 'Hack_Squat', name: 'Sentadilla hack (máquina)', sets: 3, reps: '10–12', rest: 90, tip: 'Rodillas en línea con los pies.', alts: ['Sentadilla en Smith', 'Prensa con pies juntos'] },
      { id: 'curl_fem_sentado', img: 'Seated_Leg_Curl', name: 'Curl femoral sentado', sets: 3, reps: '12', rest: 60, tip: 'Controla la vuelta, no sueltes el peso.', alts: ['Curl femoral acostado', 'Peso muerto rumano con mancuernas'] },
      { id: 'pantorrilla', img: 'Calf_Press', name: 'Pantorrilla en máquina', sets: 3, reps: '15–20', rest: 45, tip: 'Rango completo: estira abajo, sube en puntas.', alts: ['Pantorrilla en prensa', 'Pantorrilla en Smith'] }
    ]
  },
  2: {
    title: 'Pecho · Tríceps',
    type: 'Empuje', level: 'Medio',
    cardio: 'Caminadora 15 min · inclinación 6 % · 5 km/h',
    exercises: [
      { id: 'press_pecho_maq', img: 'Leverage_Chest_Press', name: 'Press de pecho en máquina', sets: 4, reps: '10–12', rest: 90, tip: 'Escápulas juntas y pegadas al respaldo.', alts: ['Press banca con mancuernas', 'Press de banca en Smith'] },
      { id: 'press_inclinado', img: 'Incline_Dumbbell_Press', name: 'Press inclinado con mancuernas', sets: 3, reps: '10–12', rest: 90, tip: 'Banco a 30°, baja hasta la altura del pecho.', alts: ['Press inclinado en máquina', 'Press inclinado en Smith'] },
      { id: 'pec_deck', img: 'Butterfly', name: 'Pec deck (aperturas en máquina)', sets: 3, reps: '12–15', rest: 60, tip: 'Codos ligeramente flexionados todo el recorrido.', alts: ['Cruces en polea', 'Aperturas con mancuernas'] },
      { id: 'triceps_polea', img: 'Triceps_Pushdown', name: 'Extensión de tríceps en polea', sets: 3, reps: '12–15', rest: 60, tip: 'Codos pegados al cuerpo.', alts: ['Extensión con cuerda', 'Extensión sobre la cabeza con mancuerna'] },
      { id: 'fondos_maq', img: 'Dip_Machine', name: 'Fondos en máquina', sets: 3, reps: '10–12', rest: 60, tip: 'Baja controlado, sin encoger hombros.', alts: ['Press francés con mancuernas', 'Patada de tríceps con mancuerna'] }
    ]
  },
  3: {
    title: 'Espalda · Bíceps',
    type: 'Jalón', level: 'Medio',
    cardio: 'Caminadora 15 min · inclinación 6 % · 5 km/h',
    exercises: [
      { id: 'jalon', img: 'Wide-Grip_Lat_Pulldown', name: 'Jalón al pecho', sets: 4, reps: '10–12', rest: 90, tip: 'Lleva la barra al pecho sacando el pecho, no al cuello.', alts: ['Dominadas asistidas en máquina', 'Jalón agarre cerrado'] },
      { id: 'remo_polea', img: 'Seated_Cable_Rows', name: 'Remo sentado en polea', sets: 3, reps: '10–12', rest: 90, tip: 'Espalda recta, jala con los codos.', alts: ['Remo en máquina', 'Remo con mancuerna a una mano'] },
      { id: 'pullover_polea', img: 'Straight-Arm_Pulldown', name: 'Pullover en polea', sets: 3, reps: '12', rest: 60, tip: 'Brazos casi rectos, siente el dorsal.', alts: ['Pullover con mancuerna', 'Jalón con brazos rectos'] },
      { id: 'curl_manc', img: 'Dumbbell_Bicep_Curl', name: 'Curl de bíceps con mancuernas', sets: 3, reps: '10–12', rest: 60, tip: 'Sin balancear el cuerpo.', alts: ['Curl en máquina', 'Curl en polea'] },
      { id: 'curl_martillo', img: 'Hammer_Curls', name: 'Curl martillo', sets: 3, reps: '12', rest: 60, tip: 'Palmas mirándose entre sí.', alts: ['Curl martillo en polea con cuerda'] }
    ]
  },
  4: {
    title: 'Hombro · Core',
    type: 'Hombro y abdomen', level: 'Medio',
    cardio: 'Caminadora 25 min · inclinación 8 % · 5 km/h',
    exercises: [
      { id: 'press_hombro', img: 'Leverage_Shoulder_Press', name: 'Press de hombro en máquina', sets: 4, reps: '10–12', rest: 90, tip: 'No bloquees los codos arriba.', alts: ['Press militar con mancuernas sentado', 'Press de hombro en Smith'] },
      { id: 'elev_laterales', img: 'Side_Lateral_Raise', name: 'Elevaciones laterales', sets: 3, reps: '12–15', rest: 45, tip: 'Sube hasta la altura del hombro, peso ligero.', alts: ['Laterales en polea', 'Máquina de laterales'] },
      { id: 'face_pull', img: 'Face_Pull', name: 'Face pull en polea', sets: 3, reps: '15', rest: 45, tip: 'Jala la cuerda hacia la cara abriendo codos.', alts: ['Pájaros en pec deck invertido', 'Pájaros con mancuernas'] },
      { id: 'crunch_maq', img: 'Ab_Crunch_Machine', name: 'Crunch en máquina', sets: 3, reps: '15', rest: 45, tip: 'Exhala al contraer.', alts: ['Crunch en polea', 'Crunch en colchoneta'] },
      { id: 'plancha', img: 'Plank', name: 'Plancha (segundos)', sets: 3, reps: '30–45 s', rest: 45, tip: 'Anota los segundos en "reps". Cadera alineada.', alts: ['Plancha de rodillas', 'Pallof press en polea'] }
    ]
  },
  5: {
    title: 'Full body',
    type: 'Full body', level: 'Fácil',
    cardio: 'Caminadora 40 min · inclinación 6–10 % · ritmo cómodo',
    exercises: [
      { id: 'prensa', img: 'Leg_Press', name: 'Prensa de piernas', sets: 3, reps: '12', rest: 90, tip: 'Peso moderado, hoy es día ligero.', alts: ['Sentadilla en Smith'] },
      { id: 'press_pecho_maq', img: 'Leverage_Chest_Press', name: 'Press de pecho en máquina', sets: 3, reps: '12', rest: 90, tip: 'Peso moderado.', alts: ['Press banca con mancuernas'] },
      { id: 'jalon', img: 'Wide-Grip_Lat_Pulldown', name: 'Jalón al pecho', sets: 3, reps: '12', rest: 90, tip: 'Peso moderado.', alts: ['Dominadas asistidas en máquina'] },
      { id: 'remo_polea', img: 'Seated_Cable_Rows', name: 'Remo sentado en polea', sets: 3, reps: '12', rest: 90, tip: 'Peso moderado.', alts: ['Remo en máquina'] },
      { id: 'crunch_maq', img: 'Ab_Crunch_Machine', name: 'Crunch en máquina', sets: 2, reps: '15', rest: 45, tip: 'Suave, exhala al contraer.', alts: ['Crunch en polea', 'Crunch en colchoneta'] }
    ]
  },
  6: {
    title: 'Pierna · Glúteo y femoral',
    type: 'Pierna', level: 'Medio',
    cardio: 'Caminadora 20 min · inclinación 6–8 % · 5–5.5 km/h',
    exercises: [
      { id: 'hip_thrust', img: 'Barbell_Hip_Thrust', name: 'Hip thrust en máquina', sets: 4, reps: '10–12', rest: 90, tip: 'Pausa 1 s arriba apretando glúteo.', alts: ['Hip thrust en Smith', 'Puente de glúteo con mancuerna'] },
      { id: 'curl_fem_acostado', img: 'Lying_Leg_Curls', name: 'Curl femoral acostado', sets: 3, reps: '12', rest: 60, tip: 'Cadera pegada al banco.', alts: ['Curl femoral sentado'] },
      { id: 'rdl_manc', img: 'Stiff-Legged_Dumbbell_Deadlift', name: 'Peso muerto rumano con mancuernas', sets: 3, reps: '10', rest: 90, tip: 'Cadera atrás, espalda recta, rodillas suaves.', alts: ['Peso muerto rumano en Smith', 'Hiperextensiones'] },
      { id: 'abductores', img: 'Thigh_Abductor', name: 'Abductores en máquina', sets: 3, reps: '15', rest: 45, tip: 'Controla la vuelta.', alts: ['Patada de glúteo en polea'] },
      { id: 'prensa_alta', img: 'Leg_Press', name: 'Prensa con pies altos', sets: 3, reps: '12', rest: 90, tip: 'Pies arriba en la plataforma = más glúteo.', alts: ['Prensa de piernas'] }
    ]
  },
  0: {
    title: 'Descanso activo',
    type: 'Caminata', level: 'Muy fácil',
    rest: true,
    cardio: 'Caminata suave 30–45 min al aire libre',
    exercises: []
  }
};

// Foto de cada máquina alternativa (para cuando usas "Cambiar máquina").
export const ALT_IMG = {
  'Aperturas con mancuernas': 'Dumbbell_Flyes',
  'Cruces en polea': 'Cable_Crossover',
  'Crunch en colchoneta': 'Crunches',
  'Crunch en polea': 'Cable_Crunch',
  'Curl en máquina': 'Machine_Bicep_Curl',
  'Curl en polea': 'Standing_Biceps_Cable_Curl',
  'Curl femoral acostado': 'Lying_Leg_Curls',
  'Curl femoral sentado': 'Seated_Leg_Curl',
  'Curl martillo en polea con cuerda': 'Cable_Hammer_Curls_-_Rope_Attachment',
  'Dominadas asistidas en máquina': 'Band_Assisted_Pull-Up',
  'Extensión con cuerda': 'Triceps_Pushdown_-_Rope_Attachment',
  'Extensión sobre la cabeza con mancuerna': 'Dumbbell_One-Arm_Triceps_Extension',
  'Hip thrust en Smith': 'Smith_Machine_Hip_Raise',
  'Hiperextensiones': 'Hyperextensions_Back_Extensions',
  'Jalón agarre cerrado': 'Close-Grip_Front_Lat_Pulldown',
  'Jalón con brazos rectos': 'Straight-Arm_Pulldown',
  'Laterales en polea': 'Cable_Seated_Lateral_Raise',
  'Máquina de laterales': 'Seated_Side_Lateral_Raise',
  'Pallof press en polea': 'Pallof_Press',
  'Pantorrilla en Smith': 'Smith_Machine_Calf_Raise',
  'Pantorrilla en prensa': 'Calf_Press_On_The_Leg_Press_Machine',
  'Patada de glúteo en polea': 'One-Legged_Cable_Kickback',
  'Patada de tríceps con mancuerna': 'Tricep_Dumbbell_Kickback',
  'Peso muerto rumano con mancuernas': 'Stiff-Legged_Dumbbell_Deadlift',
  'Peso muerto rumano en Smith': 'Smith_Machine_Stiff-Legged_Deadlift',
  'Plancha de rodillas': 'Plank',
  'Prensa con pies juntos': 'Narrow_Stance_Leg_Press',
  'Prensa de piernas': 'Leg_Press',
  'Press banca con mancuernas': 'Dumbbell_Bench_Press',
  'Press de banca en Smith': 'Smith_Machine_Bench_Press',
  'Press de hombro en Smith': 'Smith_Machine_Overhead_Shoulder_Press',
  'Press francés con mancuernas': 'Lying_Dumbbell_Tricep_Extension',
  'Press inclinado en Smith': 'Smith_Machine_Incline_Bench_Press',
  'Press inclinado en máquina': 'Leverage_Incline_Chest_Press',
  'Press militar con mancuernas sentado': 'Seated_Dumbbell_Press',
  'Puente de glúteo con mancuerna': 'Butt_Lift_Bridge',
  'Pullover con mancuerna': 'Straight-Arm_Dumbbell_Pullover',
  'Pájaros con mancuernas': 'Seated_Bent-Over_Rear_Delt_Raise',
  'Pájaros en pec deck invertido': 'Reverse_Machine_Flyes',
  'Remo con mancuerna a una mano': 'One-Arm_Dumbbell_Row',
  'Remo en máquina': 'Leverage_Iso_Row',
  'Sentadilla búlgara asistida': 'Split_Squat_with_Dumbbells',
  'Sentadilla en Smith': 'Smith_Machine_Squat',
  'Sentadilla goblet con mancuerna': 'Goblet_Squat',
  'Sentadilla hack (máquina)': 'Hack_Squat',
  'Zancadas en Smith': 'Smith_Single-Leg_Split_Squat'
};
