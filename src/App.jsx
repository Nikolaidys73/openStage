import React, { useEffect, useState } from 'react';
import ChannelStrip from './components/ChannelStrip';
import ChannelEditor from './components/ChannelEditor';
import MonitorsView from './components/MonitorsView';
import EffectsView from './components/EffectsView';
import ScenesView from './components/ScenesView';
import GruposSilencio, { gruposQueSilencian, useNombresGrupos } from './components/GruposSilencio';
import Bienvenida, { PanelConexion, useConexion } from './components/Bienvenida';
import { faderToDb } from './utils/audio';
import { useMotor } from './motor/useMotor';
import { Avisos } from './motor/componentes';
import RackVivoView from './motor/RackVivoView';
import GrabadorView from './motor/GrabadorView';
import AudioConfigView from './motor/AudioConfigView';

const PESTANAS = [
  { id: 'mixer', label: 'Mezcla', ayuda: 'Volumen y sonido de cada canal hacia el público' },
  { id: 'monitors', label: 'Monitores', ayuda: 'Lo que escucha cada músico en su monitor o auricular' },
  { id: 'effects', label: 'Efectos', ayuda: 'Reverb, Delay y Chorus internos de la consola' },
  { id: 'grabador', label: 'Grabar', ayuda: 'Grabar canciones o el show completo por USB' },
  { id: 'rack', label: 'Plugins en vivo', ayuda: 'Usar los efectos instalados en la computadora sobre los canales' },
  { id: 'scenes', label: 'Memorias', ayuda: 'Guardar y cargar cómo está todo configurado' },
  { id: 'audio', label: 'Configuración', ayuda: 'Conexión con la consola e interfaz de audio' },
];

export default function App() {
  const motor = useMotor();
  const conexion = useConexion();
  const [nombresGrupos, renombrarGrupo] = useNombresGrupos();
  const [state, setState] = useState(null);
  const [meters, setMeters] = useState({ channels: [], aux: 0, mainL: 0, mainR: 0 });
  const [tab, setTab] = useState('mixer');
  const [canalAjustando, setCanalAjustando] = useState(null);
  const [scenes, setScenes] = useState([]);

  useEffect(() => {
    window.xairAPI.getState().then(setState);
    window.xairAPI.listScenes().then(setScenes);
    const unsubState = window.xairAPI.onState(setState);
    const unsubMeters = window.xairAPI.onMeters(setMeters);
    return () => {
      unsubState();
      unsubMeters();
    };
  }, []);

  const sendAction = (payload) => window.xairAPI.action(payload);

  const handleSaveScene = async (name) => {
    const updated = await window.xairAPI.saveScene(name);
    setScenes(updated);
  };

  const handleDeleteScene = async (id) => {
    const updated = await window.xairAPI.deleteScene(id);
    setScenes(updated);
  };

  const handleLoadScene = (scene) => {
    sendAction({ type: 'scene:load', snapshot: scene.snapshot });
    setTab('mixer');
  };

  if (!state) {
    return <div style={{ padding: 24 }}>Cargando OpenStage...</div>;
  }

  const nombresCanales = state.connected ? state.channels.map((c) => c.name) : [];
  const necesitaConsola = ['mixer', 'monitors', 'effects', 'scenes'].includes(tab) && !state.connected;

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">OS</div>
          <div>
            <div className="brand-title">OpenStage</div>
            <div className="brand-sub">XR18 / X18 / MR18</div>
          </div>
        </div>

        <nav className="nav-tabs">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              className={`nav-tab ${tab === p.id ? 'active' : ''}`}
              onClick={() => setTab(p.id)}
              title={p.ayuda}
            >
              {p.label}
              {p.id === 'grabador' && motor.estado?.grabando && <span className="punto-rec" />}
            </button>
          ))}
        </nav>

        <div className="topbar-right">
          <button
            className="status-pill status-boton"
            onClick={() => setTab('audio')}
            title="Ver o cambiar la conexión con la consola"
          >
            <span className={`status-dot ${state.simulator ? 'sim' : state.connected ? 'connected' : ''}`} />
            <span>
              {state.simulator
                ? 'Demostración (sin consola)'
                : state.connected
                ? `Conectado: ${state.mixerName}`
                : 'Consola sin conectar'}
            </span>
          </button>
          {state.connected &&
            (state.main.on ? (
              <button
                className="btn btn-danger"
                onClick={() => sendAction({ type: 'panic:muteAll' })}
                title="Emergencia: calla de inmediato los parlantes principales (por ejemplo, si hay un acople)"
              >
                Callar parlantes
              </button>
            ) : (
              <button
                className="btn btn-success parpadeo"
                onClick={() => sendAction({ type: 'main:on', value: true })}
                title="Los parlantes principales están callados. Tocá para que vuelvan a sonar."
              >
                Volver a sonar
              </button>
            ))}
        </div>
      </header>

      <main className="main-area">
        {necesitaConsola && <Bienvenida conexion={conexion} onIrGrabar={() => setTab('grabador')} />}

        {tab === 'mixer' && state.connected && (
          <div className="mezcla">
            <GruposSilencio
              state={state}
              nombres={nombresGrupos}
              onRenombrar={renombrarGrupo}
              onAction={sendAction}
            />
            <div className="mixer-layout">
              <div className="channels-scroll">
                {state.channels.map((ch, idx) => (
                  <ChannelStrip
                    key={ch.id}
                    channel={ch}
                    meter={meters.channels[idx] || 0}
                    gruposQueSilencian={gruposQueSilencian(ch, state.muteGroups, nombresGrupos)}
                    onFader={(value) => sendAction({ type: 'channel:fader', index: ch.index, value })}
                    onToggleMute={(value) => sendAction({ type: 'channel:on', index: ch.index, value })}
                    onToggleSolo={(value) => sendAction({ type: 'channel:solo', index: ch.index, value })}
                    onPan={(value) => sendAction({ type: 'channel:pan', index: ch.index, value })}
                    onRename={(value) => sendAction({ type: 'channel:name', index: ch.index, value })}
                    onOpenEditor={() => setCanalAjustando(ch.index)}
                  />
                ))}

                <div className={`strip ${!state.aux.on ? 'strip-apagado' : ''}`}>
                  <div className="strip-color" style={{ background: state.aux.color }} />
                  <div className="strip-num">AUX 17/18</div>
                  <div className="strip-name">{state.aux.name}</div>
                  <div className="strip-tipo">Música / USB</div>
                  <div className="fader-zone">
                    <div className="meter-bar">
                      <div className="meter-fill" style={{ height: `${Math.round((meters.aux || 0) * 100)}%` }} />
                    </div>
                    <input
                      type="range"
                      className="v-fader"
                      min="0"
                      max="1"
                      step="0.005"
                      value={state.aux.fader}
                      title="Volumen de la entrada auxiliar (celular, computadora o lo grabado). Doble clic = normal"
                      onDoubleClick={() => sendAction({ type: 'aux:fader', value: 0.75 })}
                      onChange={(e) => sendAction({ type: 'aux:fader', value: parseFloat(e.target.value) })}
                    />
                  </div>
                  <div className="db-readout">{faderToDb(state.aux.fader)}</div>
                  <button
                    className={`mute-btn ${!state.aux.on ? 'muted' : ''}`}
                    onClick={() => sendAction({ type: 'aux:on', value: !state.aux.on })}
                  >
                    {!state.aux.on ? 'APAGADO' : 'SONANDO'}
                  </button>
                </div>
              </div>

              <div className="master-dock">
                <div className={`strip master ${!state.main.on ? 'strip-apagado' : ''}`}>
                  <div className="strip-color" style={{ background: '#38bdf8' }} />
                  <div className="strip-num">PARLANTES</div>
                  <div className="strip-name">Volumen general</div>
                  <div className="strip-tipo">Lo que escucha el público</div>
                  <div className="fader-zone">
                    <div className="meter-bar">
                      <div className="meter-fill" style={{ height: `${Math.round((meters.mainL || 0) * 100)}%` }} />
                    </div>
                    <div className="meter-bar">
                      <div className="meter-fill" style={{ height: `${Math.round((meters.mainR || 0) * 100)}%` }} />
                    </div>
                    <input
                      type="range"
                      className="v-fader"
                      min="0"
                      max="1"
                      step="0.005"
                      value={state.main.fader}
                      title="Volumen general. Doble clic = normal"
                      onDoubleClick={() => sendAction({ type: 'main:fader', value: 0.75 })}
                      onChange={(e) => sendAction({ type: 'main:fader', value: parseFloat(e.target.value) })}
                    />
                  </div>
                  <div className="db-readout">{faderToDb(state.main.fader)}</div>
                  <button
                    className={`mute-btn ${!state.main.on ? 'muted' : ''}`}
                    onClick={() => sendAction({ type: 'main:on', value: !state.main.on })}
                  >
                    {!state.main.on ? 'APAGADO' : 'SONANDO'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'monitors' && state.connected && (
          <MonitorsView channels={state.channels} buses={state.buses} fxList={state.fx || []} onAction={sendAction} />
        )}

        {tab === 'effects' && state.connected && (
          <EffectsView channels={state.channels} fxList={state.fx || []} onAction={sendAction} />
        )}

        {tab === 'scenes' && state.connected && (
          <ScenesView scenes={scenes} onSave={handleSaveScene} onLoad={handleLoadScene} onDelete={handleDeleteScene} />
        )}

        {tab === 'rack' && (
          <RackVivoView motor={motor} nombresCanales={nombresCanales} onIrAudio={() => setTab('audio')} />
        )}

        {tab === 'grabador' && (
          <GrabadorView motor={motor} nombresCanales={nombresCanales} onIrAudio={() => setTab('audio')} />
        )}

        {tab === 'audio' && (
          <AudioConfigView motor={motor}>
            <div className="card" style={{ maxWidth: 760 }}>
              <div className="card-header">
                <span className="card-title">Conexión con la consola (control por red)</span>
                {state.connected && (
                  <button className="btn" onClick={() => window.xairAPI.disconnect()}>
                    Desconectar
                  </button>
                )}
              </div>
              {state.connected ? (
                <p className="ayuda">
                  {state.simulator
                    ? 'Estás en modo demostración: los controles funcionan pero no hay una consola real.'
                    : `Conectado a ${state.mixerName} (${state.ip}).`}
                </p>
              ) : (
                <PanelConexion conexion={conexion} compacto />
              )}
              {!state.connected && (
                <button className="btn" onClick={() => window.xairAPI.connectSimulator()}>
                  Probar sin consola (modo demostración)
                </button>
              )}
            </div>
          </AudioConfigView>
        )}
      </main>

      {canalAjustando !== null && state.connected && (
        <ChannelEditor
          channels={state.channels}
          fxList={state.fx || []}
          selectedIndex={canalAjustando}
          meter={meters.channels[canalAjustando - 1] || 0}
          onSelectChannel={setCanalAjustando}
          onAction={sendAction}
          onClose={() => setCanalAjustando(null)}
        />
      )}

      <Avisos avisos={motor.avisos} />
    </>
  );
}
