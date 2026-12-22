import React from 'react';
import { faderToDb, panToText, CHANNEL_PRESETS } from '../utils/audio';

export default function ChannelStrip({
  channel,
  meter = 0,
  gruposQueSilencian = [],
  onFader,
  onToggleMute,
  onToggleSolo,
  onPan,
  onRename,
  onOpenEditor,
}) {
  const isMuted = !channel.on;
  const tipo = CHANNEL_PRESETS.find((p) => p.id === channel.tipo);
  const silenciadoPorGrupo = gruposQueSilencian.length > 0;

  return (
    <div className={`strip ${isMuted || silenciadoPorGrupo ? 'strip-apagado' : ''}`}>
      <div className="strip-color" style={{ background: channel.color || '#38bdf8' }} />
      <div className="strip-num">CANAL {channel.index}</div>
      <input
        className="strip-name"
        value={channel.name}
        onChange={(e) => onRename(e.target.value)}
        title="Escribí acá qué hay conectado (por ejemplo: Voz Juan)"
      />
      <div className="strip-tipo" title="Tipo de sonido elegido en «Ajustar sonido»">
        {tipo ? tipo.label : 'Sin ajustar'}
      </div>

      <div className="fader-zone">
        <div className="meter-bar" title="Cuánta señal está entrando ahora">
          <div className="meter-fill" style={{ height: `${Math.round(meter * 100)}%` }} />
        </div>
        <input
          type="range"
          className="v-fader"
          min="0"
          max="1"
          step="0.005"
          value={channel.fader}
          onChange={(e) => onFader(parseFloat(e.target.value))}
          onDoubleClick={() => onFader(0.75)}
          title="Volumen de este canal. Doble clic = volumen normal (0 dB)"
        />
      </div>

      <div className="db-readout">{faderToDb(channel.fader)}</div>

      <div className="pan-row">
        <input
          type="range"
          className="pan-slider"
          min="0"
          max="1"
          step="0.01"
          value={channel.pan}
          onChange={(e) => onPan(parseFloat(e.target.value))}
          onDoubleClick={() => onPan(0.5)}
          title="¿Más a la izquierda o a la derecha? Doble clic = centro"
        />
        <span className="pan-text">{panToText(channel.pan)}</span>
      </div>

      {silenciadoPorGrupo && (
        <div className="strip-aviso-grupo" title="Este canal está callado porque su grupo de silencio está activo">
          Callado por «{gruposQueSilencian[0]}»
        </div>
      )}

      <div className="strip-actions">
        <button
          className={`mute-btn ${isMuted ? 'muted' : ''}`}
          onClick={() => onToggleMute(!channel.on)}
          title={isMuted ? 'Tocá para que vuelva a sonar' : 'Tocá para apagar este canal'}
        >
          {isMuted ? 'APAGADO' : 'SONANDO'}
        </button>
        <div className="strip-sub-actions">
          <button
            className={`solo-btn ${channel.solo ? 'active' : ''}`}
            onClick={() => onToggleSolo(!channel.solo)}
            title="Escuchar solo este canal en los auriculares del sonidista (no afecta lo que escucha el público)"
          >
            SOLO
          </button>
          <button className="edit-btn" onClick={onOpenEditor} title="Ecualizar, ganancia, compresor...">
            AJUSTAR
          </button>
        </div>
      </div>
    </div>
  );
}
