import { useCallback, useEffect, useRef, useState } from 'react';

const medidoresVacios = { entradas: [], salidas: [], pistas: [], master: [0, 0], posicion: 0, cpu: 0 };

export function useMotor() {
  const [disponible, setDisponible] = useState(true);
  const [estado, setEstado] = useState(null);
  const [medidores, setMedidores] = useState(medidoresVacios);
  const [plugins, setPlugins] = useState([]);
  const [escaneo, setEscaneo] = useState(null);
  const [exportacion, setExportacion] = useState(null);
  const [formas, setFormas] = useState({});
  const [avisos, setAvisos] = useState([]);
  const idAviso = useRef(1);

  const avisar = useCallback((mensaje, tipo = 'error') => {
    const id = idAviso.current++;
    setAvisos((a) => [...a, { id, mensaje, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 7000);
  }, []);

  const comando = useCallback(
    async (cmd, argumentos = {}) => {
      const r = await window.motorAPI.comando(cmd, argumentos);
      if (!r.ok) {
        avisar(r.error);
        return null;
      }
      return r.resultado ?? true;
    },
    [avisar]
  );

  const recargarPlugins = useCallback(async () => {
    const lista = await comando('plugins:listar');
    if (Array.isArray(lista)) setPlugins(lista);
  }, [comando]);

  useEffect(() => {
    window.motorAPI.estadoInicial().then((r) => {
      setDisponible(r.disponible);
      if (r.estado) setEstado(r.estado);
      if (r.disponible) {
        comando('estado').then((e) => e && e !== true && setEstado(e));
        recargarPlugins();
        comando('pista:formas');
      }
    });

    return window.motorAPI.onEvento((ev) => {
      switch (ev.evt) {
        case 'estado':
          setEstado(ev.estado);
          break;
        case 'medidores':
          setMedidores(ev);
          break;
        case 'listo':
          setDisponible(true);
          if (ev.error) avisar('Interfaz de audio: ' + ev.error);
          recargarPlugins();
          break;
        case 'escaneo':
          setEscaneo(ev);
          break;
        case 'escaneoFin':
          setEscaneo(null);
          recargarPlugins();
          avisar(
            `Se encontraron ${ev.total} plugins.` +
              (ev.fallidos.length ? ` No se pudieron abrir: ${ev.fallidos.join(', ')}.` : ''),
            'ok'
          );
          break;
        case 'forma':
          setFormas((f) => ({ ...f, [ev.id]: { picos: ev.picos, pps: ev.puntosPorSegundo } }));
          break;
        case 'exportando':
          setExportacion(ev.porcentaje);
          break;
        case 'exportacionFin':
          setExportacion(null);
          if (ev.ok) {
            avisar('Mezcla exportada: ' + ev.archivo, 'ok');
            window.motorAPI.mostrarArchivo(ev.archivo);
          } else {
            avisar(ev.error);
          }
          break;
        case 'aviso':
          avisar(ev.mensaje);
          break;
        case 'caido':
          avisar('El motor de audio se cerró inesperadamente (posiblemente por un plugin). Reiniciando...');
          break;
        case 'noDisponible':
          setDisponible(false);
          break;
        default:
          break;
      }
    });
  }, [comando, recargarPlugins, avisar]);

  return {
    disponible,
    estado,
    medidores,
    plugins,
    escaneo,
    exportacion,
    formas,
    avisos,
    comando,
    avisar,
  };
}
