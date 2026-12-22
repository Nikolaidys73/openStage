import React, { useState } from 'react';
import { EscalaFader } from './ChannelStrip';
import { faderToDb } from '../utils/audio';

export const CATEGORIAS_EFECTO = [
  {
    grupo: 'Reverbs (espacio y ambiente)',
    items: [
      { id: 0, label: 'Hall Reverb (grande, ideal voces)', corto: 'Hall Reverb' },
      { id: 1, label: 'Ambience (ambiente suave)', corto: 'Ambience' },
      { id: 2, label: 'Rich Plate Reverb (voces y redoblante)', corto: 'Rich Plate' },
      { id: 3, label: 'Room Reverb (sala natural)', corto: 'Room Reverb' },
      { id: 4, label: 'Chamber Reverb (cámara)', corto: 'Chamber Reverb' },
      { id: 5, label: 'Plate Reverb (brillante)', corto: 'Plate Reverb' },
      { id: 6, label: 'Vintage Reverb (clásica)', corto: 'Vintage Reverb' },
      { id: 7, label: 'Vintage Room', corto: 'Vintage Room' },
      { id: 8, label: 'Gated Reverb (batería ochentosa)', corto: 'Gated Reverb' },
      { id: 9, label: 'Reverse Reverb', corto: 'Reverse Reverb' },
    ],
  },
  {
    grupo: 'Delays (eco y repeticiones)',
    items: [
      { id: 10, label: 'Stereo Delay (eco estéreo)', corto: 'Stereo Delay' },
      { id: 11, label: '3-Tap Delay', corto: '3-Tap Delay' },
      { id: 12, label: 'Rhythm Delay (eco rítmico)', corto: 'Rhythm Delay' },
      { id: 26, label: 'Modulation Delay', corto: 'Modulation Delay' },
      { id: 21, label: 'Delay + Chamber (eco + reverb)', corto: 'Delay + Chamber' },
      { id: 24, label: 'Delay + Chorus', corto: 'Delay + Chorus' },
      { id: 25, label: 'Delay + Flanger', corto: 'Delay + Flanger' },
    ],
  },
  {
    grupo: 'Modulación (guitarras, teclados, voces)',
    items: [
      { id: 13, label: 'Stereo Chorus', corto: 'Stereo Chorus' },
      { id: 14, label: 'Stereo Flanger', corto: 'Stereo Flanger' },
      { id: 15, label: 'Stereo Phaser', corto: 'Stereo Phaser' },
      { id: 16, label: 'Dimensional Chorus', corto: 'Dimensional Chorus' },
      { id: 18, label: 'Rotary Speaker (órgano / teclado)', corto: 'Rotary Speaker' },
      { id: 19, label: 'Tremolo / Panner', corto: 'Tremolo / Panner' },
      { id: 20, label: 'Suboctaver (octavador grave)', corto: 'Suboctaver' },
      { id: 59, label: 'Stereo Pitch Shifter', corto: 'Pitch Shifter' },
    ],
  },
  {
    grupo: 'Inserts (ideales para usar en UN solo canal)',
    items: [
      { id: 55, label: 'Stereo Guitar Amp (amplificador de guitarra)', corto: 'Guitar Amp' },
      { id: 57, label: 'Stereo Tube Stage (calidez valvular)', corto: 'Tube Stage' },
      { id: 31, label: 'Stereo DeEsser (quita "eses" fuertes en voz)', corto: 'DeEsser' },
      { id: 28, label: 'Stereo Graphic EQ (ecualizador gráfico)', corto: 'Graphic EQ' },
      { id: 38, label: 'Precision Limiter (limitador)', corto: 'Limiter' },
      { id: 41, label: 'Stereo Fair Compressor (compresor clásico)', corto: 'Fair Comp' },
      { id: 44, label: 'Stereo Leisure Compressor (tipo LA-2A)', corto: 'Leisure Comp' },
      { id: 46, label: 'Stereo Ultimo Compressor (tipo 1176)', corto: 'Ultimo Comp' },
      { id: 48, label: 'Stereo Enhancer (presencia)', corto: 'Enhancer' },
      { id: 50, label: 'Stereo Exciter (brillo)', corto: 'Exciter' },
    ],
  },
];

const TODOS_LOS_EFECTOS = CATEGORIAS_EFECTO.flatMap((c) => c.items);

export default function EffectsView({ channels, fxList, onAction }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentFx = fxList[selectedIdx] || fxList[0];
  if (!currentFx) return null;

  const canalInsertado = currentFx.insert ? channels[currentFx.insertChannel - 1] : null;

  return (
    <div className="monitors-layout">
      <div className="ayuda ayuda-barra">
        <b>Efectos internos de la consola (4 procesadores).</b> Podés usar cada uno <b>por envío</b> (elegís cuánto
        manda cada canal; los que quedan en 0 no reciben nada) o <b>exclusivo en un solo canal (Insert)</b>, ideal para
        amplificador de guitarra, DeEsser o compresor vintage.
      </div>

      <div className="monitor-tabs">
        {fxList.map((fx, idx) => (
          <button
            key={fx.id}
            className={`monitor-tab ${idx === selectedIdx ? 'active' : ''}`}
            onClick={() => setSelectedIdx(idx)}
          >
            {fx.name} {fx.insert ? `(Insert CH ${fx.insertChannel})` : !fx.on ? '(APAGADO)' : ''}
          </button>
        ))}
      </div>

      <div className="card barra-motor" style={{ padding: '10px 14px', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>Efecto:</span>
          <select
            className="input"
            value={currentFx.type}
            onChange={(e) => {
              const id = Number(e.target.value);
              const tipo = TODOS_LOS_EFECTOS.find((t) => t.id === id);
              onAction({
                type: 'fx:type',
                index: currentFx.index,
                value: id,
                name: tipo ? `Efecto ${currentFx.index} · ${tipo.corto}` : currentFx.name,
              });
            }}
          >
            {CATEGORIAS_EFECTO.map((cat) => (
              <optgroup key={cat.grupo} label={cat.grupo}>
                {cat.items.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <span style={{ fontWeight: 700, fontSize: 13, marginLeft: 8 }}>Usar en:</span>
          <select
            className="input"
            value={currentFx.insert ? currentFx.insertChannel : 0}
            onChange={(e) =>
              onAction({
                type: 'fx:insert',
                index: currentFx.index,
                channel: Number(e.target.value),
              })
            }
          >
            <option value={0}>Por envío (elegís abajo qué canales lo usan)</option>
            <optgroup label="Exclusivo en un solo canal (Insert)">
              {channels.map((ch) => (
                <option key={ch.id} value={ch.index}>
                  Solo Canal {ch.index} · {ch.name}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
      </div>

      {currentFx.insert ? (
        <div className="card" style={{ padding: 24, maxWidth: 680 }}>
          <div className="card-title" style={{ marginBottom: 8 }}>
            Modo Insert activo en Canal {currentFx.insertChannel} ({canalInsertado?.name || ''})
          </div>
          <p className="ayuda" style={{ marginBottom: 14 }}>
            Este procesador está conectado <b>únicamente</b> al canal <b>{canalInsertado?.name || currentFx.insertChannel}</b>.
            No afecta ni embarra a ningún otro canal de la consola.
          </p>
          <button
            className="btn"
            onClick={() => onAction({ type: 'fx:insert', index: currentFx.index, channel: 0 })}
          >
            Cambiar a modo envío (compartido por canal)
          </button>
        </div>
      ) : (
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
                    <EscalaFader />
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
                    {level <= 0.01 ? 'Sin efecto' : `Envío a FX ${currentFx.index}`}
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
                <EscalaFader />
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
      )}
    </div>
  );
}
