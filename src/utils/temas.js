import { useEffect, useState } from 'react';

export const TEMAS = [
  {
    id: 'noche',
    nombre: 'Noche',
    descripcion: 'Oscuro futurista con acentos cian y violeta',
    colores: ['#06080d', '#121827', '#22d3ee', '#8b5cf6'],
  },
  {
    id: 'crema',
    nombre: 'Crema',
    descripcion: 'Fondo crema cálido de estudio, claro y legible',
    colores: ['#f4efe6', '#fcf9f3', '#b45309', '#0f766e'],
  },
  {
    id: 'verde',
    nombre: 'Verde oscuro',
    descripcion: 'Verde bosque profundo con tonos esmeralda y oro',
    colores: ['#07130e', '#0e2219', '#34d399', '#d4a64a'],
  },
];

const STORAGE_KEY = 'openstage-tema';

function leerTemaInicial() {
  try {
    const guardado = localStorage.getItem(STORAGE_KEY);
    if (TEMAS.some((t) => t.id === guardado)) return guardado;
  } catch {}
  return 'noche';
}

export function useTema() {
  const [tema, setTema] = useState(leerTemaInicial);

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    try {
      localStorage.setItem(STORAGE_KEY, tema);
    } catch {}
  }, [tema]);

  const siguienteTema = () => {
    setTema((actual) => {
      const idx = TEMAS.findIndex((t) => t.id === actual);
      return TEMAS[(idx + 1) % TEMAS.length].id;
    });
  };

  return { tema, setTema, siguienteTema, infoTema: TEMAS.find((t) => t.id === tema) || TEMAS[0] };
}
