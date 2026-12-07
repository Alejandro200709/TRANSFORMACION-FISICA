/* Datos base de la app: alimentos, rutinas, cardio, compras y valores iniciales. */
window.DATA = (function () {
  // Valores por 100 g/ml, o por unidad cuando u === 'u'. kcal, proteína, carbohidratos, grasas.
  const FOODS = {
    huevo:    { n: 'Huevo', u: 'u', k: 70, p: 6.3, c: 0.4, f: 4.8, g: 'prot' },
    clara:    { n: 'Clara de huevo', u: 'u', k: 17, p: 3.6, c: 0.2, f: 0.1, g: 'prot' },
    pollo:    { n: 'Pechuga de pollo (cruda)', u: 'g', k: 110, p: 23, c: 0, f: 1.5, g: 'prot' },
    carne:    { n: 'Carne magra (cruda)', u: 'g', k: 130, p: 22, c: 0, f: 4.5, g: 'prot' },
    picada:   { n: 'Carne picada especial (cruda)', u: 'g', k: 150, p: 21, c: 0, f: 7, g: 'prot' },
    pollo_c:  { n: 'Pollo cocido', u: 'g', k: 165, p: 31, c: 0, f: 3.6, g: 'prot' },
    carne_c:  { n: 'Carne magra cocida', u: 'g', k: 200, p: 30, c: 0, f: 8, g: 'prot' },
    muslo:    { n: 'Muslo de pollo sin piel (crudo)', u: 'g', k: 120, p: 20, c: 0, f: 4, g: 'prot' },
    jamon:    { n: 'Jamón cocido', u: 'g', k: 110, p: 18, c: 1.5, f: 3.5, g: 'prot' },
    queso:    { n: 'Queso (Paraguay o semiduro)', u: 'g', k: 300, p: 20, c: 1.5, f: 23.5, g: 'lac' },
    leche:    { n: 'Leche semidescremada', u: 'ml', k: 46, p: 3.3, c: 4.8, f: 1.5, g: 'lac' },
    leche_e:  { n: 'Leche entera', u: 'ml', k: 62, p: 3.2, c: 4.8, f: 3.3, g: 'lac' },
    yogur:    { n: 'Yogur natural descremado', u: 'g', k: 50, p: 4, c: 7.5, f: 0.3, g: 'lac' },
    griego:   { n: 'Yogur griego natural', u: 'g', k: 75, p: 9, c: 4, f: 2.5, g: 'lac' },
    papa:     { n: 'Papa (cocida)', u: 'g', k: 87, p: 1.9, c: 20, f: 0.1, g: 'carb' },
    batata:   { n: 'Batata (cocida)', u: 'g', k: 90, p: 2, c: 21, f: 0.1, g: 'carb' },
    arroz:    { n: 'Arroz (cocido)', u: 'g', k: 130, p: 2.7, c: 28, f: 0.3, g: 'carb' },
    mandioca: { n: 'Mandioca (hervida)', u: 'g', k: 125, p: 1, c: 30, f: 0.3, g: 'carb' },
    fideos:   { n: 'Fideos (cocidos)', u: 'g', k: 158, p: 5.8, c: 31, f: 0.9, g: 'carb' },
    avena:    { n: 'Avena', u: 'g', k: 375, p: 13, c: 66, f: 7, g: 'carb' },
    pan:      { n: 'Pan integral (rebanada)', u: 'u', k: 75, p: 3.5, c: 13, f: 1, g: 'carb' },
    pan_b:    { n: 'Pan blanco (rebanada)', u: 'u', k: 80, p: 2.5, c: 15, f: 1, g: 'carb' },
    banana:   { n: 'Banana', u: 'u', k: 105, p: 1.3, c: 27, f: 0.4, g: 'fruta' },
    fruta:    { n: 'Fruta (manzana o naranja)', u: 'u', k: 85, p: 0.5, c: 21, f: 0.3, g: 'fruta' },
    sandia:   { n: 'Sandía', u: 'g', k: 30, p: 0.6, c: 7.5, f: 0.2, g: 'fruta' },
    mango:    { n: 'Mango', u: 'g', k: 60, p: 0.8, c: 15, f: 0.4, g: 'fruta' },
    ensalada: { n: 'Ensalada (lechuga, tomate, zanahoria, cebolla)', u: 'g', k: 25, p: 1, c: 4.5, f: 0.2, g: 'veg' },
    verdura:  { n: 'Verduras cocidas (zapallito, brócoli, zanahoria, morrón)', u: 'g', k: 35, p: 1.5, c: 6, f: 0.3, g: 'veg' },
    aceite:   { n: 'Aceite', u: 'g', k: 900, p: 0, c: 0, f: 100, g: 'grasa' },
    mani:     { n: 'Maní', u: 'g', k: 570, p: 25, c: 16, f: 49, g: 'grasa' },
    pmani:    { n: 'Pasta de maní', u: 'g', k: 600, p: 24, c: 18, f: 50, g: 'grasa' },
    miel:     { n: 'Miel', u: 'g', k: 300, p: 0, c: 80, f: 0, g: 'otro' },
    azucar:   { n: 'Azúcar', u: 'g', k: 400, p: 0, c: 100, f: 0, g: 'otro' }
  };

  const MEALS = {
    des: { n: 'Desayuno', icon: '☀️' },
    alm: { n: 'Almuerzo', icon: '🍽️' },
    mer: { n: 'Preentreno', icon: '⚡' },
    cen: { n: 'Cena', icon: '🌙' }
  };

  const DAYTYPES = {
    A: { n: 'Día de gym', short: 'Gym', color: '#7CF5B0' },
    B: { n: 'Día activo', short: 'Activo', color: '#7AB8FF' },
    C: { n: 'Descanso', short: 'Descanso', color: '#C9A7FF' }
  };

  // Rutinas: cargas iniciales tomadas de tu app anterior.
  const EX = {
    banca:     { n: 'Press banca con barra', m: 'Pecho', t: 'wr', key: true },
    inclinado: { n: 'Press inclinado con mancuernas', m: 'Pecho', t: 'wr' },
    jalon:     { n: 'Jalón al pecho en polea', m: 'Espalda', t: 'wr' },
    remo:      { n: 'Remo inclinado con barra', m: 'Espalda', t: 'wr', key: true },
    remo1:     { n: 'Remo unilateral con mancuerna', m: 'Espalda', t: 'wr' },
    dominada:  { n: 'Dominada asistida', m: 'Espalda', t: 'wr', note: 'Carga = asistencia de la máquina (menos es mejor)' },
    lateral:   { n: 'Elevación lateral con mancuernas', m: 'Hombros', t: 'wr' },
    lateralp:  { n: 'Elevación lateral en polea', m: 'Hombros', t: 'wr' },
    militar:   { n: 'Press militar con barra', m: 'Hombros', t: 'wr', key: true },
    sentadilla:{ n: 'Sentadilla con barra', m: 'Piernas', t: 'wr', key: true },
    prensa:    { n: 'Prensa 45°', m: 'Piernas', t: 'wr' },
    rumano:    { n: 'Peso muerto rumano con mancuernas', m: 'Femorales y glúteos', t: 'wr' },
    femoral:   { n: 'Curl femoral sentado', m: 'Femorales', t: 'wr' },
    patada:    { n: 'Patada de glúteo en polea', m: 'Glúteos', t: 'wr' },
    abduccion: { n: 'Abducción de cadera en máquina', m: 'Glúteos', t: 'wr' },
    gemelos:   { n: 'Elevación de gemelos en máquina', m: 'Pantorrillas', t: 'wr' },
    curl:      { n: 'Curl de bíceps con barra', m: 'Bíceps', t: 'wr' },
    martillo:  { n: 'Curl martillo con mancuernas', m: 'Bíceps', t: 'wr' },
    triceps:   { n: 'Tríceps en polea con barra V', m: 'Tríceps', t: 'wr' },
    cerrada:   { n: 'Flexión cerrada', m: 'Tríceps', t: 'r' },
    plancha:   { n: 'Plancha con toque de hombros', m: 'Core', t: 'r' },
    elevpiern: { n: 'Elevación de piernas en banco', m: 'Core', t: 'r' },
    russian:   { n: 'Russian twist con peso', m: 'Core', t: 'wr' },
    crunch:    { n: 'Crunch abdominal', m: 'Core', t: 'r' }
  };

  const ROUTINES = [
    {
      id: 'd1', wd: 'Lun', n: 'Día 1 · Pecho, espalda y hombros', sub: 'Empuje y tracción del torso',
      warm: { n: 'Calentamiento en cinta · 8 min', steps: [['0–3 min', '5,5 km/h', '2%'], ['3–6 min', '6,5 km/h', '2%'], ['6–8 min', '7,5 km/h', '1%']] },
      items: [
        { ex: 'banca', s: 4, r: '8–10', rest: 120, load: 22.5 },
        { ex: 'inclinado', s: 3, r: '10', rest: 90, load: 10 },
        { ex: 'jalon', s: 4, r: '10', rest: 90, load: 35 },
        { ex: 'remo', s: 3, r: '10', rest: 90, load: 35 },
        { ex: 'lateral', s: 3, r: '12–15', rest: 60, load: null },
        { ex: 'plancha', s: 3, r: '20', rest: 45, load: 0 }
      ],
      fin: { n: 'Cardio final · intervalos 10 min', steps: [['0–1 min', '6 km/h', '1%'], ['4 rondas: 1 min', '9 km/h', '1%'], ['+ 1 min', '6 km/h', '1%'], ['9–10 min', '5 km/h', '0%']] }
    },
    {
      id: 'd2', wd: 'Mar', n: 'Día 2 · Piernas y glúteos', sub: 'Fuerza + hipertrofia',
      warm: { n: 'Caminata inclinada · 8 min', steps: [['0–4 min', '5,5 km/h', '5%'], ['4–8 min', '6 km/h', '7%']] },
      items: [
        { ex: 'sentadilla', s: 4, r: '8–10', rest: 150, load: 25 },
        { ex: 'prensa', s: 4, r: '12', rest: 105, load: 70 },
        { ex: 'rumano', s: 3, r: '10', rest: 90, load: null },
        { ex: 'femoral', s: 3, r: '12', rest: 75, load: null },
        { ex: 'patada', s: 2, r: '15', rest: 60, load: null },
        { ex: 'abduccion', s: 2, r: '15', rest: 60, load: 20 },
        { ex: 'gemelos', s: 4, r: '15', rest: 60, load: 25 }
      ],
      fin: { n: 'Caminata inclinada · 10 min', steps: [['0–10 min', '5,8 km/h', '8%']] }
    },
    {
      id: 'd3', wd: 'Mié', n: 'Día 3 · Cardio HIIT + core', sub: 'Acondicionamiento y abdominales',
      warm: { n: 'Calentamiento · 5 min', steps: [['0–5 min', '5,5 → 6,5 km/h', '1%']] },
      hiit: { n: 'HIIT en cinta · 8 rondas', steps: [['30 s rápido', '10–11 km/h', '1%'], ['60 s caminando', '5,5 km/h', '1%']], rounds: 8 },
      items: [
        { ex: 'plancha', s: 4, r: '20', rest: 40, load: 0 },
        { ex: 'elevpiern', s: 4, r: '15', rest: 45, load: 0 },
        { ex: 'russian', s: 4, r: '20', rest: 45, load: 5 },
        { ex: 'crunch', s: 4, r: '15', rest: 40, load: 0 }
      ],
      fin: { n: 'Enfriamiento · 5 min', steps: [['0–5 min', '5 km/h', '0%']] }
    },
    {
      id: 'd4', wd: 'Jue', n: 'Día 4 · Brazos, espalda y hombros', sub: 'Con superseries para terminar en 60 min',
      warm: { n: 'Calentamiento en cinta · 8 min', steps: [['0–4 min', '5,5 km/h', '2%'], ['4–8 min', '6,5 km/h', '3%']] },
      items: [
        { ex: 'militar', s: 4, r: '8–10', rest: 120, load: 15 },
        { ex: 'remo1', s: 3, r: '10', rest: 75, load: 17.5 },
        { ex: 'dominada', s: 3, r: '8–10', rest: 90, load: null },
        { ex: 'lateralp', s: 3, r: '15', rest: 60, load: null },
        { ex: 'curl', s: 3, r: '10–12', rest: 0, load: 15, ss: 'A' },
        { ex: 'triceps', s: 3, r: '12', rest: 75, load: 17.5, ss: 'A' },
        { ex: 'martillo', s: 3, r: '12', rest: 0, load: null, ss: 'B' },
        { ex: 'cerrada', s: 3, r: 'al fallo', rest: 60, load: 0, ss: 'B' }
      ],
      fin: { n: 'Cardio progresivo · 15 min', steps: [['0–5 min', '6 km/h', '5%'], ['5–10 min', '6 km/h', '7%'], ['10–15 min', '6 km/h', '8%']] }
    },
    {
      id: 'd5', wd: 'Vie', n: 'Día 5 · Caminata o trote', sub: 'Cardio suave al aire libre',
      warm: { n: 'Caminata o trote · 30–45 min', steps: [['Ritmo', 'Podés hablar con frases cortas', ''], ['Opción trote', '2 min trote / 2 min caminata', '']] },
      items: [],
      fin: null
    }
  ];

  const STRETCH = [
    'Pecho en el marco de una puerta · 30 s por lado',
    'Dorsales colgando o con brazo en la pared · 30 s por lado',
    'Hombro cruzado por delante · 30 s por lado',
    'Cuádriceps de pie · 30 s por pierna',
    'Femorales con pierna en el banco · 30 s por pierna',
    'Glúteo en figura 4 · 30 s por lado',
    'Gemelos contra la pared · 30 s por pierna'
  ];

  const SHOPPING = [
    ['Carnes', [['Pechuga de pollo', '1,8 kg'], ['Carne magra (nalga, peceto, lomo, cuadrada)', '1,1 kg'], ['Carne picada especial', '400 g']]],
    ['Huevos y lácteos', [['Huevos', '24 (2 docenas)'], ['Yogur natural descremado', '1,6 kg'], ['Leche semidescremada', '1,5 L'], ['Queso (Paraguay o semiduro)', '300 g']]],
    ['Tubérculos y cereales', [['Papa', '3,5 kg'], ['Batata', '700 g'], ['Mandioca', '600 g (semana 1) / 300 g (semana 2)'], ['Arroz', '250 g crudo'], ['Pan integral', '1 paquete grande (unas 22 rebanadas)']]],
    ['Frutas', [['Banana', '6'], ['Manzana, naranja o fruta de estación', '6']]],
    ['Verduras', [['Lechuga', '2 plantas'], ['Tomate', '1 kg'], ['Zanahoria', '600 g'], ['Cebolla', '600 g'], ['Zapallito', '3'], ['Brócoli', '1'], ['Morrón', '2']]],
    ['Despensa', [['Aceite (oliva o girasol)', 'unos 150 ml'], ['Miel', '1 frasco'], ['Café, sal, ajo, limón, vinagre, orégano, pimentón, comino', 'según tengas']]]
  ];

  const SCHEDULE = [
    ['Desayuno', '6:30–7:30'],
    ['Almuerzo', '12:00–13:00'],
    ['Preentreno', '17:30–18:00 (60–90 min antes)'],
    ['Entreno', '19:00–20:30'],
    ['Cena postentreno', '21:00–22:00']
  ];

  const DEFAULTS = {
    profile: { name: 'Alejandro', sex: 'M', age: 26, height: 177, start: '2026-12-07' },
    targets: { A: { k: 2450, p: 170, c: 290, f: 65 }, B: { k: 2300, p: 165, c: 255, f: 65 }, C: { k: 2230, p: 165, c: 235, f: 67 } },
    water: 3000,
    seed: {
      weights: [{ d: '2026-12-07', kg: 79.2 }],
      measures: [{ d: '2026-12-07', waist: 93, neck: 38.8, visual: 22 }]
    }
  };

  return { FOODS, MEALS, DAYTYPES, EX, ROUTINES, STRETCH, SHOPPING, SCHEDULE, DEFAULTS };
})();
