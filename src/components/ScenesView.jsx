import React, { useState } from 'react';

export default function ScenesView({ scenes, onSave, onLoad, onDelete }) {
  const [name, setName] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim());
    setName('');
  };

  return (
    <div className="scenes-layout">
      <div className="card">
        <div className="card-header">
          <span className="card-title">Guardar cómo está todo ahora</span>
        </div>
        <p style={{ fontSize: 13, color: '#94a3b8' }}>
          Una memoria es una "foto" de la consola: volúmenes, nombres, sonido de cada canal y monitores. Guardala
          cuando el sonido quede bien y la próxima vez la cargás con un clic en lugar de ajustar todo de nuevo.
        </p>
        <form onSubmit={handleSave} style={{ display: 'flex', gap: 10 }}>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="Ej: Ensayo viernes, Show en vivo, Evento acústico..."
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Guardar memoria
          </button>
        </form>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3 style={{ fontSize: 15 }}>Memorias guardadas ({scenes.length})</h3>
        {scenes.length === 0 ? (
          <div className="card" style={{ color: '#94a3b8', fontSize: 13 }}>
            Todavía no hay memorias. Escribí un nombre arriba y tocá "Guardar memoria".
          </div>
        ) : (
          scenes.map((sc) => (
            <div key={sc.id} className="scene-item">
              <div className="scene-meta">
                <span className="scene-name">{sc.name}</span>
                <span className="scene-date">Guardada el {sc.createdAt}</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-success"
                  onClick={() => window.confirm(`¿Cargar «${sc.name}»? Todos los ajustes actuales se reemplazan.`) && onLoad(sc)}
                >
                  Cargar
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => window.confirm(`¿Borrar la memoria «${sc.name}»?`) && onDelete(sc.id)}
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
