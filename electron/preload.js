const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xairAPI', {
  getState: () => ipcRenderer.invoke('xair:getState'),
  discover: () => ipcRenderer.invoke('xair:discover'),
  connect: (ip) => ipcRenderer.invoke('xair:connect', ip),
  connectSimulator: () => ipcRenderer.invoke('xair:connectSimulator'),
  disconnect: () => ipcRenderer.invoke('xair:disconnect'),
  action: (payload) => ipcRenderer.invoke('xair:action', payload),
  listScenes: () => ipcRenderer.invoke('scenes:list'),
  saveScene: (name) => ipcRenderer.invoke('scenes:save', name),
  deleteScene: (id) => ipcRenderer.invoke('scenes:delete', id),
  onState: (cb) => {
    const handler = (_, state) => cb(state);
    ipcRenderer.on('xair:state', handler);
    return () => ipcRenderer.removeListener('xair:state', handler);
  },
  onMeters: (cb) => {
    const handler = (_, meters) => cb(meters);
    ipcRenderer.on('xair:meters', handler);
    return () => ipcRenderer.removeListener('xair:meters', handler);
  },
});

contextBridge.exposeInMainWorld('motorAPI', {
  comando: (cmd, argumentos = {}) => ipcRenderer.invoke('motor:comando', cmd, argumentos),
  estadoInicial: () => ipcRenderer.invoke('motor:estado'),
  onEvento: (cb) => {
    const handler = (_, evento) => cb(evento);
    ipcRenderer.on('motor:evento', handler);
    return () => ipcRenderer.removeListener('motor:evento', handler);
  },
  elegirCarpeta: (titulo) => ipcRenderer.invoke('dialogo:carpeta', titulo),
  abrirArchivo: (tipo) => ipcRenderer.invoke('dialogo:abrir', tipo),
  guardarArchivo: (tipo, nombre) => ipcRenderer.invoke('dialogo:guardar', tipo, nombre),
  mostrarArchivo: (ruta) => ipcRenderer.invoke('sistema:mostrarArchivo', ruta),
});
