import React, { useState } from 'react';

const NOMBRES_INICIALES = ['Batería', 'Voces', 'Instrumentos', 'Música de fondo'];
const CLAVE = 'xair-facil-grupos';

export function useNombresGrupos() {
  const [nombres, setNombres] = useState(() => {
    try {
      const guardados = JSON.parse(localStorage.getItem(CLAVE));
      if (Array.isArray(guardados) && guardados.length === 4) return guardados;
    } catch {}
    return NOMBRES_INICIALES;
  });

  const renombrar = (idx, nombre) => {
    const nuevos = nombres.map((n, i) => (i === idx ? nombre : n));
    setNombres(nuevos);
    localStorage.setItem(CLAVE, JSON.stringify(nuevos));
  };

  return [nombres, renombrar];
}

export function gruposQueSilencian(canal, gruposActivos, nombres) {
  return gruposActivos
    .map((activo, g) => (activo && (canal.muteMask & (1 << g)) ? nombres[g] : null))
    .filter(Boolean);
}

export default function GruposSilencio({ state, nombres, onRenombrar, onAction }) {
  const [editando, setEditando] = useState(null);

  return (
    <div className="grupos-barra">
      <span className="grupos-titulo" title="Callá varios canales a la vez con un solo botón">
        Callar de un toque:
      </span>
      {nombres.map((nombre, g) => {
        const miembros = state.channels.filter((c) => c.muteMask & (1 << g));
        const activo = state.muteGroups[g];
        return (
          <div key={g} className={`grupo ${activo ? 'activo' : ''}`}>
            <button
              className="grupo-boton"
              onClick={() =>
                miembros.length === 0 ? setEditando(g) : onAction({ type: 'mutegroup:toggle', index: g })
              }
              title={
                miembros.length === 0
                  ? 'Este grupo está vacío: tocá para elegir qué canales calla'
                  : `${activo ? 'Callado' : 'Sonando'}: ${miembros.map((c) => c.name).join(', ')}`
              }
            >
              <span className="grupo-estado">{activo ? 'CALLADO' : miembros.length === 0 ? 'VACÍO' : 'SONANDO'}</span>
              <span className="grupo-nombre">{nombre}</span>
            </button>
            <button className="grupo-editar" onClick={() => setEditando(g)} title="Elegir qué canales calla este botón">
              ✎
            </button>
          </div>
        );
      })}

      {editando !== null && (
        <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && setEditando(null)}>
          <div className="modal">
            <h2>Botón para callar: «{nombres[editando]}»</h2>
            <p className="ayuda">
              Marcá los canales que querés callar juntos con este botón. Por ejemplo, todos los micrófonos de la
              batería, para silenciarla entre canción y canción sin mover ningún volumen.
            </p>
            <label className="campo">
              <span>Nombre del botón</span>
              <input
                className="input"
                value={nombres[editando]}
                onChange={(e) => onRenombrar(editando, e.target.value)}
              />
            </label>
            <div className="grilla-miembros">
              {state.channels.map((c) => (
                <label key={c.id} className="casilla">
                  <input
                    type="checkbox"
                    checked={!!(c.muteMask & (1 << editando))}
                    onChange={(e) =>
                      onAction({ type: 'mutegroup:assign', group: editando, channel: c.index, value: e.target.checked })
                    }
                  />
                  <span>
                    {c.index}. {c.name}
                  </span>
                </label>
              ))}
            </div>
            <div className="modal-acciones">
              <button className="btn btn-primary" onClick={() => setEditando(null)}>
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
