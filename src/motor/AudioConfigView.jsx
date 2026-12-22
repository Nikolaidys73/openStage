import React, { useEffect, useState } from 'react';

export default function AudioConfigView({ motor, children }) {
  const { estado, comando, disponible } = motor;
  const [tipos, setTipos] = useState([]);
  const [tipo, setTipo] = useState('');
  const [entrada, setEntrada] = useState('');
  const [salida, setSalida] = useState('');
  const [sampleRate, setSampleRate] = useState('');
  const [bloque, setBloque] = useState('');
  const [cargando, setCargando] = useState(false);

  const disp = estado?.dispositivo;

  const actualizarLista = async () => {
    setCargando(true);
    const lista = await comando('dispositivos');
    setCargando(false);
    if (Array.isArray(lista)) setTipos(lista);
  };

  useEffect(() => {
    if (disponible) actualizarLista();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disponible]);

  useEffect(() => {
    if (!disp) return;
    setTipo(disp.tipo || '');
    setEntrada(disp.nombreEntrada ?? disp.nombre ?? '');
    setSalida(disp.nombreSalida || disp.nombre || '');
    setSampleRate(disp.sampleRate ? String(disp.sampleRate) : '');
    setBloque(disp.bloque ? String(disp.bloque) : '');
  }, [disp?.tipo, disp?.nombre, disp?.nombreEntrada, disp?.nombreSalida, disp?.sampleRate, disp?.bloque]);

  if (!disponible) {
    return (
      <div className="pagina">
        {children}
        <div className="card">
          <div className="card-title">Motor de audio no encontrado</div>
          <p className="texto-suave">
            Falta compilar el motor nativo (carpeta <code>motor</code>). Las funciones de mezcla de la consola siguen
            funcionando.
          </p>
        </div>
      </div>
    );
  }

  const tipoActual = tipos.find((t) => t.tipo === tipo);
  const mismoDispositivo = tipoActual?.mismoDispositivo;

  const aplicar = async () => {
    await comando('dispositivo:configurar', {
      tipo,
      entrada: mismoDispositivo ? salida : entrada,
      salida,
      ...(sampleRate ? { sampleRate: Number(sampleRate) } : {}),
      ...(bloque ? { bloque: Number(bloque) } : {}),
    });
  };

  const bloqueMs = (b) => (disp?.sampleRate ? ` (${((b / disp.sampleRate) * 1000).toFixed(1)} ms)` : '');

  return (
    <div className="pagina">
      {children}
      <div className="card" style={{ maxWidth: 760 }}>
        <div className="card-header">
          <span className="card-title">Interfaz de audio (para Grabar y Plugins en vivo)</span>
          <button className="btn" onClick={actualizarLista} disabled={cargando}>
            {cargando ? 'Buscando...' : 'Actualizar lista'}
          </button>
        </div>
        <p className="ayuda">
          Elegí por dónde entra y sale el sonido de la computadora. Con la XR18 conectada por USB, elegí la XR18. Si
          no sabés qué poner en las otras opciones, dejalas como están.
        </p>

        <div className="formulario">
          <label>Tipo de conexión (driver)</label>
          <select className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((t) => (
              <option key={t.tipo} value={t.tipo}>
                {t.tipo === 'ASIO' ? 'ASIO (recomendado, menor demora)' : t.tipo}
              </option>
            ))}
          </select>

          <label>{mismoDispositivo ? 'Interfaz' : 'Salida'}</label>
          <select className="input" value={salida} onChange={(e) => setSalida(e.target.value)}>
            <option value="">(elegir)</option>
            {(tipoActual?.salidas || []).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          {!mismoDispositivo && (
            <>
              <label>Entrada</label>
              <select className="input" value={entrada} onChange={(e) => setEntrada(e.target.value)}>
                <option value="">(ninguna)</option>
                {(tipoActual?.entradas || []).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </>
          )}

          <label>Calidad (frecuencia de muestreo)</label>
          <select className="input" value={sampleRate} onChange={(e) => setSampleRate(e.target.value)}>
            {(disp?.tasas || []).map((t) => (
              <option key={t} value={t}>
                {t} Hz
              </option>
            ))}
          </select>

          <label>Demora / estabilidad (búfer)</label>
          <select className="input" value={bloque} onChange={(e) => setBloque(e.target.value)}>
            {(disp?.bloques || []).map((b) => (
              <option key={b} value={b}>
                {b} muestras{bloqueMs(b)}
              </option>
            ))}
          </select>
        </div>

        <div className="ayuda-chica">
          Si el sonido se corta o hace "clics", elegí un búfer más grande.
        </div>

        <div className="fila-botones">
          <button className="btn btn-primary" onClick={aplicar}>
            Usar esta interfaz
          </button>
          {disp?.tienePanel && (
            <button className="btn" onClick={() => comando('dispositivo:panel')}>
              Panel de control del driver
            </button>
          )}
        </div>
      </div>

      {disp?.conectado && (
        <div className="card" style={{ maxWidth: 760 }}>
          <div className="card-title">En uso ahora</div>
          <p>
            <b>{disp.nombre}</b> · {disp.tipo} · {disp.sampleRate} Hz · búfer {disp.bloque} · latencia{' '}
            {disp.latenciaMs} ms
          </p>
          <p className="texto-suave">
            {disp.entradas.length} entradas y {disp.salidas.length} salidas disponibles.
          </p>
        </div>
      )}

      <div className="card ayuda" style={{ maxWidth: 760 }}>
        <strong>Recomendado para la XR18</strong>
        <ul>
          <li>
            <b>Windows:</b> instalá el driver ASIO de Behringer para la XR18 y elegí el tipo <b>ASIO</b>. Así se ven las 18
            entradas y 18 salidas USB.
          </li>
          <li>
            <b>Mac:</b> elegí <b>CoreAudio</b> y la XR18 (no necesita driver).
          </li>
          <li>
            Para plugins en vivo usá búfer de <b>64 o 128</b>. Para grabar y mezclar, <b>256 o 512</b> es más estable.
          </li>
        </ul>
      </div>
    </div>
  );
}
