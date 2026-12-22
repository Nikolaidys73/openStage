import React, { useEffect, useRef, useState } from 'react';
import { CadenaPlugins, formatearTiempo, Medidor, SelectorPlugins } from './componentes';

function FormaOnda({ forma, inicio, duracion, total, color }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dibujar = () => {
      const ancho = canvas.clientWidth;
      const alto = canvas.clientHeight;
      const escala = window.devicePixelRatio || 1;
      canvas.width = ancho * escala;
      canvas.height = alto * escala;
      const ctx = canvas.getContext('2d');
      ctx.scale(escala, escala);
      ctx.clearRect(0, 0, ancho, alto);

      const x0 = (inicio / total) * ancho;
      const anchoPista = Math.max(2, (duracion / total) * ancho);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(x0, 2, anchoPista, alto - 4);

      if (!forma?.picos?.length) return;
      ctx.fillStyle = color;
      const medio = alto / 2;
      const puntos = forma.picos;
      for (let px = 0; px < anchoPista; px++) {
        const desde = Math.floor((px / anchoPista) * puntos.length);
        const hasta = Math.max(desde + 1, Math.floor(((px + 1) / anchoPista) * puntos.length));
        let maximo = 0;
        for (let i = desde; i < hasta && i < puntos.length; i++) maximo = Math.max(maximo, puntos[i]);
        const h = Math.max(1, Math.sqrt(maximo) * (alto / 2 - 3));
        ctx.fillRect(x0 + px, medio - h, 1, h * 2);
      }
    };

    dibujar();
    const observador = new ResizeObserver(dibujar);
    observador.observe(canvas);
    return () => observador.disconnect();
  }, [forma, inicio, duracion, total, color]);

  return <canvas ref={canvasRef} className="forma-onda" />;
}

function nombreEntrada(i, nombresCanales) {
  return nombresCanales[i] ? `Entrada ${i + 1} · ${nombresCanales[i]}` : `Entrada ${i + 1}`;
}

function nombreSalidas(i, total) {
  const base = `Salidas ${i + 1} y ${i + 2}`;
  if (total >= 18 && i === 16) return `${base} (llega al canal AUX 17/18 de la consola)`;
  if (i === 0) return `${base} (las primeras de la interfaz)`;
  return base;
}

function ModalNuevaPista({ entradas, nombresCanales, usadas, onCrear, onCerrar }) {
  const primeraLibre = entradas.findIndex((_, i) => !usadas.includes(i));
  const [entrada, setEntrada] = useState(Math.max(0, primeraLibre));
  const [nombre, setNombre] = useState('');
  const sugerido = nombresCanales[entrada] || `Entrada ${entrada + 1}`;

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal">
        <h2>Agregar una pista para grabar</h2>
        <label className="campo">
          <span>1. ¿De dónde viene el sonido?</span>
          <select className="input" value={entrada} onChange={(e) => setEntrada(Number(e.target.value))}>
            {entradas.map((_, i) => (
              <option key={i} value={i}>
                {nombreEntrada(i, nombresCanales)}
                {usadas.includes(i) ? ' (ya tiene una pista lista)' : ''}
              </option>
            ))}
          </select>
          <small className="ayuda-chica">
            Con la XR18 por USB, la entrada 1 es el canal 1 de la consola, la 2 es el canal 2, y así.
          </small>
        </label>
        <label className="campo">
          <span>2. ¿Qué vas a grabar? (nombre de la pista)</span>
          <input
            className="input"
            autoFocus
            placeholder={sugerido}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onCrear(entrada, nombre || sugerido)}
          />
        </label>
        <div className="modal-acciones">
          <button className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={() => onCrear(entrada, nombre || sugerido)}>
            Agregar pista
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalNuevoProyecto({ onCrear, onCerrar }) {
  const [nombre, setNombre] = useState('');
  const crear = (elegirCarpeta) => onCrear(nombre.trim() || 'Proyecto', elegirCarpeta);

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal">
        <h2>Nuevo proyecto de grabación</h2>
        <p className="ayuda">
          Un proyecto guarda todas las pistas de una misma canción o show. Se guarda solo en
          Documentos / OpenStage / Sesiones.
        </p>
        <label className="campo">
          <span>Nombre (por ejemplo: "Ensayo sábado" o "Canción 1")</span>
          <input
            className="input"
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && crear(false)}
          />
        </label>
        <div className="modal-acciones">
          <button className="btn" onClick={() => crear(true)}>
            Guardar en otra carpeta...
          </button>
          <button className="btn btn-primary" onClick={() => crear(false)}>
            Crear proyecto
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GrabadorView({ motor, nombresCanales, onIrAudio }) {
  const { estado, medidores, plugins, formas, exportacion, comando } = motor;
  const [pistaElegida, setPistaElegida] = useState(null);
  const [modal, setModal] = useState(null);
  const [verGuia, setVerGuia] = useState(() => localStorage.getItem('xair-facil-guia-grabador') !== 'oculta');

  if (!estado) return <div className="vacio">Iniciando motor de audio...</div>;

  const disp = estado.dispositivo;
  const entradas = disp.entradas || [];
  const salidas = disp.salidas || [];
  const grabando = medidores.grabando ?? estado.grabando;
  const reproduciendo = medidores.reproduciendo ?? estado.reproduciendo;
  const posicion = medidores.posicion || 0;
  const total = Math.max(estado.sesion.duracion, posicion, 30) * 1.05;
  const listas = estado.pistas.filter((p) => p.armada && !p.tieneAudio);
  const conAudio = estado.pistas.filter((p) => p.tieneAudio);
  const picoPista = (id) => medidores.pistas?.find((p) => p.id === id)?.pico || 0;

  const ocultarGuia = () => {
    setVerGuia(false);
    localStorage.setItem('xair-facil-guia-grabador', 'oculta');
  };

  const nuevoProyecto = async (nombre, elegirCarpeta) => {
    let carpeta = '';
    if (elegirCarpeta) {
      carpeta = await window.motorAPI.elegirCarpeta('Elegí dónde guardar el proyecto');
      if (!carpeta) return;
    }
    setModal(null);
    await comando('sesion:nueva', { carpeta, nombre });
  };

  const abrirSesion = async () => {
    const archivos = await window.motorAPI.abrirArchivo('sesion');
    if (archivos?.[0]) await comando('sesion:abrir', { archivo: archivos[0] });
  };

  const importar = async () => {
    const archivos = await window.motorAPI.abrirArchivo('audio');
    if (archivos?.length) await comando('sesion:importar', { archivos });
  };

  const exportar = async () => {
    const archivo = await window.motorAPI.guardarArchivo('mezcla', `${estado.sesion.nombre || 'Mezcla'}.wav`);
    if (archivo) await comando('exportar', { archivo });
  };

  const crearPista = async (entrada, nombre) => {
    setModal(null);
    await comando('pistas:nueva', { entrada, nombre });
  };

  const grabarTodas = () =>
    comando('pistas:todasLasEntradas', {
      nombres: entradas.map((_, i) => nombresCanales[i] || `Entrada ${i + 1}`),
    });

  const irA = (e) => {
    if (grabando) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const segundos = ((e.clientX - rect.left) / rect.width) * total;
    comando('transporte:ir', { segundos });
  };

  const elegirPlugin = async (plugin) => {
    const pista = pistaElegida;
    setPistaElegida(null);
    await comando('cadena:agregar', { tipo: 'pista', pista, plugin: plugin.id });
  };

  const regrabar = (p) => {
    if (window.confirm(`¿Borrar lo grabado en «${p.nombre}» y dejarla lista para grabar de nuevo?`)) {
      comando('pista:regrabar', { pista: p.id });
    }
  };

  const eliminar = (p) => {
    if (!p.tieneAudio || window.confirm(`¿Eliminar la pista «${p.nombre}»? El archivo de audio queda en la carpeta del proyecto.`)) {
      comando('pista:eliminar', { pista: p.id });
    }
  };

  const pistaParaSelector = estado.pistas.find((p) => p.id === pistaElegida);
  const usadas = listas.map((p) => p.entrada);

  let mensajeEstado;
  if (grabando) {
    mensajeEstado = `Grabando ${listas.map((p) => `«${p.nombre}»`).join(', ')}. Tocá DETENER cuando termines.`;
  } else if (listas.length) {
    mensajeEstado = `Listas para grabar: ${listas.map((p) => `«${p.nombre}»`).join(', ')}.`;
    if (conAudio.length) mensajeEstado += ` Mientras grabás vas a escuchar las ${conAudio.length} pistas ya grabadas.`;
  } else {
    mensajeEstado = 'No hay pistas listas para grabar. Tocá «+ Agregar pista» abajo.';
  }

  return (
    <div className="pagina">
      <div className="card barra-motor">
        <div>
          <div className="card-title">Proyecto: {estado.sesion.nombre || 'sin nombre (se crea solo al grabar)'}</div>
          <div className="texto-suave">{estado.sesion.carpeta || 'Se guarda en Documentos / OpenStage / Sesiones'}</div>
        </div>
        <div className="fila-botones">
          <button className="btn" onClick={() => setModal({ tipo: 'proyecto' })}>
            Nuevo proyecto
          </button>
          <button className="btn" onClick={abrirSesion}>
            Abrir proyecto
          </button>
          <button className="btn" onClick={() => comando('sesion:guardar')}>
            Guardar
          </button>
          <button className="btn btn-primary" disabled={exportacion !== null || !conAudio.length} onClick={exportar}>
            {exportacion !== null ? `Exportando ${exportacion}%` : 'Exportar canción (WAV)'}
          </button>
          {estado.sesion.carpeta && (
            <button
              className="btn"
              onClick={() => window.motorAPI.mostrarArchivo(estado.sesion.carpeta + '/sesion.openstage')}
            >
              Abrir carpeta
            </button>
          )}
          {!verGuia && (
            <button className="btn" onClick={() => setVerGuia(true)}>
              ¿Cómo se graba?
            </button>
          )}
        </div>
      </div>

      {!disp.conectado && (
        <div className="card aviso-grande">
          <p>Para grabar, primero elegí tu interfaz de audio (por ejemplo, la XR18 conectada por USB).</p>
          <button className="btn btn-primary" onClick={onIrAudio}>
            Elegir interfaz de audio
          </button>
        </div>
      )}

      {verGuia && (
        <div className="card guia">
          <div className="card-header">
            <span className="card-title">Cómo grabar en 3 pasos</span>
            <button className="btn btn-chico" onClick={ocultarGuia}>
              Entendido, ocultar
            </button>
          </div>
          <ol className="guia-pasos">
            <li>
              <b>Agregá una pista</b> por cada cosa que quieras grabar con «+ Agregar pista», y elegí de qué entrada
              viene. Si querés grabar todo el show, usá «Grabar todas las entradas».
            </li>
            <li>
              <b>Apretá ● GRABAR.</b> Graban las pistas con el botón REC en rojo.
            </li>
            <li>
              <b>Apretá ■ DETENER.</b> Lo grabado queda en esa misma pista y se guarda solo.
            </li>
          </ol>
          <p className="ayuda">
            <b>¿Querés sumar algo sobre lo que ya grabaste?</b> (otra guitarra, coros, un solo...) Agregá una pista
            nueva y grabá otra vez: mientras grabás vas a escuchar lo anterior, y lo nuevo queda sincronizado. Se
            graba desde donde está la línea blanca; al detener, la línea vuelve a donde empezaste. Hacé clic sobre las
            pistas para moverla.
          </p>
        </div>
      )}

      <div className={`card transporte ${grabando ? 'transporte-grabando' : ''}`}>
        <button
          className={`btn-transporte grabar ${grabando ? 'activo' : ''}`}
          onClick={() => comando(grabando ? 'transporte:detener' : 'transporte:grabar')}
          title={listas.length ? 'Empezar a grabar' : 'Primero agregá una pista'}
        >
          ● {grabando ? 'GRABANDO' : 'GRABAR'}
        </button>
        <button
          className={`btn-transporte ${reproduciendo && !grabando ? 'activo' : ''}`}
          onClick={() => comando('transporte:reproducir')}
          disabled={grabando}
          title="Escuchar lo grabado"
        >
          ▶ Escuchar
        </button>
        <button className="btn-transporte" onClick={() => comando('transporte:detener')} title="Parar">
          ■ Detener
        </button>
        <button
          className="btn-transporte"
          onClick={() => comando('transporte:ir', { segundos: 0 })}
          disabled={grabando}
          title="Volver al principio"
        >
          ⏮ Principio
        </button>
        <div className="reloj">
          {formatearTiempo(posicion)} <span>/ {formatearTiempo(estado.sesion.duracion)}</span>
        </div>
        <div className={`estado-grabador ${grabando ? 'rojo' : listas.length ? '' : 'apagado'}`}>{mensajeEstado}</div>
      </div>

      <div className="card pistas">
        <div className="card-header">
          <span className="card-title">Pistas</span>
          <div className="fila-botones">
            <button
              className="btn btn-primary"
              disabled={grabando || !entradas.length}
              onClick={() => setModal({ tipo: 'pista' })}
            >
              + Agregar pista
            </button>
            <button
              className="btn"
              disabled={grabando || !entradas.length}
              onClick={grabarTodas}
              title={`Crea una pista lista para grabar por cada entrada (${entradas.length})`}
            >
              Grabar todas las entradas
            </button>
            <button className="btn" disabled={grabando} onClick={importar} title="Traer un archivo WAV, MP3, etc. al proyecto">
              Agregar archivo de audio
            </button>
          </div>
        </div>

        {estado.pistas.length === 0 && (
          <div className="vacio vacio-grande">
            Todavía no hay pistas.
            <br />
            Tocá <b>«+ Agregar pista»</b> para grabar un instrumento o voz, o <b>«Grabar todas las entradas»</b> para
            grabar el show completo.
          </div>
        )}

        {estado.pistas.map((p) => {
          const grabandoEsta = grabando && p.grabandoAhora;
          return (
            <div key={p.id} className={`pista ${grabandoEsta ? 'pista-grabando' : ''}`}>
              <div className="pista-controles">
                <div className="pista-titulo">
                  {!p.tieneAudio ? (
                    <button
                      className={`rec-btn ${p.armada ? 'armada' : ''}`}
                      disabled={grabando}
                      onClick={() => comando('pista:armar', { pista: p.id, valor: !p.armada })}
                      title={p.armada ? 'Esta pista va a grabar. Tocá para que no grabe.' : 'Tocá para que esta pista grabe'}
                    >
                      REC
                    </button>
                  ) : (
                    <span className="etiqueta-grabada" title="Esta pista ya tiene audio">✓</span>
                  )}
                  <input
                    className="strip-name pista-nombre"
                    value={p.nombre}
                    onChange={(e) => comando('pista:nombre', { pista: p.id, valor: e.target.value })}
                    title="Nombre de la pista"
                  />
                  <button className="ranura-btn quitar" title="Eliminar pista" disabled={grabandoEsta} onClick={() => eliminar(p)}>
                    ✕
                  </button>
                </div>

                {!p.tieneAudio ? (
                  <>
                    <select
                      className="input mini-select"
                      value={p.entrada}
                      disabled={grabando}
                      onChange={(e) => comando('pista:entrada', { pista: p.id, valor: Number(e.target.value) })}
                      title="De dónde viene el sonido que se graba en esta pista"
                    >
                      {entradas.map((_, i) => (
                        <option key={i} value={i}>
                          Graba desde: {nombreEntrada(i, nombresCanales)}
                        </option>
                      ))}
                      {p.entrada >= entradas.length && <option value={p.entrada}>Entrada {p.entrada + 1} (no disponible)</option>}
                    </select>
                    <div className="texto-suave">Nivel que está llegando:</div>
                    <Medidor valor={medidores.entradas[p.entrada] || 0} alto={8} />
                  </>
                ) : (
                  <>
                    <div className="fila-botones">
                      <button
                        className={`mini-toggle ${p.mute ? 'mute' : ''}`}
                        onClick={() => comando('pista:mute', { pista: p.id, valor: !p.mute })}
                        title="Silenciar esta pista"
                      >
                        {p.mute ? 'Silenciada' : 'Silenciar'}
                      </button>
                      <button
                        className={`mini-toggle ${p.solo ? 'solo' : ''}`}
                        onClick={() => comando('pista:solo', { pista: p.id, valor: !p.solo })}
                        title="Escuchar solo esta pista"
                      >
                        Solo
                      </button>
                      <button className="mini-toggle" disabled={grabando} onClick={() => regrabar(p)} title="Borrar y grabar de nuevo">
                        Volver a grabar
                      </button>
                    </div>
                    <div className="control-label">
                      <span>Volumen</span>
                      <strong>{p.volumenDb <= -60 ? '-∞' : p.volumenDb.toFixed(1)} dB</strong>
                    </div>
                    <input
                      type="range"
                      className="h-slider"
                      min="-60"
                      max="12"
                      step="0.5"
                      value={p.volumenDb}
                      title="Doble clic = volumen normal"
                      onDoubleClick={() => comando('pista:volumen', { pista: p.id, valor: 0 })}
                      onChange={(e) => comando('pista:volumen', { pista: p.id, valor: Number(e.target.value) })}
                    />
                    <input
                      type="range"
                      className="pan-slider"
                      min="0"
                      max="1"
                      step="0.01"
                      value={p.pan}
                      title="Izquierda / derecha (doble clic para centrar)"
                      onDoubleClick={() => comando('pista:pan', { pista: p.id, valor: 0.5 })}
                      onChange={(e) => comando('pista:pan', { pista: p.id, valor: Number(e.target.value) })}
                    />
                    <Medidor valor={picoPista(p.id)} alto={5} />
                    <CadenaPlugins
                      compacta
                      plugins={p.plugins}
                      destino={{ tipo: 'pista', pista: p.id }}
                      comando={comando}
                      onAgregar={() => setPistaElegida(p.id)}
                    />
                  </>
                )}
              </div>

              <div className="pista-linea" onClick={irA}>
                {p.tieneAudio ? (
                  <FormaOnda
                    forma={formas[p.id]}
                    inicio={p.inicio}
                    duracion={p.duracion}
                    total={total}
                    color={p.mute ? '#475569' : '#38bdf8'}
                  />
                ) : grabandoEsta ? (
                  <div
                    className="bloque-grabando"
                    style={{
                      left: `${(estado.inicioGrabacion / total) * 100}%`,
                      width: `${(Math.max(0, posicion - estado.inicioGrabacion) / total) * 100}%`,
                    }}
                  >
                    <span>● grabando</span>
                  </div>
                ) : (
                  <div className="pista-vacia-texto">
                    {p.armada
                      ? 'Lista para grabar: apretá ● GRABAR arriba'
                      : 'Pista vacía: encendé REC (a la izquierda) para que grabe'}
                  </div>
                )}
                <div className="cursor-reproduccion" style={{ left: `${(posicion / total) * 100}%` }} />
              </div>
            </div>
          );
        })}

        <div className="pista master-pista">
          <div className="pista-controles">
            <div className="card-title">Volumen de escucha</div>
            <div className="control-label">
              <span>Volumen general de lo grabado</span>
              <strong>{estado.master.volumenDb <= -60 ? '-∞' : estado.master.volumenDb.toFixed(1)} dB</strong>
            </div>
            <input
              type="range"
              className="h-slider"
              min="-60"
              max="12"
              step="0.5"
              value={estado.master.volumenDb}
              onDoubleClick={() => comando('master:volumen', { valor: 0 })}
              onChange={(e) => comando('master:volumen', { valor: Number(e.target.value) })}
            />
            <label className="campo">
              <span>Se escucha por:</span>
              <select
                className="input"
                value={estado.master.salida}
                onChange={(e) => comando('master:salida', { valor: Number(e.target.value) })}
              >
                {salidas.slice(0, Math.max(1, salidas.length - 1)).map((_, i) => (
                  <option key={i} value={i}>
                    {nombreSalidas(i, salidas.length)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="master-medidores">
            <Medidor valor={medidores.master?.[0] || 0} alto={10} />
            <Medidor valor={medidores.master?.[1] || 0} alto={10} />
            {salidas.length >= 18 && estado.master.salida === 16 && (
              <div className="ayuda-chica">
                Para escuchar lo grabado en los parlantes o monitores, subí el canal <b>AUX 17/18</b> en la pestaña
                Mezcla y elegí "USB" como su entrada en la consola.
              </div>
            )}
          </div>
        </div>
      </div>

      {modal?.tipo === 'pista' && (
        <ModalNuevaPista
          entradas={entradas}
          nombresCanales={nombresCanales}
          usadas={usadas}
          onCrear={crearPista}
          onCerrar={() => setModal(null)}
        />
      )}
      {modal?.tipo === 'proyecto' && <ModalNuevoProyecto onCrear={nuevoProyecto} onCerrar={() => setModal(null)} />}

      {pistaParaSelector && (
        <SelectorPlugins
          plugins={plugins}
          titulo={pistaParaSelector.nombre}
          onElegir={elegirPlugin}
          onCerrar={() => setPistaElegida(null)}
        />
      )}
    </div>
  );
}
