import React, { useEffect, useState } from 'react';
import {
  CHANNEL_PRESETS,
  NIVELES_COMPRESOR,
  NIVELES_COMPUERTA,
  nivelActual,
  eqFreqToHz,
  eqGainToDb,
  gainToDb,
  hpfToHz,
  ratioToText,
  thrToDb,
} from '../utils/audio';

const BANDAS = [
  { nombre: 'Graves', ayuda: 'Cuerpo y peso. Bajalo si suena "embarrado" o retumba.' },
  { nombre: 'Medios graves', ayuda: 'Calidez. Bajalo si suena "a caja" o encerrado.' },
  { nombre: 'Medios agudos', ayuda: 'Claridad. Subilo para que se entienda mejor.' },
  { nombre: 'Agudos', ayuda: 'Brillo y aire. Bajalo si suena chillón o con "eses" fuertes.' },
];

function Deslizador({ etiqueta, valor, texto, onChange, onDoble, ayuda }) {
  return (
    <div className="control-row">
      <div className="control-label">
        <span>{etiqueta}</span>
        <strong>{texto}</strong>
      </div>
      <input
        type="range"
        className="h-slider"
        min="0"
        max="1"
        step="0.01"
        value={valor}
        onDoubleClick={onDoble}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      {ayuda && <div className="ayuda-chica">{ayuda}</div>}
    </div>
  );
}

function Opciones({ opciones, actual, onElegir }) {
  return (
    <div className="segmentado">
      {opciones.map((o) => (
        <button key={o.id} className={actual === o.id ? 'activo' : ''} onClick={() => onElegir(o)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function ChannelEditor({ channels, fxList = [], selectedIndex, meter = 0, onSelectChannel, onAction, onClose }) {
  const ch = channels[selectedIndex - 1] || channels[0];
  const [avanzado, setAvanzado] = useState(false);
  const [vistaPrevia, setVistaPrevia] = useState(null);

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onClose]);

  if (!ch) return null;

  const aplicarTipo = (preset) => {
    onAction({ type: 'channel:preamp', index: ch.index, patch: preset.preamp });
    onAction({ type: 'channel:eq', index: ch.index, on: preset.eq.on });
    preset.eq.bands.forEach((b, idx) => {
      onAction({ type: 'channel:eq', index: ch.index, bandIndex: idx, patch: b });
    });
    onAction({ type: 'channel:dyn', index: ch.index, patch: preset.dyn });
    onAction({ type: 'channel:gate', index: ch.index, patch: preset.gate });
    onAction({ type: 'channel:tipo', index: ch.index, value: preset.id === 'plano' ? null : preset.id });
  };

  const cambiarBanda = (idx, patch) => {
    if (!ch.eq.on) onAction({ type: 'channel:eq', index: ch.index, on: true });
    onAction({ type: 'channel:eq', index: ch.index, bandIndex: idx, patch });
  };

  const tipoMostrado = CHANNEL_PRESETS.find((p) => p.id === (vistaPrevia || ch.tipo));
  const nivel = Math.round(meter * 100);
  const estadoNivel = nivel > 92 ? 'rojo' : nivel > 55 ? 'bien' : nivel > 8 ? 'bajo' : 'nada';
  const textoNivel = {
    rojo: 'Demasiado fuerte: bajá la ganancia hasta que no llegue al rojo.',
    bien: 'Perfecto: así tiene que quedar cuando tocan o cantan fuerte.',
    bajo: 'Llega poca señal. Si están tocando fuerte, subí la ganancia.',
    nada: 'No llega sonido. Revisá el cable, que el músico toque, o encendé +48V si es micrófono de condensador.',
  }[estadoNivel];

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel-canal">
        <div className="panel-canal-cabecera">
          <button className="btn" onClick={() => onSelectChannel(Math.max(1, ch.index - 1))} disabled={ch.index <= 1}>
            ◀ Anterior
          </button>
          <div className="panel-canal-titulo">
            <span className="muted">Ajustar sonido del canal {ch.index}</span>
            <input
              className="input panel-canal-nombre"
              value={ch.name}
              onChange={(e) => onAction({ type: 'channel:name', index: ch.index, value: e.target.value })}
              title="Nombre del canal"
            />
          </div>
          <button
            className="btn"
            onClick={() => onSelectChannel(Math.min(channels.length, ch.index + 1))}
            disabled={ch.index >= channels.length}
          >
            Siguiente ▶
          </button>
          <button className="btn btn-primary" onClick={onClose}>
            Listo
          </button>
        </div>

        <div className="panel-canal-cuerpo">
          <section className="paso">
            <h3><span className="paso-num">1</span> ¿Qué hay conectado en este canal?</h3>
            <p className="ayuda">
              Tocá el que corresponda y se carga un sonido recomendado para ese instrumento. Después, si querés,
              lo retocás en los pasos de abajo.
            </p>
            <div className="grilla-tipos">
              {CHANNEL_PRESETS.map((p) => (
                <button
                  key={p.id}
                  className={`tipo-btn ${ch.tipo === p.id ? 'activo' : ''} ${p.id === 'plano' ? 'tipo-reset' : ''}`}
                  onClick={() => aplicarTipo(p)}
                  onMouseEnter={() => setVistaPrevia(p.id)}
                  onMouseLeave={() => setVistaPrevia(null)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="ayuda-chica tipo-descripcion">
              {tipoMostrado ? tipoMostrado.descripcion : 'Todavía no elegiste qué hay conectado.'}
            </div>
          </section>

          <section className="paso">
            <h3><span className="paso-num">2</span> ¿Llega bien el sonido? (ganancia)</h3>
            <p className="ayuda">
              Pedile al músico que cante o toque <b>fuerte</b> y mové la ganancia hasta que la barra quede en
              la zona verde, sin llegar al rojo.
            </p>
            <div className="medidor-ganancia">
              <div className="medidor-ganancia-fondo">
                <div className={`medidor-ganancia-relleno ${estadoNivel}`} style={{ width: `${nivel}%` }} />
              </div>
              <div className={`estado-nivel ${estadoNivel}`}>{textoNivel}</div>
            </div>
            <Deslizador
              etiqueta="Ganancia (sensibilidad de la entrada)"
              valor={ch.preamp.gain}
              texto={gainToDb(ch.preamp.gain)}
              onChange={(v) => onAction({ type: 'channel:preamp', index: ch.index, patch: { gain: v } })}
            />
            <div className="fila-opciones">
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={!!ch.preamp.phantom}
                  onChange={() => onAction({ type: 'channel:preamp', index: ch.index, patch: { phantom: !ch.preamp.phantom } })}
                />
                <span>
                  <b>Alimentación +48V</b>
                  <small>Solo para micrófonos de condensador o cajas directas activas. Los micrófonos comunes (tipo SM58) no la necesitan.</small>
                </span>
              </label>
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={!!ch.preamp.hpon}
                  onChange={() => onAction({ type: 'channel:preamp', index: ch.index, patch: { hpon: !ch.preamp.hpon } })}
                />
                <span>
                  <b>Quitar retumbe (graves que no sirven)</b>
                  <small>Recomendado para voces, guitarras y platillos. Dejalo apagado en bombo y bajo.</small>
                </span>
              </label>
            </div>
          </section>

          <section className="paso">
            <h3>
              <span className="paso-num">3</span> Tono (ecualizador)
              <button
                className="btn btn-chico"
                onClick={() => {
                  [0, 1, 2, 3].forEach((i) => onAction({ type: 'channel:eq', index: ch.index, bandIndex: i, patch: { g: 0.5 } }));
                }}
              >
                Volver a normal
              </button>
            </h3>
            <p className="ayuda">El centro es "sin cambios". Mové a la derecha para tener más, a la izquierda para menos.</p>
            <div className="grilla-tono">
              {ch.eq.bands.map((b, idx) => (
                <Deslizador
                  key={idx}
                  etiqueta={BANDAS[idx].nombre}
                  valor={b.g}
                  texto={Math.abs(b.g - 0.5) < 0.02 ? 'Normal' : eqGainToDb(b.g)}
                  ayuda={BANDAS[idx].ayuda}
                  onDoble={() => cambiarBanda(idx, { g: 0.5 })}
                  onChange={(v) => cambiarBanda(idx, { g: v })}
                />
              ))}
            </div>
          </section>

          <div className="pasos-dobles">
            <section className="paso">
              <h3><span className="paso-num">4</span> Volumen parejo (compresor)</h3>
              <p className="ayuda">
                Evita que suene muy fuerte cuando grita y muy bajo cuando canta suave. "Medio" va bien para voces.
              </p>
              <Opciones
                opciones={NIVELES_COMPRESOR}
                actual={nivelActual(NIVELES_COMPRESOR, ch.dyn)}
                onElegir={(o) => onAction({ type: 'channel:dyn', index: ch.index, patch: o.patch })}
              />
            </section>

            <section className="paso">
              <h3><span className="paso-num">5</span> Quitar ruido de fondo (compuerta)</h3>
              <p className="ayuda">
                Calla el micrófono cuando no suena nada. Útil en tambores; en voces suaves puede cortar palabras.
              </p>
              <Opciones
                opciones={NIVELES_COMPUERTA}
                actual={nivelActual(NIVELES_COMPUERTA, ch.gate)}
                onElegir={(o) => onAction({ type: 'channel:gate', index: ch.index, patch: o.patch })}
              />
            </section>
          </div>

          {fxList.length > 0 && (
            <section className="paso">
              <h3><span className="paso-num">6</span> Efectos de la consola (Reverb, Delay...)</h3>
              <p className="ayuda">
                Subí cuánto de este canal querés mandar a cada efecto interno de la consola. En 0% queda seco (sin efecto).
              </p>
              <div className="grilla-tono">
                {fxList.map((fx, idx) => {
                  const val = ch.fxSends?.[idx] ?? 0;
                  return (
                    <Deslizador
                      key={fx.id}
                      etiqueta={fx.name}
                      valor={val}
                      texto={val <= 0.01 ? 'Sin efecto' : `${Math.round(val * 100)}%`}
                      onDoble={() => onAction({ type: 'channel:fxsend', index: ch.index, fxIndex: idx, value: 0 })}
                      onChange={(v) => onAction({ type: 'channel:fxsend', index: ch.index, fxIndex: idx, value: v })}
                    />
                  );
                })}
              </div>
            </section>
          )}

          <button className="btn btn-avanzado" onClick={() => setAvanzado(!avanzado)}>
            {avanzado ? '▲ Ocultar ajustes avanzados' : '▼ Ajustes avanzados (para usuarios con experiencia)'}
          </button>

          {avanzado && (
            <div className="editor-grid">
              <div className="card">
                <div className="card-title">Entrada</div>
                <Deslizador
                  etiqueta="Frecuencia del corte de graves"
                  valor={ch.preamp.hpf}
                  texto={hpfToHz(ch.preamp.hpf)}
                  onChange={(v) => onAction({ type: 'channel:preamp', index: ch.index, patch: { hpf: v } })}
                />
                <label className="casilla">
                  <input
                    type="checkbox"
                    checked={!!ch.preamp.invert}
                    onChange={() => onAction({ type: 'channel:preamp', index: ch.index, patch: { invert: !ch.preamp.invert } })}
                  />
                  <span><b>Invertir fase</b></span>
                </label>
              </div>

              <div className="card">
                <div className="card-title">
                  Ecualizador: frecuencias
                  <label className="casilla casilla-linea">
                    <input
                      type="checkbox"
                      checked={!!ch.eq.on}
                      onChange={() => onAction({ type: 'channel:eq', index: ch.index, on: !ch.eq.on })}
                    />
                    <span>Activado</span>
                  </label>
                </div>
                {ch.eq.bands.map((b, idx) => (
                  <Deslizador
                    key={idx}
                    etiqueta={`${BANDAS[idx].nombre}: frecuencia`}
                    valor={b.f}
                    texto={eqFreqToHz(b.f)}
                    onChange={(v) => cambiarBanda(idx, { f: v })}
                  />
                ))}
              </div>

              <div className="card">
                <div className="card-title">Compresor</div>
                <Deslizador
                  etiqueta="Umbral"
                  valor={ch.dyn.thr}
                  texto={thrToDb(ch.dyn.thr)}
                  onChange={(v) => onAction({ type: 'channel:dyn', index: ch.index, patch: { on: true, thr: v } })}
                />
                <Deslizador
                  etiqueta="Proporción"
                  valor={ch.dyn.ratio}
                  texto={ratioToText(ch.dyn.ratio)}
                  onChange={(v) => onAction({ type: 'channel:dyn', index: ch.index, patch: { on: true, ratio: v } })}
                />
                <Deslizador
                  etiqueta="Ganancia de compensación"
                  valor={ch.dyn.mgain}
                  texto={`+${Math.round(ch.dyn.mgain * 24)} dB`}
                  onChange={(v) => onAction({ type: 'channel:dyn', index: ch.index, patch: { mgain: v } })}
                />
              </div>

              <div className="card">
                <div className="card-title">Compuerta</div>
                <Deslizador
                  etiqueta="Umbral de apertura"
                  valor={ch.gate.thr}
                  texto={thrToDb(ch.gate.thr)}
                  onChange={(v) => onAction({ type: 'channel:gate', index: ch.index, patch: { on: true, thr: v } })}
                />
                <Deslizador
                  etiqueta="Cuánto reduce"
                  valor={ch.gate.range}
                  texto={`-${Math.round(ch.gate.range * 60)} dB`}
                  onChange={(v) => onAction({ type: 'channel:gate', index: ch.index, patch: { range: v } })}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
