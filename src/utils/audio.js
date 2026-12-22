// Utilidades de conversión de valores normalizados (0..1) de X AIR a texto claro en español

export function faderToDb(v) {
  if (v <= 0.001) return '-∞ dB';
  // Curva estándar Behringer X AIR: 0.75 = 0.0 dB, 1.0 = +10 dB
  let db;
  if (v >= 0.5) {
    db = (v - 0.75) * 40; // 0.5 -> -10 dB, 0.75 -> 0 dB, 1.0 -> +10 dB
  } else if (v >= 0.25) {
    db = -10 - (0.5 - v) * 80; // 0.25 -> -30 dB
  } else if (v >= 0.0625) {
    db = -30 - (0.25 - v) * 160; // 0.0625 -> -60 dB
  } else {
    db = -60 - (0.0625 - v) * 480;
  }
  const sign = db > 0.05 ? '+' : '';
  return `${sign}${db.toFixed(1)} dB`;
}

export function gainToDb(v) {
  const db = -12 + v * 72; // -12 dB a +60 dB
  const sign = db > 0 ? '+' : '';
  return `${sign}${Math.round(db)} dB`;
}

export function hpfToHz(v) {
  const hz = Math.round(20 * Math.pow(20, v)); // 20 Hz a 400 Hz
  return `${hz} Hz`;
}

export function eqFreqToHz(v) {
  const hz = Math.round(20 * Math.pow(1000, v)); // 20 Hz a 20,000 Hz
  if (hz >= 1000) return `${(hz / 1000).toFixed(1)} kHz`;
  return `${hz} Hz`;
}

export function eqGainToDb(v) {
  const db = (v - 0.5) * 30; // -15 dB a +15 dB
  const sign = db > 0.05 ? '+' : '';
  return `${sign}${db.toFixed(1)} dB`;
}

export function panToText(v) {
  if (Math.abs(v - 0.5) < 0.03) return 'Centro';
  const pct = Math.round(Math.abs(v - 0.5) * 200);
  return v < 0.5 ? `Izq ${pct}%` : `Der ${pct}%`;
}

export function thrToDb(v) {
  const db = -60 + v * 60;
  return `${Math.round(db)} dB`;
}

export function ratioToText(v) {
  const ratios = ['1.1:1', '1.3:1', '1.5:1', '2:1', '2.5:1', '3:1', '4:1', '5:1', '6:1', '8:1', '10:1', '20:1'];
  const idx = Math.min(ratios.length - 1, Math.floor(v * ratios.length));
  return ratios[idx];
}

const bandas = (graves, medGraves, medAgudos, agudos) => [
  { f: 0.2, g: graves, q: 0.5, type: 1 },
  { f: 0.42, g: medGraves, q: 0.5, type: 2 },
  { f: 0.68, g: medAgudos, q: 0.5, type: 2 },
  { f: 0.86, g: agudos, q: 0.5, type: 4 },
];

// Tipos de sonido: al elegir qué hay conectado en el canal se carga una configuración inicial recomendada
export const CHANNEL_PRESETS = [
  {
    id: 'voz',
    label: 'Voz principal',
    descripcion: 'El cantante principal. Voz clara, al frente y sin golpes de volumen.',
    preamp: { hpon: true, hpf: 0.35 },
    eq: { on: true, bands: bandas(0.42, 0.45, 0.62, 0.58) },
    dyn: { on: true, thr: 0.62, ratio: 0.45, mgain: 0.2 },
    gate: { on: false, thr: 0.22, range: 0.45 },
  },
  {
    id: 'coros',
    label: 'Coros',
    descripcion: 'Segundas voces. Un poco más suaves para acompañar a la voz principal.',
    preamp: { hpon: true, hpf: 0.4 },
    eq: { on: true, bands: bandas(0.4, 0.44, 0.56, 0.56) },
    dyn: { on: true, thr: 0.66, ratio: 0.4, mgain: 0.15 },
    gate: { on: false, thr: 0.22, range: 0.45 },
  },
  {
    id: 'habla',
    label: 'Micrófono para hablar',
    descripcion: 'Presentador, pastor, discurso o conferencia. Prioriza que se entienda cada palabra.',
    preamp: { hpon: true, hpf: 0.42 },
    eq: { on: true, bands: bandas(0.4, 0.44, 0.64, 0.52) },
    dyn: { on: true, thr: 0.6, ratio: 0.45, mgain: 0.2 },
    gate: { on: false, thr: 0.2, range: 0.4 },
  },
  {
    id: 'guitarra_ac',
    label: 'Guitarra acústica',
    descripcion: 'Guitarra criolla o acústica, con micrófono o enchufada.',
    preamp: { hpon: true, hpf: 0.3 },
    eq: { on: true, bands: bandas(0.44, 0.46, 0.58, 0.6) },
    dyn: { on: true, thr: 0.68, ratio: 0.3, mgain: 0.12 },
    gate: { on: false, thr: 0.2, range: 0.4 },
  },
  {
    id: 'guitarra_el',
    label: 'Guitarra eléctrica',
    descripcion: 'Amplificador de guitarra eléctrica con micrófono, o pedalera directa.',
    preamp: { hpon: true, hpf: 0.28 },
    eq: { on: true, bands: bandas(0.45, 0.58, 0.55, 0.46) },
    dyn: { on: true, thr: 0.65, ratio: 0.35, mgain: 0.15 },
    gate: { on: false, thr: 0.2, range: 0.5 },
  },
  {
    id: 'bajo',
    label: 'Bajo',
    descripcion: 'Bajo eléctrico (línea o caja directa). Graves firmes y parejos.',
    preamp: { hpon: true, hpf: 0.12 },
    eq: { on: true, bands: bandas(0.62, 0.44, 0.56, 0.48) },
    dyn: { on: true, thr: 0.58, ratio: 0.55, mgain: 0.22 },
    gate: { on: false, thr: 0.2, range: 0.4 },
  },
  {
    id: 'teclado',
    label: 'Teclado / Piano',
    descripcion: 'Teclado, piano digital o sintetizador.',
    preamp: { hpon: true, hpf: 0.18 },
    eq: { on: true, bands: bandas(0.48, 0.48, 0.55, 0.56) },
    dyn: { on: true, thr: 0.72, ratio: 0.25, mgain: 0.1 },
    gate: { on: false, thr: 0.2, range: 0.4 },
  },
  {
    id: 'bombo',
    label: 'Bombo (batería)',
    descripcion: 'El micrófono del bombo. Golpe con peso y sin retumbe.',
    preamp: { hpon: false, hpf: 0.08 },
    eq: { on: true, bands: [
      { f: 0.16, g: 0.68, q: 0.55, type: 1 },
      { f: 0.38, g: 0.34, q: 0.6, type: 2 },
      { f: 0.66, g: 0.62, q: 0.5, type: 2 },
      { f: 0.85, g: 0.5, q: 0.5, type: 4 },
    ] },
    dyn: { on: true, thr: 0.55, ratio: 0.55, mgain: 0.2 },
    gate: { on: true, thr: 0.32, range: 0.7 },
  },
  {
    id: 'redoblante',
    label: 'Redoblante (batería)',
    descripcion: 'El tambor principal de la batería. Golpe seco y presente.',
    preamp: { hpon: true, hpf: 0.3 },
    eq: { on: true, bands: bandas(0.52, 0.44, 0.6, 0.56) },
    dyn: { on: true, thr: 0.6, ratio: 0.45, mgain: 0.15 },
    gate: { on: true, thr: 0.3, range: 0.5 },
  },
  {
    id: 'platillos',
    label: 'Platillos (batería)',
    descripcion: 'Micrófonos aéreos que toman los platillos y la batería completa.',
    preamp: { hpon: true, hpf: 0.55 },
    eq: { on: true, bands: bandas(0.44, 0.46, 0.5, 0.58) },
    dyn: { on: false, thr: 0.7, ratio: 0.3, mgain: 0 },
    gate: { on: false, thr: 0.2, range: 0.4 },
  },
  {
    id: 'musica',
    label: 'Música de fondo',
    descripcion: 'Computadora, celular o reproductor. Se deja natural, sin efectos.',
    preamp: { hpon: false, hpf: 0.1 },
    eq: { on: false, bands: bandas(0.5, 0.5, 0.5, 0.5) },
    dyn: { on: false, thr: 0.7, ratio: 0.3, mgain: 0 },
    gate: { on: false, thr: 0.2, range: 0.5 },
  },
  {
    id: 'plano',
    label: 'Sin ajustes',
    descripcion: 'Borra todos los ajustes del canal y lo deja como viene de fábrica.',
    preamp: { hpon: false, hpf: 0.2 },
    eq: { on: false, bands: bandas(0.5, 0.5, 0.5, 0.5) },
    dyn: { on: false, thr: 0.7, ratio: 0.3, mgain: 0 },
    gate: { on: false, thr: 0.2, range: 0.5 },
  },
];

// Niveles simples del compresor y la compuerta (para el modo fácil)
export const NIVELES_COMPRESOR = [
  { id: 'nada', label: 'Nada', patch: { on: false } },
  { id: 'suave', label: 'Suave', patch: { on: true, thr: 0.72, ratio: 0.25, mgain: 0.1 } },
  { id: 'medio', label: 'Medio', patch: { on: true, thr: 0.6, ratio: 0.45, mgain: 0.2 } },
  { id: 'fuerte', label: 'Fuerte', patch: { on: true, thr: 0.48, ratio: 0.65, mgain: 0.3 } },
];

export const NIVELES_COMPUERTA = [
  { id: 'nada', label: 'Apagado', patch: { on: false } },
  { id: 'suave', label: 'Suave', patch: { on: true, thr: 0.2, range: 0.4 } },
  { id: 'fuerte', label: 'Fuerte', patch: { on: true, thr: 0.32, range: 0.7 } },
];

export function nivelActual(niveles, bloque) {
  if (!bloque.on) return niveles[0].id;
  let mejor = niveles[1];
  let distancia = Infinity;
  for (const n of niveles.slice(1)) {
    const d = Math.abs((n.patch.thr ?? 0) - bloque.thr) + Math.abs((n.patch.ratio ?? n.patch.range ?? 0) - (bloque.ratio ?? bloque.range ?? 0));
    if (d < distancia) {
      distancia = d;
      mejor = n;
    }
  }
  return mejor.id;
}
