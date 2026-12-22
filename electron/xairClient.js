const dgram = require('dgram');
const EventEmitter = require('events');
const { encodeOSC, decodeOSC } = require('./osc');

const XAIR_PORT = 10024;

const DEFAULT_CHANNEL_NAMES = [
  'Voz Principal',
  'Coro 1',
  'Coro 2',
  'Guitarra Ac.',
  'Guitarra El.',
  'Bajo',
  'Teclado L',
  'Teclado R',
  'Bombo',
  'Caja',
  'Hi-Hat',
  'Tom 1',
  'Tom 2',
  'Overheads',
  'Saxo / Viento',
  'Mic Invitado',
];

const DEFAULT_CHANNEL_COLORS = [
  '#ef4444', '#f97316', '#f97316', '#eab308',
  '#eab308', '#22c55e', '#06b6d4', '#06b6d4',
  '#3b82f6', '#3b82f6', '#6366f1', '#6366f1',
  '#8b5cf6', '#8b5cf6', '#ec4899', '#14b8a6',
];

const DEFAULT_BUS_NAMES = [
  'Monitor 1 (Voz)',
  'Monitor 2 (Guitarra)',
  'Monitor 3 (Batería)',
  'Monitor 4 (Teclado)',
  'Monitor 5 (Coros)',
  'Monitor 6 (Streaming)',
];

function createInitialState() {
  const channels = [];
  for (let i = 1; i <= 16; i++) {
    const id = String(i).padStart(2, '0');
    channels.push({
      id,
      index: i,
      name: DEFAULT_CHANNEL_NAMES[i - 1],
      color: DEFAULT_CHANNEL_COLORS[i - 1],
      fader: i <= 8 ? 0.72 : 0.6,
      on: true, // true = sonando (no silenciado)
      solo: false,
      pan: 0.5,
      preamp: {
        gain: 0.45, // 0..1 (-12dB a +60dB)
        phantom: i <= 3,
        invert: false,
        hpon: i <= 4,
        hpf: 0.25, // ~80-100Hz
      },
      eq: {
        on: true,
        bands: [
          { f: 0.2, g: 0.5, q: 0.5, type: 1 }, // Graves
          { f: 0.4, g: 0.5, q: 0.5, type: 2 }, // Medios-Graves
          { f: 0.65, g: 0.5, q: 0.5, type: 2 }, // Medios-Agudos
          { f: 0.85, g: 0.5, q: 0.5, type: 4 }, // Agudos
        ],
      },
      dyn: {
        on: i <= 3,
        thr: 0.65,
        ratio: 0.35,
        mgain: 0.15,
        attack: 0.2,
        release: 0.4,
      },
      gate: {
        on: false,
        thr: 0.25,
        range: 0.5,
        attack: 0.1,
        release: 0.4,
      },
      sends: [0.5, 0.35, 0.25, 0.25, 0.2, 0.65],
      fxSends: [i <= 3 ? 0.35 : 0, 0, 0, 0],
      insert: { on: false, sel: 0 },
      muteMask: 0, // bit N = pertenece al grupo de silencio N+1
    });
  }

  const aux = {
    id: 'aux',
    name: 'Aux 17/18 (Música)',
    color: '#a855f7',
    fader: 0.68,
    on: true,
    solo: false,
    pan: 0.5,
    sends: [0.3, 0.3, 0.3, 0.3, 0.3, 0.6],
  };

  const buses = DEFAULT_BUS_NAMES.map((name, idx) => ({
    id: String(idx + 1),
    index: idx + 1,
    name,
    fader: 0.75,
    on: true,
    eq: {
      on: false,
      bands: [
        { f: 0.2, g: 0.5, q: 0.5, type: 1 },
        { f: 0.42, g: 0.5, q: 0.5, type: 2 },
        { f: 0.68, g: 0.5, q: 0.5, type: 2 },
        { f: 0.86, g: 0.5, q: 0.5, type: 4 },
      ],
    },
    dyn: {
      on: false,
      thr: 0.68,
      ratio: 0.35,
      mgain: 0.1,
    },
  }));

  const fx = [
    { id: '1', index: 1, name: 'Efecto 1 · Reverb Hall', type: 0, insert: false, insertChannel: 0, fader: 0.75, on: true, busSends: [0.35, 0.35, 0.25, 0.25, 0.2, 0.2] },
    { id: '2', index: 2, name: 'Efecto 2 · Reverb Sala', type: 3, insert: false, insertChannel: 0, fader: 0.7, on: true, busSends: [0.2, 0.2, 0.2, 0.2, 0.15, 0.15] },
    { id: '3', index: 3, name: 'Efecto 3 · Delay / Eco', type: 10, insert: false, insertChannel: 0, fader: 0.65, on: true, busSends: [0.25, 0.25, 0.15, 0.15, 0.1, 0.1] },
    { id: '4', index: 4, name: 'Efecto 4 · Chorus', type: 13, insert: false, insertChannel: 0, fader: 0.65, on: true, busSends: [0.15, 0.15, 0.15, 0.15, 0.1, 0.1] },
  ];

  return {
    connected: false,
    simulator: false,
    ip: '',
    model: 'XR18',
    mixerName: 'Sin conectar',
    firmware: '',
    channels,
    aux,
    buses,
    fx,
    main: {
      fader: 0.75,
      on: true,
    },
    muteGroups: [false, false, false, false],
    dcas: [
      { id: 1, name: 'Voces', fader: 0.75, on: true },
      { id: 2, name: 'Instrumentos', fader: 0.75, on: true },
      { id: 3, name: 'Batería', fader: 0.75, on: true },
      { id: 4, name: 'Efectos', fader: 0.75, on: true },
    ],
  };
}

class XAirClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.state = createInitialState();
    this.keepAliveTimer = null;
    this.meterTimer = null;
    this.simTimer = null;
    this.simPhase = 0;
  }

  getState() {
    return this.state;
  }

  emitState() {
    this.emit('state', this.state);
  }

  discover(timeoutMs = 1500) {
    return new Promise((resolve) => {
      const found = new Map();
      const sock = dgram.createSocket('udp4');

      sock.on('message', (msg, rinfo) => {
        const osc = decodeOSC(msg);
        if (osc && osc.address === '/xinfo') {
          const ip = osc.args[0]?.value || rinfo.address;
          const name = osc.args[1]?.value || 'X-AIR';
          const model = osc.args[2]?.value || 'XR18';
          const firmware = osc.args[3]?.value || '';
          found.set(ip, { ip, name, model, firmware });
        }
      });

      sock.on('error', () => {
        try { sock.close(); } catch {}
        resolve([]);
      });

      sock.bind(0, () => {
        try {
          sock.setBroadcast(true);
          const pkt = encodeOSC('/xinfo');
          sock.send(pkt, 0, pkt.length, XAIR_PORT, '255.255.255.255');
        } catch {}
      });

      setTimeout(() => {
        try { sock.close(); } catch {}
        resolve(Array.from(found.values()));
      }, timeoutMs);
    });
  }

  disconnect() {
    if (this.keepAliveTimer) clearInterval(this.keepAliveTimer);
    if (this.meterTimer) clearInterval(this.meterTimer);
    if (this.simTimer) clearInterval(this.simTimer);
    this.keepAliveTimer = null;
    this.meterTimer = null;
    this.simTimer = null;

    if (this.socket) {
      try { this.socket.close(); } catch {}
      this.socket = null;
    }

    this.state.connected = false;
    this.state.simulator = false;
    this.state.ip = '';
    this.state.mixerName = 'Sin conectar';
    this.emitState();
  }

  connectSimulator() {
    this.disconnect();
    this.state = createInitialState();
    this.state.connected = true;
    this.state.simulator = true;
    this.state.ip = 'Simulador Local';
    this.state.model = 'XR18 (Demo)';
    this.state.mixerName = 'XR18 Modo Simulador';
    this.state.firmware = '1.22-sim';
    this.emitState();

    this.simTimer = setInterval(() => {
      this.simPhase += 0.18;
      const chMeters = this.state.channels.map((ch, idx) => {
        const silenciadoPorGrupo = this.state.muteGroups.some((activo, g) => activo && (ch.muteMask & (1 << g)));
        if (!ch.on || !this.state.main.on || silenciadoPorGrupo) return 0;
        const wave = 0.5 + 0.5 * Math.sin(this.simPhase * (1 + (idx % 4) * 0.35) + idx * 1.1);
        const jitter = Math.random() * 0.18;
        const level = Math.min(1, (0.2 + wave * 0.55 + jitter) * ch.fader * (0.5 + ch.preamp.gain * 0.7));
        return level;
      });
      const auxMeter = this.state.aux.on && this.state.main.on
        ? Math.min(1, (0.35 + Math.random() * 0.35) * this.state.aux.fader)
        : 0;
      const avgCh = chMeters.reduce((a, b) => a + b, 0) / chMeters.length;
      const mainL = this.state.main.on ? Math.min(1, avgCh * 1.35 * this.state.main.fader) : 0;
      const mainR = this.state.main.on ? Math.min(1, (avgCh * 1.32 + Math.random() * 0.04) * this.state.main.fader) : 0;
      this.emit('meters', { channels: chMeters, aux: auxMeter, mainL, mainR });
    }, 75);

    return this.state;
  }

  connect(ip) {
    this.disconnect();
    this.state.ip = ip;
    this.state.connected = true;
    this.state.simulator = false;
    this.state.mixerName = `Consola (${ip})`;

    const sock = dgram.createSocket('udp4');
    this.socket = sock;

    sock.on('message', (msg) => {
      const osc = decodeOSC(msg);
      if (osc) this.handleIncomingOSC(osc);
    });

    sock.on('error', (err) => {
      this.emit('error', err.message);
    });

    sock.bind(0, () => {
      this.sendRaw('/xinfo');
      this.sendRaw('/xremote');
      this.sendRaw('/meters', [{ type: 's', value: '/meters/1' }]);
      this.syncAllFromMixer();

      this.keepAliveTimer = setInterval(() => {
        this.sendRaw('/xremote');
        this.sendRaw('/meters', [{ type: 's', value: '/meters/1' }]);
      }, 8000);
    });

    this.emitState();
    return this.state;
  }

  sendRaw(address, args = []) {
    if (!this.socket || !this.state.ip || this.state.simulator) return;
    try {
      const pkt = encodeOSC(address, args);
      this.socket.send(pkt, 0, pkt.length, XAIR_PORT, this.state.ip);
    } catch {}
  }

  syncAllFromMixer() {
    this.sendRaw('/lr/mix/fader');
    this.sendRaw('/lr/mix/on');
    for (let i = 1; i <= 16; i++) {
      const id = String(i).padStart(2, '0');
      this.sendRaw(`/ch/${id}/config/name`);
      this.sendRaw(`/ch/${id}/mix/fader`);
      this.sendRaw(`/ch/${id}/mix/on`);
      this.sendRaw(`/ch/${id}/mix/pan`);
      this.sendRaw(`/headamp/${id}/gain`);
      this.sendRaw(`/headamp/${id}/phantom`);
      this.sendRaw(`/ch/${id}/eq/on`);
      this.sendRaw(`/ch/${id}/dyn/on`);
      this.sendRaw(`/ch/${id}/gate/on`);
      this.sendRaw(`/ch/${id}/grp/mute`);
      this.sendRaw(`/ch/${id}/insert/on`);
      this.sendRaw(`/ch/${id}/insert/sel`);
      for (let s = 7; s <= 10; s++) {
        this.sendRaw(`/ch/${id}/mix/${String(s).padStart(2, '0')}/level`);
      }
    }
    for (let b = 1; b <= 6; b++) {
      this.sendRaw(`/bus/${b}/config/name`);
      this.sendRaw(`/bus/${b}/mix/fader`);
      this.sendRaw(`/bus/${b}/mix/on`);
      this.sendRaw(`/bus/${b}/eq/on`);
      this.sendRaw(`/bus/${b}/dyn/on`);
    }
    for (let f = 1; f <= 4; f++) {
      this.sendRaw(`/fx/${f}/type`);
      this.sendRaw(`/fx/${f}/insert`);
      this.sendRaw(`/rtn/${f}/mix/fader`);
      this.sendRaw(`/rtn/${f}/mix/on`);
      for (let b = 1; b <= 6; b++) {
        this.sendRaw(`/rtn/${f}/mix/${String(b).padStart(2, '0')}/level`);
      }
    }
    for (let m = 1; m <= 4; m++) {
      this.sendRaw(`/config/mute/${m}`);
    }
  }

  handleIncomingOSC(osc) {
    const { address, args } = osc;
    if (address === '/xinfo') {
      this.state.mixerName = args[1]?.value || this.state.mixerName;
      this.state.model = args[2]?.value || 'XR18';
      this.state.firmware = args[3]?.value || '';
      this.emitState();
      return;
    }

    if (address === '/meters/1' && args[0]?.type === 'b') {
      const blob = args[0].value;
      if (blob.length >= 4 + 40 * 2) {
        const toLinear = (idx) => {
          const raw = blob.readInt16LE(4 + idx * 2);
          const db = raw / 256.0; // -128..0 dBFS
          return Math.max(0, Math.min(1, (db + 60) / 60));
        };
        const channels = [];
        for (let i = 0; i < 16; i++) channels.push(toLinear(i));
        const aux = toLinear(16);
        const mainL = toLinear(38);
        const mainR = toLinear(39);
        this.emit('meters', { channels, aux, mainL, mainR });
      }
      return;
    }

    const val = args[0]?.value;
    if (val === undefined) return;

    // Main LR
    if (address === '/lr/mix/fader') { this.state.main.fader = Number(val); this.emitState(); return; }
    if (address === '/lr/mix/on') { this.state.main.on = Number(val) === 1; this.emitState(); return; }

    // Canales 01..16
    const chMatch = address.match(/^\/ch\/(\d{2})\/(.+)$/);
    if (chMatch) {
      const idx = parseInt(chMatch[1], 10) - 1;
      const ch = this.state.channels[idx];
      if (!ch) return;
      const sub = chMatch[2];
      if (sub === 'config/name') ch.name = String(val) || ch.name;
      else if (sub === 'mix/fader') ch.fader = Number(val);
      else if (sub === 'mix/on') ch.on = Number(val) === 1;
      else if (sub === 'mix/pan') ch.pan = Number(val);
      else if (sub === 'eq/on') ch.eq.on = Number(val) === 1;
      else if (sub === 'dyn/on') ch.dyn.on = Number(val) === 1;
      else if (sub === 'gate/on') ch.gate.on = Number(val) === 1;
      else if (sub === 'grp/mute') ch.muteMask = Number(val) & 0xf;
      else if (sub === 'insert/on') ch.insert.on = Number(val) === 1;
      else if (sub === 'insert/sel') ch.insert.sel = Number(val);
      else {
        const fxSendMatch = sub.match(/^mix\/(0[7-9]|10)\/level$/);
        if (fxSendMatch) {
          const fxIdx = parseInt(fxSendMatch[1], 10) - 7;
          ch.fxSends[fxIdx] = Number(val);
        }
      }
      this.emitState();
      return;
    }

    // Efectos internos (FX 1..4) y retornos (/rtn/1..4)
    const fxMatch = address.match(/^\/fx\/([1-4])\/(type|insert)$/);
    if (fxMatch) {
      const fx = this.state.fx[parseInt(fxMatch[1], 10) - 1];
      if (fx) {
        if (fxMatch[2] === 'type') fx.type = Number(val);
        if (fxMatch[2] === 'insert') fx.insert = Number(val) === 1;
        this.emitState();
      }
      return;
    }

    const rtnMatch = address.match(/^\/rtn\/([1-4])\/mix\/(.+)$/);
    if (rtnMatch) {
      const fx = this.state.fx[parseInt(rtnMatch[1], 10) - 1];
      if (fx) {
        const sub = rtnMatch[2];
        if (sub === 'fader') fx.fader = Number(val);
        else if (sub === 'on') fx.on = Number(val) === 1;
        else {
          const busMatch = sub.match(/^0([1-6])\/level$/);
          if (busMatch) fx.busSends[parseInt(busMatch[1], 10) - 1] = Number(val);
        }
        this.emitState();
      }
      return;
    }

    const mgMatch = address.match(/^\/config\/mute\/([1-4])$/);
    if (mgMatch) {
      this.state.muteGroups[parseInt(mgMatch[1], 10) - 1] = Number(val) === 1;
      this.emitState();
      return;
    }

    // Headamp
    const haMatch = address.match(/^\/headamp\/(\d{2})\/(.+)$/);
    if (haMatch) {
      const idx = parseInt(haMatch[1], 10) - 1;
      const ch = this.state.channels[idx];
      if (!ch) return;
      if (haMatch[2] === 'gain') ch.preamp.gain = Number(val);
      if (haMatch[2] === 'phantom') ch.preamp.phantom = Number(val) === 1;
      this.emitState();
    }
  }

  // Aplicar cambio desde la interfaz y enviarlo por OSC a la consola
  applyAction(action) {
    const { type } = action;
    switch (type) {
      case 'channel:fader': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.fader = action.value;
        this.sendRaw(`/ch/${ch.id}/mix/fader`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'channel:on': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.on = Boolean(action.value);
        this.sendRaw(`/ch/${ch.id}/mix/on`, [{ type: 'i', value: ch.on ? 1 : 0 }]);
        break;
      }
      case 'channel:solo': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.solo = Boolean(action.value);
        this.sendRaw(`/-stat/solosw/${ch.id}`, [{ type: 'i', value: ch.solo ? 1 : 0 }]);
        break;
      }
      case 'channel:pan': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.pan = action.value;
        this.sendRaw(`/ch/${ch.id}/mix/pan`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'channel:name': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.name = String(action.value).slice(0, 16);
        this.sendRaw(`/ch/${ch.id}/config/name`, [{ type: 's', value: ch.name }]);
        break;
      }
      case 'channel:color': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.color = action.value;
        break;
      }
      case 'channel:preamp': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        Object.assign(ch.preamp, action.patch);
        if ('gain' in action.patch) this.sendRaw(`/headamp/${ch.id}/gain`, [{ type: 'f', value: ch.preamp.gain }]);
        if ('phantom' in action.patch) this.sendRaw(`/headamp/${ch.id}/phantom`, [{ type: 'i', value: ch.preamp.phantom ? 1 : 0 }]);
        if ('invert' in action.patch) this.sendRaw(`/ch/${ch.id}/preamp/invert`, [{ type: 'i', value: ch.preamp.invert ? 1 : 0 }]);
        if ('hpon' in action.patch) this.sendRaw(`/ch/${ch.id}/preamp/hpon`, [{ type: 'i', value: ch.preamp.hpon ? 1 : 0 }]);
        if ('hpf' in action.patch) this.sendRaw(`/ch/${ch.id}/preamp/hpf`, [{ type: 'f', value: ch.preamp.hpf }]);
        break;
      }
      case 'channel:eq': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        if ('on' in action) {
          ch.eq.on = Boolean(action.on);
          this.sendRaw(`/ch/${ch.id}/eq/on`, [{ type: 'i', value: ch.eq.on ? 1 : 0 }]);
        }
        if (typeof action.bandIndex === 'number' && action.patch) {
          const b = ch.eq.bands[action.bandIndex];
          if (b) {
            Object.assign(b, action.patch);
            const bNum = action.bandIndex + 1;
            if ('f' in action.patch) this.sendRaw(`/ch/${ch.id}/eq/${bNum}/f`, [{ type: 'f', value: b.f }]);
            if ('g' in action.patch) this.sendRaw(`/ch/${ch.id}/eq/${bNum}/g`, [{ type: 'f', value: b.g }]);
            if ('q' in action.patch) this.sendRaw(`/ch/${ch.id}/eq/${bNum}/q`, [{ type: 'f', value: b.q }]);
          }
        }
        break;
      }
      case 'channel:dyn': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        Object.assign(ch.dyn, action.patch);
        if ('on' in action.patch) this.sendRaw(`/ch/${ch.id}/dyn/on`, [{ type: 'i', value: ch.dyn.on ? 1 : 0 }]);
        if ('thr' in action.patch) this.sendRaw(`/ch/${ch.id}/dyn/thr`, [{ type: 'f', value: ch.dyn.thr }]);
        if ('ratio' in action.patch) this.sendRaw(`/ch/${ch.id}/dyn/ratio`, [{ type: 'f', value: ch.dyn.ratio }]);
        if ('mgain' in action.patch) this.sendRaw(`/ch/${ch.id}/dyn/mgain`, [{ type: 'f', value: ch.dyn.mgain }]);
        break;
      }
      case 'channel:gate': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        Object.assign(ch.gate, action.patch);
        if ('on' in action.patch) this.sendRaw(`/ch/${ch.id}/gate/on`, [{ type: 'i', value: ch.gate.on ? 1 : 0 }]);
        if ('thr' in action.patch) this.sendRaw(`/ch/${ch.id}/gate/thr`, [{ type: 'f', value: ch.gate.thr }]);
        if ('range' in action.patch) this.sendRaw(`/ch/${ch.id}/gate/range`, [{ type: 'f', value: ch.gate.range }]);
        break;
      }
      case 'channel:send': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        ch.sends[action.busIndex] = action.value;
        const busId = String(action.busIndex + 1).padStart(2, '0');
        this.sendRaw(`/ch/${ch.id}/mix/${busId}/level`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'channel:fxsend': {
        const ch = this.state.channels[action.index - 1];
        if (!ch) break;
        if (!ch.fxSends) ch.fxSends = [0, 0, 0, 0];
        ch.fxSends[action.fxIndex] = action.value;
        const fxId = String(action.fxIndex + 7).padStart(2, '0');
        this.sendRaw(`/ch/${ch.id}/mix/${fxId}/level`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'fx:type': {
        const fx = this.state.fx[action.index - 1];
        if (!fx) break;
        fx.type = Number(action.value);
        if (action.name) fx.name = action.name;
        this.sendRaw(`/fx/${fx.index}/type`, [{ type: 'i', value: fx.type }]);
        break;
      }
      case 'fx:fader': {
        const fx = this.state.fx[action.index - 1];
        if (!fx) break;
        fx.fader = action.value;
        this.sendRaw(`/rtn/${fx.index}/mix/fader`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'fx:on': {
        const fx = this.state.fx[action.index - 1];
        if (!fx) break;
        fx.on = Boolean(action.value);
        this.sendRaw(`/rtn/${fx.index}/mix/on`, [{ type: 'i', value: fx.on ? 1 : 0 }]);
        break;
      }
      case 'fx:busSend': {
        const fx = this.state.fx[action.index - 1];
        if (!fx) break;
        if (!fx.busSends) fx.busSends = [0, 0, 0, 0, 0, 0];
        fx.busSends[action.busIndex] = action.value;
        const busId = String(action.busIndex + 1).padStart(2, '0');
        this.sendRaw(`/rtn/${fx.index}/mix/${busId}/level`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'fx:insert': {
        const fx = this.state.fx[action.index - 1];
        if (!fx) break;
        const chIndex = Number(action.channel) || 0; // 0 = modo envío compartido, 1..16 = insert en ese canal
        // Si antes estaba insertado en otro canal, lo apagamos ahí
        if (fx.insertChannel && fx.insertChannel !== chIndex) {
          const prev = this.state.channels[fx.insertChannel - 1];
          if (prev) {
            prev.insert.on = false;
            this.sendRaw(`/ch/${prev.id}/insert/on`, [{ type: 'i', value: 0 }]);
          }
        }
        fx.insert = chIndex > 0;
        fx.insertChannel = chIndex;
        this.sendRaw(`/fx/${fx.index}/insert`, [{ type: 'i', value: fx.insert ? 1 : 0 }]);
        if (chIndex > 0) {
          const ch = this.state.channels[chIndex - 1];
          if (ch) {
            const sel = (fx.index - 1) * 2; // FX1L=0, FX2L=2, FX3L=4, FX4L=6
            ch.insert = { on: true, sel };
            this.sendRaw(`/ch/${ch.id}/insert/sel`, [{ type: 'i', value: sel }]);
            this.sendRaw(`/ch/${ch.id}/insert/on`, [{ type: 'i', value: 1 }]);
          }
        }
        break;
      }
      case 'aux:fader':
        this.state.aux.fader = action.value;
        this.sendRaw('/rtn/aux/mix/fader', [{ type: 'f', value: action.value }]);
        break;
      case 'aux:on':
        this.state.aux.on = Boolean(action.value);
        this.sendRaw('/rtn/aux/mix/on', [{ type: 'i', value: this.state.aux.on ? 1 : 0 }]);
        break;
      case 'bus:fader': {
        const bus = this.state.buses[action.index - 1];
        if (!bus) break;
        bus.fader = action.value;
        this.sendRaw(`/bus/${bus.id}/mix/fader`, [{ type: 'f', value: action.value }]);
        break;
      }
      case 'bus:on': {
        const bus = this.state.buses[action.index - 1];
        if (!bus) break;
        bus.on = Boolean(action.value);
        this.sendRaw(`/bus/${bus.id}/mix/on`, [{ type: 'i', value: bus.on ? 1 : 0 }]);
        break;
      }
      case 'bus:name': {
        const bus = this.state.buses[action.index - 1];
        if (!bus) break;
        bus.name = String(action.value).slice(0, 20);
        this.sendRaw(`/bus/${bus.id}/config/name`, [{ type: 's', value: bus.name }]);
        break;
      }
      case 'bus:eq': {
        const bus = this.state.buses[action.index - 1];
        if (!bus) break;
        if (action.on !== undefined) {
          bus.eq.on = Boolean(action.on);
          this.sendRaw(`/bus/${bus.id}/eq/on`, [{ type: 'i', value: bus.eq.on ? 1 : 0 }]);
        }
        if (action.bandIndex !== undefined && action.patch) {
          const band = bus.eq.bands[action.bandIndex];
          if (band) {
            Object.assign(band, action.patch);
            const b = action.bandIndex + 1;
            if ('g' in action.patch) this.sendRaw(`/bus/${bus.id}/eq/${b}/g`, [{ type: 'f', value: band.g }]);
            if ('f' in action.patch) this.sendRaw(`/bus/${bus.id}/eq/${b}/f`, [{ type: 'f', value: band.f }]);
          }
        }
        break;
      }
      case 'bus:dyn': {
        const bus = this.state.buses[action.index - 1];
        if (!bus) break;
        Object.assign(bus.dyn, action.patch);
        if ('on' in action.patch) this.sendRaw(`/bus/${bus.id}/dyn/on`, [{ type: 'i', value: bus.dyn.on ? 1 : 0 }]);
        if ('thr' in action.patch) this.sendRaw(`/bus/${bus.id}/dyn/thr`, [{ type: 'f', value: bus.dyn.thr }]);
        if ('ratio' in action.patch) this.sendRaw(`/bus/${bus.id}/dyn/ratio`, [{ type: 'f', value: bus.dyn.ratio }]);
        if ('mgain' in action.patch) this.sendRaw(`/bus/${bus.id}/dyn/mgain`, [{ type: 'f', value: bus.dyn.mgain }]);
        break;
      }
      case 'main:fader':
        this.state.main.fader = action.value;
        this.sendRaw('/lr/mix/fader', [{ type: 'f', value: action.value }]);
        break;
      case 'main:on':
        this.state.main.on = Boolean(action.value);
        this.sendRaw('/lr/mix/on', [{ type: 'i', value: this.state.main.on ? 1 : 0 }]);
        break;
      case 'mutegroup:toggle': {
        const idx = action.index;
        this.state.muteGroups[idx] = !this.state.muteGroups[idx];
        this.sendRaw(`/config/mute/${idx + 1}`, [{ type: 'i', value: this.state.muteGroups[idx] ? 1 : 0 }]);
        break;
      }
      case 'mutegroup:assign': {
        const ch = this.state.channels[action.channel - 1];
        if (!ch) break;
        const bit = 1 << action.group;
        ch.muteMask = action.value ? (ch.muteMask | bit) : (ch.muteMask & ~bit);
        this.sendRaw(`/ch/${ch.id}/grp/mute`, [{ type: 'i', value: ch.muteMask }]);
        break;
      }
      case 'channel:tipo': {
        const ch = this.state.channels[action.index - 1];
        if (ch) ch.tipo = action.value;
        break;
      }
      case 'panic:muteAll':
        this.state.main.on = false;
        this.sendRaw('/lr/mix/on', [{ type: 'i', value: 0 }]);
        break;
      case 'scene:load': {
        const snap = action.snapshot;
        if (snap && snap.channels && snap.buses && snap.main) {
          this.state.channels = JSON.parse(JSON.stringify(snap.channels));
          this.state.aux = JSON.parse(JSON.stringify(snap.aux || this.state.aux));
          this.state.buses = JSON.parse(JSON.stringify(snap.buses));
          if (snap.fx) this.state.fx = JSON.parse(JSON.stringify(snap.fx));
          this.state.main = JSON.parse(JSON.stringify(snap.main));
          // Enviar estado principal a la consola conectada
          this.sendRaw('/lr/mix/fader', [{ type: 'f', value: this.state.main.fader }]);
          this.sendRaw('/lr/mix/on', [{ type: 'i', value: this.state.main.on ? 1 : 0 }]);
          for (const ch of this.state.channels) {
            this.sendRaw(`/ch/${ch.id}/mix/fader`, [{ type: 'f', value: ch.fader }]);
            this.sendRaw(`/ch/${ch.id}/mix/on`, [{ type: 'i', value: ch.on ? 1 : 0 }]);
            this.sendRaw(`/ch/${ch.id}/mix/pan`, [{ type: 'f', value: ch.pan }]);
            this.sendRaw(`/ch/${ch.id}/config/name`, [{ type: 's', value: ch.name }]);
            this.sendRaw(`/headamp/${ch.id}/gain`, [{ type: 'f', value: ch.preamp.gain }]);
            this.sendRaw(`/ch/${ch.id}/eq/on`, [{ type: 'i', value: ch.eq.on ? 1 : 0 }]);
            this.sendRaw(`/ch/${ch.id}/dyn/on`, [{ type: 'i', value: ch.dyn.on ? 1 : 0 }]);
            this.sendRaw(`/ch/${ch.id}/gate/on`, [{ type: 'i', value: ch.gate.on ? 1 : 0 }]);
            this.sendRaw(`/ch/${ch.id}/grp/mute`, [{ type: 'i', value: ch.muteMask || 0 }]);
          }
        }
        break;
      }
      default:
        break;
    }
    this.emitState();
    return this.state;
  }
}

module.exports = { XAirClient };
