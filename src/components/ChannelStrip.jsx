import React from 'react';
import { faderToDb, panToText, CHANNEL_PRESETS } from '../utils/audio';

const MARCAS_FADER = [
  { pos: 1, txt: '+10' },
  { pos: 0.875, txt: '+5' },
  { pos: 0.75, txt: '0' },
  { pos: 0.625, txt: '-5' },
  { pos: 0.5, txt: '-10' },
  { pos: 0.375, txt: '-20' },
  { pos: 0.25, txt: '-30' },
  { pos: 0.125, txt: '-50' },
  { pos: 0, txt: '-∞' },
];

export function MedidorBarra({ valor = 0, title }) {
  const pct = Math.min(100, Math.max(0, Math.round(valor * 100)));
  return (
    <div className="meter-bar" title={title}>
      <div className="meter-tapa" style={{ height: `${100 - pct}%` }} />
    </div>
  );
}

export function EscalaFader() {
  return (
    <div className="escala-fader" aria-hidden="true">
      {MARCAS_FADER.map((m) => (
        <span key={m.txt} className={m.txt === '0' ? 'cero' : ''} style={{ bottom: `${m.pos * 100}%` }}>
          {m.txt}
        </span>
      ))}
    </div>
  );
}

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
  const color = channel.color || '#22d3ee';

  return (
    <div
      className={`strip ${isMuted || silenciadoPorGrupo ? 'strip-apagado' : ''}`}
      style={{ '--color-canal': color }}
    >
      <div className="strip-color" />
      <div className="strip-num">CH {String(channel.index).padStart(2, '0')}</div>
      <input
        className="strip-name"
        value={channel.name}
        onChange={(e) => onRename(e.target.value)}
        title="Escribí acá qué hay conectado (por ejemplo: Voz Juan)"
      />
      <div className="strip-tipo" title="Tipo de sonido elegido en «Ajustar sonido»">
        {tipo ? tipo.label : 'Sin ajustar'}
      </div>

      <button className="edit-btn" onClick={onOpenEditor} title="Ecualizar, ganancia, compresor, efectos...">
        AJUSTAR
      </button>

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

      <div className="fader-zone">
        <MedidorBarra valor={meter} title="Cuánta señal está entrando ahora" />
        <EscalaFader />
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
        <button
          className={`solo-btn ${channel.solo ? 'active' : ''}`}
          onClick={() => onToggleSolo(!channel.solo)}
          title="Escuchar solo este canal en los auriculares del sonidista (no afecta lo que escucha el público)"
        >
          SOLO
        </button>
      </div>
    </div>
  );
}
