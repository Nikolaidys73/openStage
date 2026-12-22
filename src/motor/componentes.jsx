import React, { useMemo, useState } from 'react';

export function Medidor({ valor = 0, vertical = false, alto = 8 }) {
  const pct = Math.min(100, Math.round(Math.sqrt(Math.max(0, valor)) * 100));
  const color = valor > 0.89 ? '#ef4444' : valor > 0.5 ? '#eab308' : '#22c55e';
  if (vertical) {
    return (
      <div className="medidor-v">
        <div style={{ height: `${pct}%`, background: color }} />
      </div>
    );
  }
  return (
    <div className="medidor-h" style={{ height: alto }}>
      <div style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function formatearTiempo(segundos = 0) {
  const s = Math.max(0, segundos);
  const min = Math.floor(s / 60);
  const seg = Math.floor(s % 60);
  const dec = Math.floor((s * 10) % 10);
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${dec}`;
}

export function SelectorPlugins({ plugins, titulo, onElegir, onCerrar }) {
  const [busqueda, setBusqueda] = useState('');
  const [verInstrumentos, setVerInstrumentos] = useState(false);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return plugins.filter(
      (p) =>
        (verInstrumentos || !p.instrumento) &&
        (!q ||
          p.nombre.toLowerCase().includes(q) ||
          p.fabricante.toLowerCase().includes(q) ||
          p.categoria.toLowerCase().includes(q))
    );
  }, [plugins, busqueda, verInstrumentos]);

  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <span className="card-title">Agregar plugin · {titulo}</span>
          <button className="btn" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            autoFocus
            className="input"
            style={{ flex: 1 }}
            placeholder="Buscar por nombre, marca o tipo (ej: EQ, compresor, reverb)..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={verInstrumentos}
              onChange={(e) => setVerInstrumentos(e.target.checked)}
            />
            Mostrar instrumentos
          </label>
        </div>
        <div className="lista-plugins">
          {plugins.length === 0 && (
            <div className="vacio">
              Todavía no se buscaron los plugins instalados. Usá el botón "Buscar plugins instalados".
            </div>
          )}
          {filtrados.map((p) => (
            <button key={p.id} className="item-plugin" onClick={() => onElegir(p)}>
              <span className="item-plugin-nombre">{p.nombre}</span>
              <span className="item-plugin-meta">
                {p.fabricante} · {p.categoria || 'Efecto'} · {p.formato}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// destino: { tipo: 'vivo', indice } o { tipo: 'pista', pista }
export function CadenaPlugins({ plugins, destino, comando, onAgregar, compacta = false }) {
  const accion = (cmd, extra = {}) => comando(cmd, { ...destino, ...extra });

  return (
    <div className={`cadena ${compacta ? 'compacta' : ''}`}>
      {plugins.map((p, i) => (
        <div key={`${p.nombre}-${i}`} className={`ranura ${p.bypass ? 'apagada' : ''}`}>
          <button
            className="ranura-nombre"
            title={`Abrir ventana de ${p.nombre}`}
            onClick={() => accion('cadena:editor', { ranura: i })}
          >
            {p.nombre}
          </button>
          {!compacta && (
            <>
              <button
                className="ranura-btn"
                title="Subir"
                disabled={i === 0}
                onClick={() => accion('cadena:mover', { desde: i, hacia: i - 1 })}
              >
                ▲
              </button>
              <button
                className="ranura-btn"
                title="Bajar"
                disabled={i === plugins.length - 1}
                onClick={() => accion('cadena:mover', { desde: i, hacia: i + 1 })}
              >
                ▼
              </button>
            </>
          )}
          <button
            className={`ranura-btn ${p.bypass ? '' : 'on'}`}
            title={p.bypass ? 'Encender plugin' : 'Apagar plugin (bypass)'}
            onClick={() => accion('cadena:bypass', { ranura: i, valor: !p.bypass })}
          >
            {p.bypass ? 'OFF' : 'ON'}
          </button>
          <button
            className="ranura-btn quitar"
            title="Quitar plugin"
            onClick={() => accion('cadena:quitar', { ranura: i })}
          >
            ✕
          </button>
        </div>
      ))}
      <button className="agregar-plugin" onClick={onAgregar}>
        + Agregar plugin
      </button>
    </div>
  );
}

export function Avisos({ avisos }) {
  return (
    <div className="avisos">
      {avisos.map((a) => (
        <div key={a.id} className={`aviso ${a.tipo}`}>
          {a.mensaje}
        </div>
      ))}
    </div>
  );
}
