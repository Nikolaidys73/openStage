import React, { useState } from 'react';
import { faderToDb } from '../utils/audio';

export const TIPOS_EFECTO = [
  { id: 0, label: 'Reverb Hall (grande, ideal voces)', corto: 'Reverb Hall' },
  { id: 3, label: 'Reverb Sala (natural, instrumentos)', corto: 'Reverb Sala' },
  { id: 5, label: 'Reverb Plate (brillante, voces y redoblante)', corto: 'Reverb Plate' },
  { id: 6, label: 'Reverb Vintage (clásica)', corto: 'Reverb Vintage' },
  { id: 10, label: 'Delay / Eco estéreo', corto: 'Delay / Eco' },
  { id: 12, label: 'Delay rítmico', corto: 'Delay rítmico' },
  { id: 13, label: 'Chorus (engorda guitarras y teclados)', corto: 'Chorus' },
  { id: 14, label: 'Flanger', corto: 'Flanger' },
  { id: 15, label: 'Phaser', corto: 'Phaser' },
];

export default function EffectsView({ channels, fxList, onAction }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentFx = fxList[selectedIdx] || fxList[0];
  if (!currentFx) return null;

  return (
    <div className="monitors-layout">
      <div className="ayuda ayuda-barra">
        <b>Efectos internos de la consola (Reverb, Delay, Chorus).</b> 1) Elegí uno de los 4 efectos. 2) Elegí qué
        efecto querés que sea. 3) Subí los canales a los que quieras ponerles ese efecto.
      </div>

      <div className="monitor-tabs">
        {fxList.map((fx, idx) => (
          <button
            key={fx.id}
            className={`monitor-tab ${idx === selectedIdx ? 'active' : ''}`}
            onClick={() => setSelectedIdx(idx)}
          >
            {fx.name} {!fx.on ? '(APAGADO)' : ''}
          </button>
        ))}
      </div>

      <div className="card barra-motor" style={{ padding: '10px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>Tipo de efecto:</span>
          <select
            className="input"
            value={currentFx.type}
            onChange={(e) => {
              const id = Number(e.target.value);
              const tipo = TIPOS_EFECTO.find((t) => t.id === id);
              onAction({
                type: 'fx:type',
                index: currentFx.index,
                value: id,
                name: tipo ? `Efecto ${currentFx.index} · ${tipo.corto}` : currentFx.name,
              });
            }}
          >
            {TIPOS_EFECTO.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <span className="ayuda-chica">
          Cada canal de abajo controla cuánto de ese micrófono o instrumento entra a este efecto.
        </span>
      </div>

      <div className="mixer-layout">
        <div className="channels-scroll">
          {channels.map((ch) => {
            const level = ch.fxSends?.[selectedIdx] ?? 0;
            return (
              <div key={ch.id} className="strip">
                <div className="strip-color" style={{ background: ch.color }} />
                <div className="strip-num">CANAL {ch.index}</div>
                <div
                  className="strip-name"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {ch.name}
                </div>
                <div className="fader-zone">
                  <input
                    type="range"
                    className="v-fader"
                    min="0"
                    max="1"
                    step="0.005"
                    value={level}
                    title="Cuánto de este canal va al efecto. Doble clic = 0 (sin efecto)"
                    onDoubleClick={() =>
                      onAction({
                        type: 'channel:fxsend',
                        index: ch.index,
                        fxIndex: selectedIdx,
                        value: 0,
                      })
                    }
                    onChange={(e) =>
                      onAction({
                        type: 'channel:fxsend',
                        index: ch.index,
                        fxIndex: selectedIdx,
                        value: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="db-readout">{faderToDb(level)}</div>
                <div className="pan-text" style={{ textAlign: 'center' }}>
                  Envío a Efecto {currentFx.index}
                </div>
              </div>
            );
          })}
        </div>

        <div className="master-dock">
          <div className={`strip master ${!currentFx.on ? 'strip-apagado' : ''}`}>
            <div className="strip-color" style={{ background: '#a855f7' }} />
            <div className="strip-num">VOLUMEN DEL EFECTO</div>
            <div className="strip-name">{currentFx.name}</div>
            <div className="strip-tipo">Cuánto se escucha en parlantes</div>
            <div className="fader-zone">
              <input
                type="range"
                className="v-fader"
                min="0"
                max="1"
                step="0.005"
                value={currentFx.fader}
                title="Volumen general de este efecto. Doble clic = normal (0 dB)"
                onDoubleClick={() => onAction({ type: 'fx:fader', index: currentFx.index, value: 0.75 })}
                onChange={(e) =>
                  onAction({ type: 'fx:fader', index: currentFx.index, value: parseFloat(e.target.value) })
                }
              />
            </div>
            <div className="db-readout">{faderToDb(currentFx.fader)}</div>
            <button
              className={`mute-btn ${!currentFx.on ? 'muted' : ''}`}
              onClick={() => onAction({ type: 'fx:on', index: currentFx.index, value: !currentFx.on })}
            >
              {!currentFx.on ? 'APAGADO' : 'SONANDO'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
