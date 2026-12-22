const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { XAirClient } = require('./xairClient');
const { MotorAudio } = require('./motorAudio');

let mainWindow = null;
const xair = new XAirClient();
const motor = new MotorAudio(app);

function getScenesFile() {
  return path.join(app.getPath('userData'), 'openstage-scenes.json');
}

function readScenes() {
  try {
    const file = getScenesFile();
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

function writeScenes(scenes) {
  const file = getScenesFile();
  fs.writeFileSync(file, JSON.stringify(scenes, null, 2), 'utf8');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#06080d',
    title: 'OpenStage — Controlador en Español',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

xair.on('state', (state) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('xair:state', state);
  }
});

xair.on('meters', (meters) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('xair:meters', meters);
  }
});

ipcMain.handle('xair:getState', () => xair.getState());
ipcMain.handle('xair:discover', () => xair.discover());
ipcMain.handle('xair:connect', (_, ip) => xair.connect(ip));
ipcMain.handle('xair:connectSimulator', () => xair.connectSimulator());
ipcMain.handle('xair:disconnect', () => xair.disconnect());
ipcMain.handle('xair:action', (_, payload) => xair.applyAction(payload));

ipcMain.handle('scenes:list', () => readScenes());
ipcMain.handle('scenes:save', (_, name) => {
  const scenes = readScenes();
  const state = xair.getState();
  const newScene = {
    id: String(Date.now()),
    name: String(name || 'Escena sin nombre').trim(),
    createdAt: new Date().toLocaleString('es-ES'),
    snapshot: {
      channels: state.channels,
      aux: state.aux,
      buses: state.buses,
      main: state.main,
    },
  };
  scenes.unshift(newScene);
  writeScenes(scenes);
  return scenes;
});
ipcMain.handle('scenes:delete', (_, id) => {
  const scenes = readScenes().filter((s) => s.id !== id);
  writeScenes(scenes);
  return scenes;
});

motor.on('evento', (evento) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('motor:evento', evento);
  }
});

ipcMain.handle('motor:comando', async (_, cmd, argumentos) => {
  try {
    return { ok: true, resultado: await motor.comando(cmd, argumentos) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('motor:estado', () => ({
  disponible: motor.disponible(),
  estado: motor.ultimoEstado,
}));

const FILTRO_SESION = { name: 'Sesión OpenStage', extensions: ['openstage'] };
const FILTRO_RACK = { name: 'Rack de plugins', extensions: ['openstagerack'] };
const FILTRO_AUDIO = { name: 'Audio', extensions: ['wav', 'aif', 'aiff', 'flac', 'mp3', 'ogg'] };

ipcMain.handle('dialogo:carpeta', async (_, titulo) => {
  const r = await dialog.showOpenDialog(mainWindow, {
    title: titulo,
    defaultPath: app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('dialogo:abrir', async (_, tipo) => {
  const filtros = { sesion: [FILTRO_SESION], rack: [FILTRO_RACK], audio: [FILTRO_AUDIO] };
  const r = await dialog.showOpenDialog(mainWindow, {
    defaultPath: app.getPath('documents'),
    filters: filtros[tipo] || [],
    properties: tipo === 'audio' ? ['openFile', 'multiSelections'] : ['openFile'],
  });
  return r.canceled ? null : r.filePaths;
});
ipcMain.handle('dialogo:guardar', async (_, tipo, nombre) => {
  const filtros = { rack: [FILTRO_RACK], mezcla: [{ name: 'WAV', extensions: ['wav'] }] };
  const r = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.join(app.getPath('documents'), nombre || 'archivo'),
    filters: filtros[tipo] || [],
  });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle('sistema:mostrarArchivo', (_, ruta) => shell.showItemInFolder(ruta));

app.whenReady().then(() => {
  createWindow();
  motor.iniciar();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

let cerrandoMotor = false;
app.on('before-quit', (e) => {
  if (cerrandoMotor) return;
  e.preventDefault();
  cerrandoMotor = true;
  motor.cerrar().finally(() => app.quit());
});

app.on('window-all-closed', () => {
  xair.disconnect();
  if (process.platform !== 'darwin') app.quit();
});
