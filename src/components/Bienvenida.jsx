import React, { useState } from 'react';
import { LogoMarca } from './Logo';

export function useConexion() {
  const [buscando, setBuscando] = useState(false);
  const [encontradas, setEncontradas] = useState(null);
  const [ip, setIp] = useState(() => localStorage.getItem('xair-facil-ip') || '192.168.1.1');

  const conectar = (destino) => {
    localStorage.setItem('xair-facil-ip', destino);
    setIp(destino);
    window.xairAPI.connect(destino);
  };

  const buscar = async () => {
    setBuscando(true);
    const lista = await window.xairAPI.discover();
    setEncontradas(lista);
    setBuscando(false);
    if (lista.length === 1) conectar(lista[0].ip);
  };

  return { buscando, encontradas, ip, setIp, conectar, buscar };
}

export function PanelConexion({ conexion, compacto = false }) {
  const { buscando, encontradas, ip, setIp, conectar, buscar } = conexion;

  return (
    <div className="panel-conexion">
      <button className="btn btn-primary btn-grande" onClick={buscar} disabled={buscando}>
        {buscando ? 'Buscando...' : 'Buscar mi consola'}
      </button>

      {encontradas && encontradas.length > 1 && (
        <div className="lista-consolas">
          {encontradas.map((m) => (
            <button key={m.ip} className="btn consola-encontrada" onClick={() => conectar(m.ip)}>
              Conectar a <b>{m.name}</b> ({m.model}) · {m.ip}
            </button>
          ))}
        </div>
      )}

      {encontradas && encontradas.length === 0 && (
        <div className="aviso-suave">
          No encontramos ninguna consola. Revisá que la computadora esté conectada a la misma red (Wi-Fi o cable)
          que la consola y volvé a buscar.
        </div>
      )}

      <details className="detalle-ip" open={compacto || undefined}>
        <summary>Conectar escribiendo la dirección IP</summary>
        <div className="fila-botones">
          <input
            className="input"
            style={{ width: 150 }}
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && conectar(ip)}
            placeholder="192.168.1.1"
          />
          <button className="btn" onClick={() => conectar(ip)}>
            Conectar
          </button>
        </div>
        <small className="ayuda-chica">
          Si te conectás al Wi-Fi propio de la XR18, la dirección es 192.168.1.1.
        </small>
      </details>
    </div>
  );
}

export default function Bienvenida({ conexion, onIrGrabar }) {
  return (
    <div className="bienvenida">
      <div className="bienvenida-caja">
        <LogoMarca size={64} />
        <div className="bienvenida-etiqueta">OpenStage · XR18 / X18 / MR18</div>
        <h1>Conectá tu consola</h1>
        <ol className="guia-pasos">
          <li>Encendé la consola XR18 / X18 / MR18.</li>
          <li>
            Conectá esta computadora a la <b>misma red</b> que la consola: a su Wi-Fi (se llama algo como
            "XR18-...") o al mismo router por cable.
          </li>
          <li>Tocá el botón de abajo.</li>
        </ol>

        <PanelConexion conexion={conexion} />

        <div className="bienvenida-alternativas">
          <button className="btn" onClick={() => window.xairAPI.connectSimulator()}>
            Probar sin consola (modo demostración)
          </button>
          <button className="btn" onClick={onIrGrabar}>
            Solo quiero grabar
          </button>
        </div>
      </div>
    </div>
  );
}
