import React, { useState } from 'react';
import { EscalaFader } from './ChannelStrip';
import { faderToDb, eqGainToDb, NIVELES_COMPRESOR, nivelActual } from '../utils/audio';

const BANDAS = [
  { nombre: 'Graves', ayuda: 'Bajalo si el monitor retumba.' },
  { nombre: 'Medios graves', ayuda: 'Bajalo si suena encerrado.' },
  { nombre: 'Medios agudos', ayuda: 'Bajalo si acopla o chilla.' },
  { nombre: 'Agudos', ayuda: 'Brillo y claridad.' },
];

export default function MonitorsView({ channels, buses, fxList = [], onAction }) {
  const [selectedBusIdx, setSelectedBusIdx] = useState(0);
  const [ajustando, setAjustando] = useState(false);
  const currentBus = buses[selectedBusIdx] || buses[0];

  const cambiarBanda = (idx, patch) => {
    if (!currentBus.eq?.on) onAction({ type: 'bus:eq', index: currentBus.index, on: true });
    onAction({ type: 'bus:eq', index: currentBus.index, bandIndex: idx, patch });
  };

  return (
    <div className="monitors-layout">
      <div className="ayuda ayuda-barra">
        <b>Monitores = lo que escucha cada músico en su parlante de piso o auricular.</b> 1) Elegí de quién es el
        monitor. 2) Subí los canales que esa persona quiere escuchar más. Con <b>AJUSTAR MONITOR</b> podés ecualizarlo,
        ponerle compresor y darle reverb/efectos.
      </div>
      <div className="monitor-tabs">
        {buses.map((b, idx) => (
          <button
            key={b.id}
            className={`monitor-tab ${idx === selectedBusIdx ? 'active' : ''}`}
            onClick={() => setSelectedBusIdx(idx)}
          >
            {b.name} {!b.on ? '(APAGADO)' : ''}
          </button>
        ))}
      </div>

      <div className="mixer-layout">
        <div className="channels-scroll">
          {channels.map((ch) => {
            const sendLevel = ch.sends[selectedBusIdx] ?? 0;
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
                    value={sendLevel}
                    onDoubleClick={() =>
                      onAction({
                        type: 'channel:send',
                        index: ch.index,
                        busIndex: selectedBusIdx,
                        value: 0.75,
                      })
                    }
                    onChange={(e) =>
                      onAction({
                        type: 'channel:send',
                        index: ch.index,
                        busIndex: selectedBusIdx,
                        value: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="db-readout">{faderToDb(sendLevel)}</div>
                <div className="pan-text" style={{ textAlign: 'center' }}>
                  Cuánto se escucha en «{currentBus.name}»
                </div>
              </div>
            );
          })}
        </div>

        <div className="master-dock">
          <div className={`strip master ${!currentBus.on ? 'strip-apagado' : ''}`}>
            <div className="strip-color" style={{ background: '#eab308' }} />
            <div className="strip-num">VOLUMEN TOTAL DEL MONITOR</div>
            <input
              className="strip-name"
              value={currentBus.name}
              onChange={(e) => onAction({ type: 'bus:name', index: currentBus.index, value: e.target.value })}
            />
            <div className="fader-zone">
              <EscalaFader />
              <input
                type="range"
                className="v-fader"
                min="0"
                max="1"
                step="0.005"
                value={currentBus.fader}
                onDoubleClick={() => onAction({ type: 'bus:fader', index: currentBus.index, value: 0.75 })}
                onChange={(e) =>
                  onAction({
                    type: 'bus:fader',
                    index: currentBus.index,
                    value: parseFloat(e.target.value),
                  })
                }
              />
            </div>
            <div className="db-readout">{faderToDb(currentBus.fader)}</div>
            <button
              className={`mute-btn ${!currentBus.on ? 'muted' : ''}`}
              onClick={() => onAction({ type: 'bus:on', index: currentBus.index, value: !currentBus.on })}
            >
              {!currentBus.on ? 'APAGADO' : 'SONANDO'}
            </button>
            <button
              className="edit-btn"
              style={{ marginTop: 4 }}
              onClick={() => setAjustando(true)}
              title="Ecualizar este monitor, controlar picos y elegir cuánto efecto escucha"
            >
              AJUSTAR MONITOR
            </button>
          </div>
        </div>
      </div>

      {ajustando && (
        <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && setAjustando(false)}>
          <div className="panel-canal" style={{ height: 'auto', maxHeight: '88vh' }}>
            <div className="panel-canal-cabecera">
              <div className="panel-canal-titulo">
                <span className="muted">Ajustar sonido del monitor</span>
                <strong style={{ fontSize: 18 }}>{currentBus.name}</strong>
              </div>
              <button className="btn btn-primary" onClick={() => setAjustando(false)}>
                Listo
              </button>
            </div>

            <div className="panel-canal-cuerpo">
              <section className="paso">
                <h3>
                  <span className="paso-num">1</span> Tono del monitor (ecualizador)
                  <button
                    className="btn btn-chico"
                    onClick={() => {
                      [0, 1, 2, 3].forEach((i) =>
                        onAction({ type: 'bus:eq', index: currentBus.index, bandIndex: i, patch: { g: 0.5 } })
                      );
                    }}
                  >
                    Volver a normal
                  </button>
                </h3>
                <p className="ayuda">
                  Ajusta el sonido general de este monitor sin cambiar lo que escucha el público. Útil para evitar
                  acoples o limpiar el parlante de piso.
                </p>
                <div className="grilla-tono">
                  {(currentBus.eq?.bands || []).map((b, idx) => (
                    <div key={idx} className="control-row">
                      <div className="control-label">
                        <span>{BANDAS[idx].nombre}</span>
                        <strong>{Math.abs(b.g - 0.5) < 0.02 ? 'Normal' : eqGainToDb(b.g)}</strong>
                      </div>
                      <input
                        type="range"
                        className="h-slider"
                        min="0"
                        max="1"
                        step="0.01"
                        value={b.g}
                        onDoubleClick={() => cambiarBanda(idx, { g: 0.5 })}
                        onChange={(e) => cambiarBanda(idx, { g: parseFloat(e.target.value) })}
                      />
                      <div className="ayuda-chica">{BANDAS[idx].ayuda}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="paso">
                <h3><span className="paso-num">2</span> Volumen parejo (compresor / protección)</h3>
                <p className="ayuda">
                  Mantiene el volumen del monitor controlado para que no haya golpes fuertes en el auricular o parlante.
                </p>
                <div className="segmentado">
                  {NIVELES_COMPRESOR.map((o) => (
                    <button
                      key={o.id}
                      className={nivelActual(NIVELES_COMPRESOR, currentBus.dyn || { on: false }) === o.id ? 'activo' : ''}
                      onClick={() => onAction({ type: 'bus:dyn', index: currentBus.index, patch: o.patch })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </section>

              {fxList.length > 0 && (
                <section className="paso">
                  <h3><span className="paso-num">3</span> Efectos en este monitor (Reverb, Delay...)</h3>
                  <p className="ayuda">
                    Elegí cuánto efecto quiere escuchar este músico en su monitor. En 0% escucha todo seco.
                  </p>
                  <div className="grilla-tono">
                    {fxList.map((fx) => {
                      const val = fx.busSends?.[selectedBusIdx] ?? 0;
                      return (
                        <div key={fx.id} className="control-row">
                          <div className="control-label">
                            <span>{fx.name}</span>
                            <strong>{val <= 0.01 ? 'Sin efecto' : `${Math.round(val * 100)}%`}</strong>
                          </div>
                          <input
                            type="range"
                            className="h-slider"
                            min="0"
                            max="1"
                            step="0.01"
                            value={val}
                            onDoubleClick={() =>
                              onAction({ type: 'fx:busSend', index: fx.index, busIndex: selectedBusIdx, value: 0 })
                            }
                            onChange={(e) =>
                              onAction({
                                type: 'fx:busSend',
                                index: fx.index,
                                busIndex: selectedBusIdx,
                                value: parseFloat(e.target.value),
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
