import React, { useState } from 'react';
import { faderToDb } from '../utils/audio';

export default function MonitorsView({ channels, buses, onAction }) {
  const [selectedBusIdx, setSelectedBusIdx] = useState(0);
  const currentBus = buses[selectedBusIdx] || buses[0];

  return (
    <div className="monitors-layout">
      <div className="ayuda ayuda-barra">
        <b>Monitores = lo que escucha cada músico en su parlante de piso o auricular.</b> 1) Elegí de quién es el
        monitor. 2) Subí los canales que esa persona quiere escuchar más. No cambia lo que escucha el público.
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
                <div className="strip-num">CANAL {ch.id}</div>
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
          <div className="strip master">
            <div className="strip-color" style={{ background: '#eab308' }} />
            <div className="strip-num">VOLUMEN TOTAL DEL MONITOR</div>
            <input
              className="strip-name"
              value={currentBus.name}
              onChange={(e) =>
                onAction({ type: 'bus:name', index: currentBus.index, value: e.target.value })
              }
            />
            <div className="fader-zone">
              <input
                type="range"
                className="v-fader"
                min="0"
                max="1"
                step="0.005"
                value={currentBus.fader}
                onDoubleClick={() =>
                  onAction({ type: 'bus:fader', index: currentBus.index, value: 0.75 })
                }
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
              onClick={() =>
                onAction({ type: 'bus:on', index: currentBus.index, value: !currentBus.on })
              }
            >
              {!currentBus.on ? 'APAGADO' : 'SONANDO'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
