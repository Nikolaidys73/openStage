import React, { useState } from 'react';
import { CadenaPlugins, Medidor, SelectorPlugins } from './componentes';

export default function RackVivoView({ motor, nombresCanales, onIrAudio }) {
  const { estado, medidores, plugins, escaneo, comando } = motor;
  const [canalElegido, setCanalElegido] = useState(null);
  const [verAyuda, setVerAyuda] = useState(() => !estado?.vivos?.some((c) => c.plugins.length));

  if (!estado) return <div className="vacio">Iniciando motor de audio...</div>;

  const disp = estado.dispositivo;

  const guardarRack = async () => {
    const archivo = await window.motorAPI.guardarArchivo('rack', 'Mi rack.openstagerack');
    if (archivo && (await comando('rack:guardar', { archivo }))) motor.avisar('Rack guardado.', 'ok');
  };

  const cargarRack = async () => {
    const archivos = await window.motorAPI.abrirArchivo('rack');
    if (archivos?.[0]) await comando('rack:cargar', { archivo: archivos[0] });
  };

  const elegirPlugin = async (plugin) => {
    const indice = canalElegido;
    setCanalElegido(null);
    await comando('cadena:agregar', { tipo: 'vivo', indice, plugin: plugin.id });
  };

  return (
    <div className="pagina">
      <div className="card barra-motor">
        <div>
          <div className="card-title">Plugins en vivo</div>
          <div className="texto-suave">
            {disp.conectado
              ? `${disp.nombre} · ${disp.tipo} · ${disp.sampleRate} Hz · búfer ${disp.bloque} · latencia ${disp.latenciaMs} ms · CPU ${medidores.cpu}%`
              : 'No hay interfaz de audio abierta.'}
          </div>
        </div>
        <div className="fila-botones">
          <button
            className={`toggle-btn ${estado.vivoGeneral ? 'on' : ''}`}
            onClick={() => comando('vivo:general', { valor: !estado.vivoGeneral })}
            title="Prende o apaga todos los plugins en vivo de una vez"
          >
            Plugins en vivo: {estado.vivoGeneral ? 'ENCENDIDOS' : 'APAGADOS'}
          </button>
          <button className="btn" disabled={!!escaneo} onClick={() => comando('plugins:escanear')}>
            {escaneo
              ? `Buscando ${escaneo.actual}/${escaneo.total}: ${escaneo.nombre}`
              : `Buscar plugins instalados (${plugins.length})`}
          </button>
          <button className="btn" onClick={guardarRack} title="Guardar en un archivo qué plugins tiene cada canal">
            Guardar configuración
          </button>
          <button className="btn" onClick={cargarRack}>
            Cargar configuración
          </button>
          <button className="btn" onClick={() => setVerAyuda(!verAyuda)}>
            {verAyuda ? 'Ocultar ayuda' : '¿Cómo funciona?'}
          </button>
        </div>
      </div>

      {verAyuda && (
        <div className="card ayuda">
          <strong>¿Para qué sirve?</strong>
          <p>
            Para usar en vivo los efectos que ya tenés instalados en la computadora (los mismos que usás en Cubase, FL
            Studio, etc.): un afinador de voz, una reverb especial, un compresor de marca... sobre los canales de la
            consola.
          </p>
          <strong>Cómo se usa</strong>
          <ol>
            <li>
              Tocá <b>«Buscar plugins instalados»</b> (solo la primera vez, o cuando instales plugins nuevos).
            </li>
            <li>
              Conectá la XR18 por USB y en <em>Configuración</em> elegí el tipo <b>ASIO</b> con el driver de la XR18,
              con un búfer de 64 o 128 para poca demora.
            </li>
            <li>
              En el canal que quieras, tocá <b>«+ Agregar plugin»</b> y elegilo de la lista. Se abre su ventana para
              ajustarlo.
            </li>
            <li>
              La señal de cada micrófono viaja por USB a la PC (canal 1 → entrada 1 de la PC, etc.), pasa por los
              plugins de su canal acá abajo y vuelve a la consola por la misma salida USB (salida 1, 2...).
            </li>
            <li>
              En la XR18 (pestaña Ruteo / Entradas), poné como fuente de cada canal procesado su <b>retorno USB</b> del
              mismo número. Los canales sin plugins pueden quedar con su entrada normal.
            </li>
            <li>Para volver a abrir la ventana de un plugin, hacé clic en su nombre.</li>
          </ol>
        </div>
      )}

      {!disp.conectado && (
        <div className="card">
          <p>Primero elegí la interfaz de audio (la XR18 conectada por USB o la placa de sonido de la PC).</p>
          <button className="btn btn-primary" onClick={onIrAudio}>
            Elegir interfaz de audio
          </button>
        </div>
      )}

      <div className="grilla-canales">
        {estado.vivos.map((canal) => {
          const nombre = nombresCanales[canal.indice];
          return (
            <div key={canal.indice} className={`card canal-vivo ${canal.activo ? 'activo' : ''}`}>
              <div className="card-header">
                <div>
                  <div className="card-title">Canal {canal.indice + 1}</div>
                  {nombre && <div className="texto-suave">{nombre}</div>}
                </div>
                <button
                  className={`toggle-btn ${canal.activo ? 'on' : ''}`}
                  onClick={() => comando('vivo:activo', { indice: canal.indice, valor: !canal.activo })}
                  title="Si está apagado, este canal no pasa por los plugins ni devuelve audio a la consola"
                >
                  {canal.activo ? 'CON PLUGINS' : 'SIN PLUGINS'}
                </button>
              </div>
              <div className="fila-medidor">
                <span>Entra</span>
                <Medidor valor={medidores.entradas[canal.indice] || 0} />
              </div>
              <div className="fila-medidor">
                <span>Sale</span>
                <Medidor valor={medidores.salidas[canal.indice] || 0} />
              </div>
              {canal.latenciaMs > 0 && (
                <div className="texto-suave">Demora extra de los plugins: {canal.latenciaMs} ms</div>
              )}
              <CadenaPlugins
                plugins={canal.plugins}
                destino={{ tipo: 'vivo', indice: canal.indice }}
                comando={comando}
                onAgregar={() => setCanalElegido(canal.indice)}
              />
            </div>
          );
        })}
      </div>

      {canalElegido !== null && (
        <SelectorPlugins
          plugins={plugins}
          titulo={`Canal ${canalElegido + 1}`}
          onElegir={elegirPlugin}
          onCerrar={() => setCanalElegido(null)}
        />
      )}
    </div>
  );
}
