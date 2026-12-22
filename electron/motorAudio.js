const { spawn } = require('child_process');
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

function rutaMotor(app) {
  const enMac = process.platform === 'darwin';
  const relativa = enMac
    ? path.join('XAirMotor.app', 'Contents', 'MacOS', 'XAirMotor')
    : 'XAirMotor.exe';

  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'motor', relativa);
  }
  return path.join(__dirname, '..', 'motor', 'build', 'XAirMotor_artefacts', 'Release', relativa);
}

// Proceso nativo (C++/JUCE) que hace el audio: plugins VST3/AU, grabación y reproducción.
// Se comunica por stdin/stdout con una línea JSON por mensaje.
class MotorAudio extends EventEmitter {
  constructor(app) {
    super();
    this.app = app;
    this.proceso = null;
    this.siguienteId = 1;
    this.pendientes = new Map();
    this.ultimoEstado = null;
    this.cerrando = false;
  }

  disponible() {
    return fs.existsSync(rutaMotor(this.app));
  }

  iniciar() {
    const ruta = rutaMotor(this.app);
    if (!fs.existsSync(ruta)) {
      this.emit('evento', { evt: 'noDisponible', ruta });
      return;
    }

    this.proceso = spawn(ruta, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: false });
    const lector = readline.createInterface({ input: this.proceso.stdout });

    lector.on('line', (linea) => {
      let mensaje;
      try {
        mensaje = JSON.parse(linea);
      } catch {
        return;
      }

      if (mensaje.evt) {
        if (mensaje.evt === 'estado') this.ultimoEstado = mensaje.estado;
        this.emit('evento', mensaje);
        return;
      }

      const pendiente = this.pendientes.get(mensaje.id);
      if (pendiente) {
        this.pendientes.delete(mensaje.id);
        clearTimeout(pendiente.timer);
        if (mensaje.ok) pendiente.resolver(mensaje.resultado);
        else pendiente.rechazar(new Error(mensaje.error || 'Error del motor de audio'));
      }
    });

    this.proceso.stderr.on('data', () => {});

    this.proceso.on('exit', (codigo) => {
      for (const p of this.pendientes.values()) {
        clearTimeout(p.timer);
        p.rechazar(new Error('El motor de audio se cerró.'));
      }
      this.pendientes.clear();
      this.proceso = null;

      if (!this.cerrando) {
        this.emit('evento', { evt: 'caido', codigo });
        setTimeout(() => this.iniciar(), 1500);
      }
    });
  }

  comando(cmd, argumentos = {}) {
    if (!this.proceso) {
      return Promise.reject(new Error('El motor de audio no está funcionando.'));
    }

    const id = this.siguienteId++;
    return new Promise((resolver, rechazar) => {
      // Abrir plugins pesados o la interfaz ASIO puede tardar varios segundos.
      const timer = setTimeout(() => {
        this.pendientes.delete(id);
        rechazar(new Error(`El motor de audio no respondió (${cmd}).`));
      }, 60000);
      this.pendientes.set(id, { resolver, rechazar, timer });
      this.proceso.stdin.write(JSON.stringify({ ...argumentos, id, cmd }) + '\n');
    });
  }

  async cerrar() {
    this.cerrando = true;
    if (!this.proceso) return;

    const proceso = this.proceso;
    const salio = new Promise((r) => proceso.once('exit', r));
    try {
      this.proceso.stdin.write(JSON.stringify({ id: 0, cmd: 'salir' }) + '\n');
    } catch {}

    await Promise.race([salio, new Promise((r) => setTimeout(r, 5000))]);
    if (this.proceso) this.proceso.kill();
  }
}

module.exports = { MotorAudio };
