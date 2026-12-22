#include "Motor.h"
#include "Io.h"

#include <thread>

namespace
{
    var objeto() { return var (new DynamicObject()); }

    void poner (var& o, const Identifier& clave, const var& valor)
    {
        o.getDynamicObject()->setProperty (clave, valor);
    }

    double redondear (double v, double factor = 1000.0)
    {
        return std::round (v * factor) / factor;
    }

    float maximoAbsoluto (const float* datos, int n)
    {
        if (datos == nullptr || n <= 0)
            return 0.0f;

        const auto rango = FloatVectorOperations::findMinAndMax (datos, n);
        return jmax (std::abs (rango.getStart()), std::abs (rango.getEnd()));
    }

    void actualizarPico (std::atomic<float>& destino, float valor)
    {
        if (valor > destino.load (std::memory_order_relaxed))
            destino.store (valor, std::memory_order_relaxed);
    }

    void ganancias (float g, float pan, float& izq, float& der)
    {
        izq = g * jmin (1.0f, 2.0f * (1.0f - pan));
        der = g * jmin (1.0f, 2.0f * pan);
    }

    const char* const archivoSesion = "sesion.openstage";
}

//==============================================================================
VentanaPlugin::VentanaPlugin (AudioProcessor& procesador, const String& titulo)
    : DocumentWindow (titulo, Colour (0xff1e293b), DocumentWindow::minimiseButton | DocumentWindow::closeButton)
{
    setUsingNativeTitleBar (true);

    AudioProcessorEditor* editor = procesador.hasEditor() ? procesador.createEditorAndMakeActive() : nullptr;

    if (editor == nullptr)
        editor = new GenericAudioProcessorEditor (procesador);

    setContentOwned (editor, true);
    setResizable (editor->isResizable(), false);
    setAlwaysOnTop (true);
    centreWithSize (getWidth(), getHeight());
    setVisible (true);
    toFront (true);
}

//==============================================================================
void Cadena::procesar (AudioBuffer<float>& buf, int n, AudioBuffer<float>& trab, MidiBuffer& midi)
{
    for (auto& ranura : ranuras)
    {
        if (ranura->bypass.load() || ranura->plugin == nullptr)
            continue;

        auto& p = *ranura->plugin;
        const ScopedLock lockPlugin (p.getCallbackLock());

        if (p.isSuspended())
            continue;

        const int numIn  = p.getTotalNumInputChannels();
        const int numOut = p.getTotalNumOutputChannels();
        const int canales = jmin (trab.getNumChannels(), jmax (2, numIn, numOut));

        for (int c = 0; c < canales; ++c)
        {
            if (c < 2)
                trab.copyFrom (c, 0, buf, c, 0, n);
            else
                trab.clear (c, 0, n);
        }

        AudioBuffer<float> vista (trab.getArrayOfWritePointers(), canales, n);
        midi.clear();
        p.processBlock (vista, midi);

        buf.copyFrom (0, 0, vista, 0, 0, n);
        buf.copyFrom (1, 0, vista, numOut >= 2 ? 1 : 0, 0, n);
    }
}

int Cadena::latenciaMuestras() const
{
    int total = 0;

    for (auto& ranura : ranuras)
        if (! ranura->bypass.load() && ranura->plugin != nullptr)
            total += ranura->plugin->getLatencySamples();

    return total;
}

//==============================================================================
class HiloEscaneo final : public Thread
{
public:
    explicit HiloEscaneo (Motor& m) : Thread ("XAir escaneo"), motor (m) {}

    void run() override
    {
        struct Trabajo { String formato, ruta; };
        Array<Trabajo> trabajos;

        for (auto* formato : motor.formatosPlugin.getFormats())
        {
            if (! formato->canScanForPlugins())
                continue;

            for (auto& ruta : formato->searchPathsForPlugins (formato->getDefaultLocationsToSearch(), true, false))
                trabajos.add ({ formato->getName(), ruta });
        }

        Array<PluginDescription> encontrados;
        StringArray fallidos;
        const auto exe = File::getSpecialLocation (File::currentExecutableFile).getFullPathName();
        const auto temporal = File::getSpecialLocation (File::tempDirectory).getChildFile ("xair-escaneo.xml");

        for (int i = 0; i < trabajos.size() && ! threadShouldExit(); ++i)
        {
            const auto& t = trabajos.getReference (i);
            const auto nombre = File::createFileWithoutCheckingPath (t.ruta).getFileNameWithoutExtension();

            var progreso = objeto();
            poner (progreso, "evt", "escaneo");
            poner (progreso, "actual", i + 1);
            poner (progreso, "total", trabajos.size());
            poner (progreso, "nombre", nombre.isNotEmpty() ? nombre : t.ruta);
            io::escribirLinea (JSON::toString (progreso, true).toStdString());

            temporal.deleteFile();
            ChildProcess proceso;
            bool ok = false;

            if (proceso.start (StringArray { exe, "--escanear", t.formato, t.ruta, temporal.getFullPathName() }, 0))
            {
                if (proceso.waitForProcessToFinish (30000))
                {
                    if (auto xml = parseXML (temporal))
                    {
                        for (auto* hijo : xml->getChildIterator())
                        {
                            PluginDescription d;

                            if (d.loadFromXml (*hijo))
                            {
                                encontrados.add (d);
                                ok = true;
                            }
                        }
                    }
                }
                else
                {
                    proceso.kill();
                }
            }

            if (! ok)
                fallidos.add (nombre.isNotEmpty() ? nombre : t.ruta);
        }

        temporal.deleteFile();

        MessageManager::callAsync ([encontrados, fallidos]
        {
            if (auto* m = Motor::instancia)
                m->terminarEscaneo (encontrados, fallidos);
        });
    }

private:
    Motor& motor;
};

class HiloExportar final : public Thread
{
public:
    HiloExportar (Motor& m, File f) : Thread ("XAir exportar"), motor (m), destino (std::move (f)) {}
    void run() override { motor.renderizarMezcla (destino, *this); }

private:
    Motor& motor;
    File destino;
};

//==============================================================================
Motor* Motor::instancia = nullptr;

Motor::Motor()
{
    instancia = this;

    addDefaultFormatsToManager (formatosPlugin);
    formatosAudio.registerBasicFormats();

    for (int i = 0; i < 64; ++i)
        vivos.push_back (std::make_unique<CanalVivo>());

    trabajo.setSize (16, 8192);
    estereo.setSize (2, 8192);
    mezcla.setSize (2, 8192);
    midi.ensureSize (4096);

    hiloLectura.startThread();
    hiloEscritura.startThread();

    cargarListaPlugins();

    const auto xmlDispositivo = parseXML (carpetaDatos().getChildFile ("dispositivo.xml"));
    const auto error = dispositivos.initialise (64, 64, xmlDispositivo.get(), true);
    dispositivos.addAudioCallback (this);

    cargarRack (carpetaDatos().getChildFile ("rack-vivo.json"));

    startTimerHz (15);

    std::thread ([]
    {
        std::string linea;

        while (io::leerLinea (linea))
        {
            const auto texto = String::fromUTF8 (linea.c_str());
            MessageManager::callAsync ([texto]
            {
                if (auto* m = Motor::instancia)
                    m->procesarLinea (texto);
            });
        }

        MessageManager::callAsync ([]
        {
            if (auto* app = JUCEApplicationBase::getInstance())
                app->systemRequestedQuit();
        });
    }).detach();

    var listo = objeto();
    poner (listo, "evt", "listo");
    poner (listo, "error", error);
    emitir (listo);
    emitirEstado();
}

Motor::~Motor()
{
    stopTimer();

    if (hiloEscaneo != nullptr)
        hiloEscaneo->stopThread (5000);

    if (hiloExportar != nullptr)
        hiloExportar->stopThread (15000);

    guardarRack (carpetaDatos().getChildFile ("rack-vivo.json"));
    detenerTransporte();

    if (carpetaSesion.isDirectory() && ! pistas.empty())
        guardarSesion();

    dispositivos.removeAudioCallback (this);
    dispositivos.closeAudioDevice();
    poolTareas.removeAllJobs (true, 5000);

    for (auto& v : vivos)
        vaciarCadena (v->cadena);

    pistas.clear();
    vivos.clear();

    hiloLectura.stopThread (3000);
    hiloEscritura.stopThread (5000);

    instancia = nullptr;
}

File Motor::carpetaDatos() const
{
    auto carpeta = File::getSpecialLocation (File::userApplicationDataDirectory).getChildFile ("OpenStage");
    carpeta.createDirectory();
    return carpeta;
}

void Motor::emitir (const var& v)
{
    io::escribirLinea (JSON::toString (v, true).toStdString());
}

void Motor::emitirEstado()
{
    var e = objeto();
    poner (e, "evt", "estado");
    poner (e, "estado", estadoCompleto());
    emitir (e);
}

//==============================================================================
void Motor::escanearUnArchivo (const String& formato, const String& ruta, const String& archivoSalida)
{
    AudioPluginFormatManager manager;
    addDefaultFormatsToManager (manager);

    XmlElement raiz ("PLUGINS");

    for (auto* f : manager.getFormats())
    {
        if (f->getName() != formato)
            continue;

        OwnedArray<PluginDescription> resultados;
        f->findAllTypesForFile (resultados, ruta);

        for (auto* d : resultados)
            raiz.addChildElement (d->createXml().release());
    }

    File (archivoSalida).replaceWithText (raiz.toString());
}

//==============================================================================
void Motor::audioDeviceAboutToStart (AudioIODevice* d)
{
    const ScopedLock sl (lockAudio);

    sampleRate = d->getCurrentSampleRate();
    tamBloque = d->getCurrentBufferSizeSamples();
    numEntradasActivas = jmin ((int) vivos.size(), d->getActiveInputChannels().countNumberOfSetBits());
    numSalidasActivas = d->getActiveOutputChannels().countNumberOfSetBits();

    // En la XR18 las salidas USB 1-16 vuelven a los canales (plugins en vivo);
    // la 17/18 llega al canal Aux, ideal para escuchar lo grabado.
    if (! masterSalidaElegida)
        masterSalida = numSalidasActivas >= 18 ? 16 : 0;

    const auto preparar = [this] (Cadena& c)
    {
        for (auto& r : c.ranuras)
        {
            if (r->plugin != nullptr)
            {
                r->plugin->releaseResources();
                r->plugin->prepareToPlay (sampleRate, tamBloque);
            }
        }
    };

    for (auto& v : vivos)
        preparar (v->cadena);

    for (auto& p : pistas)
        preparar (p->cadena);

    MessageManager::callAsync ([]
    {
        if (auto* m = Motor::instancia)
            m->emitirEstado();
    });
}

void Motor::leerPista (AudioFormatReader& lector, const Pista& p, int64 pos, int n, AudioBuffer<float>& destino)
{
    destino.clear (0, 0, n);
    destino.clear (1, 0, n);

    int64 inicio = pos - p.desplazamiento;

    if (inicio + n <= 0 || inicio >= p.longitud)
        return;

    int offsetDestino = 0;

    if (inicio < 0)
    {
        offsetDestino = (int) -inicio;
        inicio = 0;
    }

    const int cuantos = (int) jmin<int64> (n - offsetDestino, p.longitud - inicio);

    if (cuantos <= 0)
        return;

    const int canales = jmin (2, (int) lector.numChannels);
    float* punteros[2] = { destino.getWritePointer (0, offsetDestino), destino.getWritePointer (1, offsetDestino) };
    lector.read (punteros, canales, inicio, cuantos);

    if (canales == 1)
        destino.copyFrom (1, offsetDestino, destino, 0, offsetDestino, cuantos);
}

void Motor::audioDeviceIOCallbackWithContext (const float* const* entradas, int numEntradas,
                                              float* const* salidas, int numSalidas,
                                              int n, const AudioIODeviceCallbackContext&)
{
    for (int c = 0; c < numSalidas; ++c)
        if (salidas[c] != nullptr)
            FloatVectorOperations::clear (salidas[c], n);

    if (renderizando.load())
        return;

    const ScopedTryLock sl (lockAudio);

    if (! sl.isLocked() || n > trabajo.getNumSamples())
        return;

    const bool estaGrabando = grabando.load();

    // Rack en vivo: entrada n -> plugins -> salida n
    for (int c = 0; c < numEntradas && c < (int) vivos.size(); ++c)
    {
        auto& canal = *vivos[(size_t) c];
        const float* fuente = entradas[c];

        if (fuente == nullptr)
            continue;

        actualizarPico (canal.picoEntrada, maximoAbsoluto (fuente, n));

        if (vivoGeneral.load() && canal.activo.load() && c < numSalidas && salidas[c] != nullptr)
        {
            estereo.copyFrom (0, 0, fuente, n);
            estereo.copyFrom (1, 0, fuente, n);
            canal.cadena.procesar (estereo, n, trabajo, midi);

            auto* destino = salidas[c];
            FloatVectorOperations::copy (destino, estereo.getReadPointer (0), n);
            FloatVectorOperations::add (destino, estereo.getReadPointer (1), n);
            FloatVectorOperations::multiply (destino, 0.5f, n);
            actualizarPico (canal.picoSalida, maximoAbsoluto (destino, n));
        }
    }

    if (estaGrabando)
    {
        for (auto& p : pistas)
        {
            if (p->grabador == nullptr || p->entrada < 0 || p->entrada >= numEntradas || entradas[p->entrada] == nullptr)
                continue;

            const float* datos[] = { entradas[p->entrada] };
            p->grabador->write (datos, n);
        }
    }

    // Reproducción multipista
    if (reproduciendo.load())
    {
        const int64 pos = posicion.load();
        mezcla.clear (0, 0, n);
        mezcla.clear (1, 0, n);

        bool haySolo = false;

        for (auto& p : pistas)
            haySolo = haySolo || p->solo.load();

        for (auto& pista : pistas)
        {
            auto& p = *pista;

            if (p.lector == nullptr || p.mute.load() || (haySolo && ! p.solo.load()))
                continue;

            leerPista (*p.lector, p, pos, n, estereo);
            p.cadena.procesar (estereo, n, trabajo, midi);

            float gi = 1.0f, gd = 1.0f;
            ganancias (p.ganancia.load(), p.pan.load(), gi, gd);

            const int salida = p.salida.load();

            if (salida < 0)
            {
                mezcla.addFrom (0, 0, estereo, 0, 0, n, gi);
                mezcla.addFrom (1, 0, estereo, 1, 0, n, gd);
            }
            else if (salida < numSalidas && salidas[salida] != nullptr)
            {
                FloatVectorOperations::addWithMultiply (salidas[salida], estereo.getReadPointer (0), 0.5f * gi, n);
                FloatVectorOperations::addWithMultiply (salidas[salida], estereo.getReadPointer (1), 0.5f * gd, n);
            }

            actualizarPico (p.pico, jmax (estereo.getMagnitude (0, 0, n) * gi, estereo.getMagnitude (1, 0, n) * gd));
        }

        const float gm = masterGanancia.load();
        mezcla.applyGain (0, n, gm);

        const int ms = masterSalida.load();

        for (int lado = 0; lado < 2; ++lado)
        {
            const int canalSalida = ms + lado;

            if (canalSalida < numSalidas && salidas[canalSalida] != nullptr)
                FloatVectorOperations::add (salidas[canalSalida], mezcla.getReadPointer (lado), n);
        }

        actualizarPico (picoMasterL, mezcla.getMagnitude (0, 0, n));
        actualizarPico (picoMasterR, mezcla.getMagnitude (1, 0, n));

        posicion.store (pos + n);

        if (! estaGrabando && pos + n > longitudSesion())
            reproduciendo.store (false);
    }
    else if (estaGrabando)
    {
        posicion.fetch_add (n);
    }
}

void Motor::timerCallback()
{
    var m = objeto();
    poner (m, "evt", "medidores");

    Array<var> entradas, salidas;

    for (int i = 0; i < numEntradasActivas; ++i)
    {
        entradas.add (redondear (vivos[(size_t) i]->picoEntrada.exchange (0.0f)));
        salidas.add (redondear (vivos[(size_t) i]->picoSalida.exchange (0.0f)));
    }

    Array<var> picosPistas;

    for (auto& p : pistas)
    {
        var item = objeto();
        poner (item, "id", p->id);
        poner (item, "pico", redondear (p->pico.exchange (0.0f)));
        picosPistas.add (item);
    }

    poner (m, "entradas", entradas);
    poner (m, "salidas", salidas);
    poner (m, "pistas", picosPistas);
    poner (m, "master", Array<var> { redondear (picoMasterL.exchange (0.0f)), redondear (picoMasterR.exchange (0.0f)) });
    poner (m, "posicion", redondear ((double) posicion.load() / sampleRate, 100.0));
    poner (m, "reproduciendo", reproduciendo.load());
    poner (m, "grabando", grabando.load());
    poner (m, "cpu", redondear (dispositivos.getCpuUsage() * 100.0, 10.0));
    emitir (m);
}

//==============================================================================
void Motor::procesarLinea (const String& linea)
{
    const auto a = JSON::parse (linea);

    if (! a.isObject())
        return;

    const auto cmd = a["cmd"].toString();
    var respuesta = objeto();
    poner (respuesta, "id", a["id"]);

    try
    {
        poner (respuesta, "resultado", ejecutar (cmd, a));
        poner (respuesta, "ok", true);
    }
    catch (const ErrorMotor& e)
    {
        poner (respuesta, "ok", false);
        poner (respuesta, "error", e.mensaje);
    }
    catch (const std::exception& e)
    {
        poner (respuesta, "ok", false);
        poner (respuesta, "error", String (e.what()));
    }

    emitir (respuesta);

    static const StringArray soloLectura { "estado", "dispositivos", "plugins:listar", "pista:formas",
                                           "cadena:editor", "dispositivo:panel", "salir" };

    if (! soloLectura.contains (cmd))
        emitirEstado();
}

var Motor::ejecutar (const String& cmd, const var& a)
{
    if (cmd == "estado")            return estadoCompleto();
    if (cmd == "dispositivos")      return listarDispositivos();
    if (cmd == "plugins:listar")    return listarPlugins();

    if (cmd == "dispositivo:configurar")
    {
        configurarDispositivo (a);
        return {};
    }

    if (cmd == "dispositivo:panel")
    {
        if (auto* d = dispositivos.getCurrentAudioDevice())
            if (d->hasControlPanel())
                d->showControlPanel();

        return {};
    }

    if (cmd == "plugins:escanear")
    {
        iniciarEscaneo();
        return {};
    }

    if (cmd == "vivo:general")
    {
        vivoGeneral = (bool) a["valor"];
        return {};
    }

    if (cmd == "vivo:activo")
    {
        const int i = (int) a["indice"];

        if (! isPositiveAndBelow (i, (int) vivos.size()))
            throw ErrorMotor { "Canal inválido." };

        vivos[(size_t) i]->activo = (bool) a["valor"];
        return {};
    }

    if (cmd.startsWith ("cadena:"))
    {
        String titulo;
        auto& cadena = cadenaDe (a, titulo);

        if (cmd == "cadena:agregar")
        {
            const auto* d = buscarDescripcion (a["plugin"].toString());

            if (d == nullptr)
                throw ErrorMotor { "No se encontró el plugin. Volvé a buscar plugins." };

            auto& ranura = agregarPlugin (cadena, *d);

            if (a["tipo"].toString() == "vivo")
                vivos[(size_t) (int) a["indice"]]->activo = true;

            ranura.ventana = std::make_unique<VentanaPlugin> (*ranura.plugin, titulo + " · " + d->name);
            return var();
        }

        const int indice = (int) a["ranura"];

        if (cmd == "cadena:quitar")   { quitarPlugin (cadena, indice); return {}; }
        if (cmd == "cadena:mover")    { moverPlugin (cadena, (int) a["desde"], (int) a["hacia"]); return {}; }
        if (cmd == "cadena:editor")   { abrirEditor (cadena, indice, titulo); return {}; }

        if (cmd == "cadena:bypass")
        {
            if (! isPositiveAndBelow (indice, (int) cadena.ranuras.size()))
                throw ErrorMotor { "Plugin inválido." };

            cadena.ranuras[(size_t) indice]->bypass = (bool) a["valor"];
            return {};
        }
    }

    if (cmd == "rack:guardar")  { guardarRack (File (a["archivo"].toString())); return {}; }
    if (cmd == "rack:cargar")   { cargarRack (File (a["archivo"].toString())); return {}; }

    if (cmd == "rack:limpiar")
    {
        for (auto& v : vivos)
        {
            vaciarCadena (v->cadena);
            v->activo = false;
        }

        return {};
    }

    if (cmd == "pistas:nueva")
    {
        if (grabando.load())
            throw ErrorMotor { "Detené la grabación antes de agregar pistas." };

        const int entrada = (int) a["entrada"];

        if (! isPositiveAndBelow (entrada, jmax (1, numEntradasActivas)))
            throw ErrorMotor { "Elegí de qué entrada viene el sonido." };

        asegurarSesion();
        auto nombre = a["nombre"].toString().trim();

        if (nombre.isEmpty())
            nombre = "Entrada " + String (entrada + 1);

        auto& p = crearPistaVacia (entrada, nombre);
        guardarSesion();
        return p.id;
    }

    if (cmd == "pistas:todasLasEntradas")
    {
        if (grabando.load())
            throw ErrorMotor { "Detené la grabación antes de agregar pistas." };

        if (numEntradasActivas == 0)
            throw ErrorMotor { "No hay entradas de audio. Elegí tu interfaz en la pestaña Configuración." };

        asegurarSesion();
        const auto* nombres = a["nombres"].getArray();

        for (int i = 0; i < numEntradasActivas; ++i)
        {
            bool yaEsta = false;

            for (auto& p : pistas)
                yaEsta = yaEsta || (p->entrada == i && p->lector == nullptr && p->armada.load());

            if (yaEsta)
                continue;

            String nombre;

            if (nombres != nullptr && i < nombres->size())
                nombre = (*nombres)[i].toString().trim();

            crearPistaVacia (i, nombre.isNotEmpty() ? nombre : "Entrada " + String (i + 1));
        }

        guardarSesion();
        return {};
    }

    if (cmd == "transporte:grabar")      { iniciarGrabacion(); return {}; }
    if (cmd == "transporte:detener")
    {
        const bool estabaAndando = reproduciendo.load() || grabando.load();
        detenerTransporte();

        if (estabaAndando)
            posicion = inicioReproduccion;

        return {};
    }

    if (cmd == "transporte:reproducir")
    {
        if (posicion.load() >= longitudSesion())
            posicion = 0;

        inicioReproduccion = posicion.load();
        reproduciendo = true;
        return {};
    }

    if (cmd == "transporte:ir")
    {
        if (grabando.load())
            throw ErrorMotor { "No se puede mover el cursor mientras se graba." };

        posicion = (int64) jmax (0.0, (double) a["segundos"] * sampleRate);
        return {};
    }

    if (cmd.startsWith ("pista:"))
    {
        if (cmd == "pista:formas")
        {
            Array<var> formas;

            for (auto& p : pistas)
            {
                var f = objeto();
                poner (f, "id", p->id);
                formas.add (f);
            }

            for (auto& p : pistas)
                if (p->lector != nullptr)
                    calcularForma (p->id, p->archivo);

            return formas;
        }

        auto* p = pistaPorId ((int) a["pista"]);

        if (p == nullptr)
            throw ErrorMotor { "Pista inválida." };

        if (cmd == "pista:volumen")
        {
            p->volumenDb = (float) (double) a["valor"];
            p->ganancia = p->volumenDb <= -60.0f ? 0.0f : Decibels::decibelsToGain (p->volumenDb);
        }
        else if (cmd == "pista:pan")      p->pan = (float) (double) a["valor"];
        else if (cmd == "pista:mute")     p->mute = (bool) a["valor"];
        else if (cmd == "pista:solo")     p->solo = (bool) a["valor"];
        else if (cmd == "pista:salida")   p->salida = (int) a["valor"];
        else if (cmd == "pista:nombre")   p->nombre = a["valor"].toString();
        else if (cmd == "pista:eliminar")
        {
            if (p->grabador != nullptr)
                throw ErrorMotor { "Esta pista se está grabando. Detené la grabación primero." };

            quitarPista (p->id);
        }
        else if (cmd == "pista:armar")
        {
            if (grabando.load())
                throw ErrorMotor { "No se puede cambiar mientras se graba." };

            if (p->lector != nullptr && (bool) a["valor"])
                throw ErrorMotor { "Esta pista ya está grabada. Para grabar otra cosa encima, agregá una pista nueva." };

            p->armada = (bool) a["valor"];
        }
        else if (cmd == "pista:entrada")
        {
            if (grabando.load())
                throw ErrorMotor { "No se puede cambiar mientras se graba." };

            p->entrada = (int) a["valor"];
        }
        else if (cmd == "pista:regrabar")
        {
            if (grabando.load())
                throw ErrorMotor { "Detené la grabación primero." };

            if (p->entrada < 0)
                p->entrada = 0;

            File anterior;

            {
                const ScopedLock sl (lockAudio);
                anterior = p->archivo;
                p->lector.reset();
                p->archivo = File();
                p->longitud = 0;
                p->desplazamiento = 0;
            }

            if (anterior.existsAsFile() && anterior.isAChildOf (carpetaSesion))
                anterior.moveToTrash();

            p->armada = true;
            guardarSesion();
        }

        return {};
    }

    if (cmd == "master:volumen")
    {
        masterDb = (float) (double) a["valor"];
        masterGanancia = masterDb <= -60.0f ? 0.0f : Decibels::decibelsToGain (masterDb);
        return {};
    }

    if (cmd == "master:salida")
    {
        masterSalida = jmax (0, (int) a["valor"]);
        masterSalidaElegida = true;
        return {};
    }

    if (cmd == "sesion:nueva")
    {
        const auto ruta = a["carpeta"].toString();
        const auto carpeta = ruta.isNotEmpty() ? File (ruta)
                                               : File::getSpecialLocation (File::userDocumentsDirectory)
                                                     .getChildFile ("OpenStage").getChildFile ("Sesiones");
        carpeta.createDirectory();
        nuevaSesion (carpeta, a["nombre"].toString());
        return {};
    }

    if (cmd == "sesion:abrir")
    {
        abrirSesion (File (a["archivo"].toString()));
        return {};
    }

    if (cmd == "sesion:guardar")
    {
        asegurarSesion();
        guardarSesion();
        return carpetaSesion.getChildFile (archivoSesion).getFullPathName();
    }

    if (cmd == "sesion:importar")
    {
        asegurarSesion();

        if (auto* lista = a["archivos"].getArray())
            for (auto& ruta : *lista)
            {
                const File f (ruta.toString());
                auto& p = agregarPista (f, 0, f.getFileNameWithoutExtension());
                ignoreUnused (p);
            }

        guardarSesion();
        return {};
    }

    if (cmd == "exportar")
    {
        exportarMezcla (File (a["archivo"].toString()));
        return {};
    }

    if (cmd == "salir")
    {
        MessageManager::callAsync ([] { JUCEApplicationBase::quit(); });
        return {};
    }

    throw ErrorMotor { "Comando desconocido: " + cmd };
}

//==============================================================================
var Motor::describirCadena (const Cadena& cadena)
{
    Array<var> lista;

    for (auto& r : cadena.ranuras)
    {
        var item = objeto();
        poner (item, "nombre", r->descripcion.name);
        poner (item, "fabricante", r->descripcion.manufacturerName);
        poner (item, "bypass", r->bypass.load());
        poner (item, "latenciaMs", r->plugin != nullptr ? redondear (r->plugin->getLatencySamples() * 1000.0 / sampleRate, 10.0) : 0.0);
        lista.add (item);
    }

    return lista;
}

var Motor::describirDispositivo()
{
    var d = objeto();
    auto* dispositivo = dispositivos.getCurrentAudioDevice();
    poner (d, "conectado", dispositivo != nullptr);
    poner (d, "tipo", dispositivos.getCurrentAudioDeviceType());

    if (dispositivo == nullptr)
        return d;

    const auto setup = dispositivos.getAudioDeviceSetup();
    poner (d, "nombre", dispositivo->getName());
    poner (d, "nombreEntrada", setup.inputDeviceName);
    poner (d, "nombreSalida", setup.outputDeviceName);
    poner (d, "sampleRate", dispositivo->getCurrentSampleRate());
    poner (d, "bloque", dispositivo->getCurrentBufferSizeSamples());
    poner (d, "tienePanel", dispositivo->hasControlPanel());

    const double latencia = (dispositivo->getInputLatencyInSamples() + dispositivo->getOutputLatencyInSamples())
                            * 1000.0 / jmax (1.0, dispositivo->getCurrentSampleRate());
    poner (d, "latenciaMs", redondear (latencia, 10.0));

    Array<var> tasas, bloques, entradas, salidas;

    for (auto t : dispositivo->getAvailableSampleRates())  tasas.add (t);
    for (auto b : dispositivo->getAvailableBufferSizes())  bloques.add (b);

    const auto nombresEntrada = dispositivo->getInputChannelNames();
    const auto nombresSalida = dispositivo->getOutputChannelNames();

    for (int i = 0; i < numEntradasActivas && i < nombresEntrada.size(); ++i)  entradas.add (nombresEntrada[i]);
    for (int i = 0; i < numSalidasActivas && i < nombresSalida.size(); ++i)    salidas.add (nombresSalida[i]);

    poner (d, "tasas", tasas);
    poner (d, "bloques", bloques);
    poner (d, "entradas", entradas);
    poner (d, "salidas", salidas);
    return d;
}

var Motor::listarDispositivos()
{
    Array<var> tipos;

    for (auto* tipo : dispositivos.getAvailableDeviceTypes())
    {
        tipo->scanForDevices();

        var t = objeto();
        poner (t, "tipo", tipo->getTypeName());

        Array<var> entradas, salidas;

        for (auto& n : tipo->getDeviceNames (true))   entradas.add (n);
        for (auto& n : tipo->getDeviceNames (false))  salidas.add (n);

        poner (t, "entradas", entradas);
        poner (t, "salidas", salidas);
        poner (t, "mismoDispositivo", ! tipo->hasSeparateInputsAndOutputs());
        tipos.add (t);
    }

    return tipos;
}

var Motor::estadoCompleto()
{
    var e = objeto();
    poner (e, "dispositivo", describirDispositivo());
    poner (e, "vivoGeneral", vivoGeneral.load());

    Array<var> canales;

    for (int i = 0; i < numEntradasActivas; ++i)
    {
        auto& v = *vivos[(size_t) i];
        var c = objeto();
        poner (c, "indice", i);
        poner (c, "activo", v.activo.load());
        poner (c, "plugins", describirCadena (v.cadena));
        poner (c, "latenciaMs", redondear (v.cadena.latenciaMuestras() * 1000.0 / sampleRate, 10.0));
        canales.add (c);
    }

    poner (e, "vivos", canales);

    Array<var> listaPistas;

    for (auto& p : pistas)
    {
        var item = objeto();
        poner (item, "id", p->id);
        poner (item, "nombre", p->nombre);
        poner (item, "archivo", p->archivo.getFileName());
        poner (item, "inicio", redondear ((double) p->desplazamiento / sampleRate));
        poner (item, "duracion", redondear ((double) p->longitud / sampleRate));
        poner (item, "volumenDb", p->volumenDb);
        poner (item, "pan", p->pan.load());
        poner (item, "mute", p->mute.load());
        poner (item, "solo", p->solo.load());
        poner (item, "salida", p->salida.load());
        poner (item, "plugins", describirCadena (p->cadena));
        poner (item, "entrada", p->entrada);
        poner (item, "armada", p->armada.load());
        poner (item, "tieneAudio", p->lector != nullptr);
        poner (item, "grabandoAhora", p->grabador != nullptr);
        listaPistas.add (item);
    }

    poner (e, "pistas", listaPistas);

    var sesion = objeto();
    poner (sesion, "nombre", nombreSesion);
    poner (sesion, "carpeta", carpetaSesion.getFullPathName());
    poner (sesion, "duracion", redondear ((double) longitudSesion() / sampleRate));
    poner (e, "sesion", sesion);

    var master = objeto();
    poner (master, "volumenDb", masterDb);
    poner (master, "salida", masterSalida.load());
    poner (e, "master", master);

    poner (e, "reproduciendo", reproduciendo.load());
    poner (e, "grabando", grabando.load());
    poner (e, "inicioGrabacion", redondear ((double) inicioGrabacion / sampleRate));
    poner (e, "escaneando", escaneando.load());
    poner (e, "renderizando", renderizando.load());
    poner (e, "totalPlugins", pluginsConocidos.size());
    return e;
}

//==============================================================================
void Motor::configurarDispositivo (const var& a)
{
    const auto tipo = a["tipo"].toString();

    if (tipo.isNotEmpty() && tipo != dispositivos.getCurrentAudioDeviceType())
        dispositivos.setCurrentAudioDeviceType (tipo, true);

    auto setup = dispositivos.getAudioDeviceSetup();

    if (a.hasProperty ("entrada"))     setup.inputDeviceName = a["entrada"].toString();
    if (a.hasProperty ("salida"))      setup.outputDeviceName = a["salida"].toString();
    if (a.hasProperty ("sampleRate"))  setup.sampleRate = (double) a["sampleRate"];
    if (a.hasProperty ("bloque"))      setup.bufferSize = (int) a["bloque"];

    setup.useDefaultInputChannels = false;
    setup.useDefaultOutputChannels = false;
    setup.inputChannels.clear();
    setup.outputChannels.clear();
    setup.inputChannels.setRange (0, 64, true);
    setup.outputChannels.setRange (0, 64, true);

    const auto error = dispositivos.setAudioDeviceSetup (setup, true);

    if (error.isNotEmpty())
        throw ErrorMotor { "No se pudo abrir la interfaz de audio: " + error };

    guardarDispositivo();
}

void Motor::guardarDispositivo()
{
    if (auto xml = dispositivos.createStateXml())
        xml->writeTo (carpetaDatos().getChildFile ("dispositivo.xml"));
}

//==============================================================================
void Motor::cargarListaPlugins()
{
    pluginsConocidos.clear();

    if (auto xml = parseXML (carpetaDatos().getChildFile ("plugins.xml")))
    {
        for (auto* hijo : xml->getChildIterator())
        {
            PluginDescription d;

            if (d.loadFromXml (*hijo))
                pluginsConocidos.add (d);
        }
    }
}

void Motor::guardarListaPlugins()
{
    XmlElement raiz ("PLUGINS");

    for (auto& d : pluginsConocidos)
        raiz.addChildElement (d.createXml().release());

    raiz.writeTo (carpetaDatos().getChildFile ("plugins.xml"));
}

var Motor::listarPlugins()
{
    Array<PluginDescription> ordenados (pluginsConocidos);
    std::sort (ordenados.begin(), ordenados.end(), [] (const PluginDescription& x, const PluginDescription& y)
    {
        return x.name.compareIgnoreCase (y.name) < 0;
    });

    Array<var> lista;

    for (auto& d : ordenados)
    {
        var item = objeto();
        poner (item, "id", d.createIdentifierString());
        poner (item, "nombre", d.name);
        poner (item, "fabricante", d.manufacturerName);
        poner (item, "categoria", d.category);
        poner (item, "formato", d.pluginFormatName);
        poner (item, "instrumento", d.isInstrument);
        lista.add (item);
    }

    return lista;
}

void Motor::iniciarEscaneo()
{
    if (escaneando.load())
        throw ErrorMotor { "Ya hay una búsqueda de plugins en curso." };

    escaneando = true;
    hiloEscaneo = std::make_unique<HiloEscaneo> (*this);
    hiloEscaneo->startThread();
}

void Motor::terminarEscaneo (const Array<PluginDescription>& encontrados, const StringArray& fallidos)
{
    if (hiloEscaneo != nullptr)
        hiloEscaneo->stopThread (2000);

    pluginsConocidos = encontrados;
    guardarListaPlugins();
    escaneando = false;

    var fin = objeto();
    poner (fin, "evt", "escaneoFin");
    poner (fin, "total", encontrados.size());

    Array<var> listaFallidos;

    for (auto& f : fallidos)
        listaFallidos.add (f);

    poner (fin, "fallidos", listaFallidos);
    emitir (fin);
    emitirEstado();
}

const PluginDescription* Motor::buscarDescripcion (const String& id) const
{
    for (auto& d : pluginsConocidos)
        if (d.createIdentifierString() == id)
            return &d;

    return nullptr;
}

Cadena& Motor::cadenaDe (const var& a, String& titulo)
{
    if (a["tipo"].toString() == "vivo")
    {
        const int i = (int) a["indice"];

        if (! isPositiveAndBelow (i, (int) vivos.size()))
            throw ErrorMotor { "Canal inválido." };

        titulo = "Canal " + String (i + 1);
        return vivos[(size_t) i]->cadena;
    }

    auto* p = pistaPorId ((int) a["pista"]);

    if (p == nullptr)
        throw ErrorMotor { "Pista inválida." };

    titulo = p->nombre;
    return p->cadena;
}

void Motor::prepararPlugin (AudioPluginInstance& p)
{
    auto disposicion = p.getBusesLayout();

    if (! disposicion.inputBuses.isEmpty())
        disposicion.inputBuses.getReference (0) = AudioChannelSet::stereo();

    if (! disposicion.outputBuses.isEmpty())
        disposicion.outputBuses.getReference (0) = AudioChannelSet::stereo();

    if (p.checkBusesLayoutSupported (disposicion))
        p.setBusesLayout (disposicion);

    p.prepareToPlay (sampleRate, tamBloque);
}

Ranura& Motor::agregarPlugin (Cadena& cadena, const PluginDescription& d, const String& estadoBase64, bool bypass)
{
    String error;
    auto plugin = formatosPlugin.createPluginInstance (d, sampleRate, tamBloque, error);

    if (plugin == nullptr)
        throw ErrorMotor { "No se pudo abrir " + d.name + ": " + error };

    prepararPlugin (*plugin);

    if (estadoBase64.isNotEmpty())
    {
        MemoryBlock datos;

        if (datos.fromBase64Encoding (estadoBase64))
            plugin->setStateInformation (datos.getData(), (int) datos.getSize());
    }

    auto ranura = std::make_unique<Ranura>();
    ranura->descripcion = d;
    ranura->plugin = std::move (plugin);
    ranura->bypass = bypass;

    auto& referencia = *ranura;
    const ScopedLock sl (lockAudio);
    cadena.ranuras.push_back (std::move (ranura));
    return referencia;
}

void Motor::quitarPlugin (Cadena& cadena, int indice)
{
    if (! isPositiveAndBelow (indice, (int) cadena.ranuras.size()))
        throw ErrorMotor { "Plugin inválido." };

    std::unique_ptr<Ranura> quitada;

    {
        const ScopedLock sl (lockAudio);
        quitada = std::move (cadena.ranuras[(size_t) indice]);
        cadena.ranuras.erase (cadena.ranuras.begin() + indice);
    }

    quitada->ventana.reset();
    quitada.reset();
}

void Motor::moverPlugin (Cadena& cadena, int desde, int hacia)
{
    const int total = (int) cadena.ranuras.size();

    if (! isPositiveAndBelow (desde, total) || ! isPositiveAndBelow (hacia, total))
        throw ErrorMotor { "Posición inválida." };

    const ScopedLock sl (lockAudio);
    auto ranura = std::move (cadena.ranuras[(size_t) desde]);
    cadena.ranuras.erase (cadena.ranuras.begin() + desde);
    cadena.ranuras.insert (cadena.ranuras.begin() + hacia, std::move (ranura));
}

void Motor::abrirEditor (Cadena& cadena, int indice, const String& titulo)
{
    if (! isPositiveAndBelow (indice, (int) cadena.ranuras.size()))
        throw ErrorMotor { "Plugin inválido." };

    auto& r = *cadena.ranuras[(size_t) indice];

    if (r.ventana == nullptr)
    {
        r.ventana = std::make_unique<VentanaPlugin> (*r.plugin, titulo + " · " + r.descripcion.name);
    }
    else
    {
        r.ventana->setVisible (true);
        r.ventana->toFront (true);
    }
}

var Motor::serializarCadena (const Cadena& cadena)
{
    Array<var> lista;

    for (auto& r : cadena.ranuras)
    {
        var item = objeto();
        poner (item, "nombre", r->descripcion.name);
        poner (item, "descripcion", r->descripcion.createXml()->toString (XmlElement::TextFormat().singleLine().withoutHeader()));
        poner (item, "bypass", r->bypass.load());

        MemoryBlock datos;

        if (r->plugin != nullptr)
            r->plugin->getStateInformation (datos);

        poner (item, "estado", datos.toBase64Encoding());
        lista.add (item);
    }

    return lista;
}

void Motor::restaurarCadena (Cadena& cadena, const var& lista)
{
    if (auto* items = lista.getArray())
    {
        for (auto& item : *items)
        {
            PluginDescription d;
            const auto xml = parseXML (item["descripcion"].toString());

            if (xml == nullptr || ! d.loadFromXml (*xml))
                continue;

            try
            {
                agregarPlugin (cadena, d, item["estado"].toString(), (bool) item["bypass"]);
            }
            catch (const ErrorMotor& e)
            {
                var aviso = objeto();
                poner (aviso, "evt", "aviso");
                poner (aviso, "mensaje", e.mensaje);
                emitir (aviso);
            }
        }
    }
}

void Motor::vaciarCadena (Cadena& cadena)
{
    std::vector<std::unique_ptr<Ranura>> quitadas;

    {
        const ScopedLock sl (lockAudio);
        quitadas.swap (cadena.ranuras);
    }

    for (auto& r : quitadas)
        r->ventana.reset();

    quitadas.clear();
}

//==============================================================================
void Motor::guardarRack (const File& archivo)
{
    var rack = objeto();
    poner (rack, "version", 1);
    poner (rack, "vivoGeneral", vivoGeneral.load());

    Array<var> canales;

    for (size_t i = 0; i < vivos.size(); ++i)
    {
        auto& v = *vivos[i];

        if (v.cadena.ranuras.empty() && ! v.activo.load())
            continue;

        var c = objeto();
        poner (c, "indice", (int) i);
        poner (c, "activo", v.activo.load());
        poner (c, "plugins", serializarCadena (v.cadena));
        canales.add (c);
    }

    poner (rack, "canales", canales);
    archivo.getParentDirectory().createDirectory();
    archivo.replaceWithText (JSON::toString (rack));
}

void Motor::cargarRack (const File& archivo)
{
    if (! archivo.existsAsFile())
        return;

    const auto rack = JSON::parse (archivo);

    if (! rack.isObject())
        throw ErrorMotor { "El archivo de rack no es válido." };

    for (auto& v : vivos)
    {
        vaciarCadena (v->cadena);
        v->activo = false;
    }

    if (rack.hasProperty ("vivoGeneral"))
        vivoGeneral = (bool) rack["vivoGeneral"];

    if (auto* canales = rack["canales"].getArray())
    {
        for (auto& c : *canales)
        {
            const int i = (int) c["indice"];

            if (! isPositiveAndBelow (i, (int) vivos.size()))
                continue;

            restaurarCadena (vivos[(size_t) i]->cadena, c["plugins"]);
            vivos[(size_t) i]->activo = (bool) c["activo"];
        }
    }
}

//==============================================================================
void Motor::asegurarSesion()
{
    if (carpetaSesion.isDirectory())
        return;

    const auto carpetaBase = File::getSpecialLocation (File::userDocumentsDirectory)
                                 .getChildFile ("OpenStage").getChildFile ("Sesiones");
    nuevaSesion (carpetaBase, "Sesion " + Time::getCurrentTime().formatted ("%Y-%m-%d %H-%M"));
}

void Motor::nuevaSesion (const File& carpetaPadre, const String& nombre)
{
    detenerTransporte();

    while (! pistas.empty())
        quitarPista (pistas.back()->id);

    const auto nombreLimpio = File::createLegalFileName (nombre.isNotEmpty() ? nombre : "Sesion");
    carpetaSesion = carpetaPadre.getChildFile (nombreLimpio).getNonexistentSibling (false);

    if (! carpetaSesion.createDirectory())
        throw ErrorMotor { "No se pudo crear la carpeta de la sesión." };

    nombreSesion = carpetaSesion.getFileName();
    numeroToma = 0;
    posicion = 0;
    guardarSesion();
}

void Motor::guardarSesion()
{
    if (! carpetaSesion.isDirectory())
        return;

    var s = objeto();
    poner (s, "version", 1);
    poner (s, "nombre", nombreSesion);
    poner (s, "sampleRate", sampleRate);
    poner (s, "masterDb", masterDb);
    poner (s, "masterSalida", masterSalida.load());
    poner (s, "numeroToma", numeroToma);

    Array<var> lista;

    for (auto& p : pistas)
    {
        var item = objeto();
        poner (item, "nombre", p->nombre);
        if (p->lector == nullptr)
            poner (item, "archivo", String());
        else
            poner (item, "archivo", p->archivo.isAChildOf (carpetaSesion) ? p->archivo.getRelativePathFrom (carpetaSesion)
                                                                           : p->archivo.getFullPathName());

        poner (item, "entrada", p->entrada);
        poner (item, "armada", p->armada.load());
        poner (item, "desplazamiento", p->desplazamiento);
        poner (item, "volumenDb", p->volumenDb);
        poner (item, "pan", p->pan.load());
        poner (item, "mute", p->mute.load());
        poner (item, "solo", p->solo.load());
        poner (item, "salida", p->salida.load());
        poner (item, "plugins", serializarCadena (p->cadena));
        lista.add (item);
    }

    poner (s, "pistas", lista);
    carpetaSesion.getChildFile (archivoSesion).replaceWithText (JSON::toString (s));
}

void Motor::abrirSesion (const File& archivo)
{
    const auto s = JSON::parse (archivo);

    if (! s.isObject())
        throw ErrorMotor { "El archivo de sesión no es válido." };

    detenerTransporte();

    while (! pistas.empty())
        quitarPista (pistas.back()->id);

    carpetaSesion = archivo.getParentDirectory();
    nombreSesion = s["nombre"].toString().isNotEmpty() ? s["nombre"].toString() : carpetaSesion.getFileName();
    numeroToma = (int) s["numeroToma"];
    masterDb = (float) (double) s["masterDb"];
    masterGanancia = masterDb <= -60.0f ? 0.0f : Decibels::decibelsToGain (masterDb);
    masterSalida = (int) s["masterSalida"];
    masterSalidaElegida = true;
    posicion = 0;

    if (auto* lista = s["pistas"].getArray())
    {
        for (auto& item : *lista)
        {
            const auto ruta = item["archivo"].toString();
            const int entrada = item.hasProperty ("entrada") ? (int) item["entrada"] : -1;

            if (ruta.isEmpty())
            {
                auto& p = crearPistaVacia (jmax (0, entrada), item["nombre"].toString());
                p.armada = (bool) item["armada"];
                continue;
            }

            const File f = File::isAbsolutePath (ruta) ? File (ruta) : carpetaSesion.getChildFile (ruta);

            if (! f.existsAsFile())
            {
                var aviso = objeto();
                poner (aviso, "evt", "aviso");
                poner (aviso, "mensaje", "No se encontró el archivo de audio: " + f.getFullPathName());
                emitir (aviso);
                continue;
            }

            try
            {
                auto& p = agregarPista (f, (int64) item["desplazamiento"], item["nombre"].toString());
                p.entrada = entrada;
                p.volumenDb = (float) (double) item["volumenDb"];
                p.ganancia = p.volumenDb <= -60.0f ? 0.0f : Decibels::decibelsToGain (p.volumenDb);
                p.pan = (float) (double) item["pan"];
                p.mute = (bool) item["mute"];
                p.solo = (bool) item["solo"];
                p.salida = (int) item["salida"];
                restaurarCadena (p.cadena, item["plugins"]);
            }
            catch (const ErrorMotor& e)
            {
                var aviso = objeto();
                poner (aviso, "evt", "aviso");
                poner (aviso, "mensaje", e.mensaje);
                emitir (aviso);
            }
        }
    }
}

void Motor::iniciarGrabacion()
{
    if (grabando.load())
        return;

    if (renderizando.load())
        throw ErrorMotor { "Esperá a que termine la exportación." };

    asegurarSesion();
    ++numeroToma;

    std::vector<std::pair<Pista*, std::unique_ptr<AudioFormatWriter::ThreadedWriter>>> escritores;
    WavAudioFormat wav;
    bool hayEntradaInvalida = false;

    for (auto& pista : pistas)
    {
        auto& p = *pista;

        if (! p.armada.load() || p.lector != nullptr)
            continue;

        if (! isPositiveAndBelow (p.entrada, numEntradasActivas))
        {
            hayEntradaInvalida = true;
            continue;
        }

        const auto archivo = carpetaSesion.getChildFile (File::createLegalFileName (p.nombre) + " - Toma " + String (numeroToma) + ".wav")
                                          .getNonexistentSibling();
        std::unique_ptr<OutputStream> salida = archivo.createOutputStream();

        if (salida == nullptr)
            throw ErrorMotor { "No se pudo crear " + archivo.getFullPathName() };

        auto opciones = AudioFormatWriterOptions{}.withSampleRate (sampleRate).withNumChannels (1).withBitsPerSample (24);
        auto escritor = wav.createWriterFor (salida, opciones);

        if (escritor == nullptr)
            throw ErrorMotor { "No se pudo crear el archivo WAV." };

        p.archivoGrabacion = archivo;
        escritores.emplace_back (&p, std::make_unique<AudioFormatWriter::ThreadedWriter> (escritor.release(), hiloEscritura,
                                                                                            (int) (sampleRate * 4)));
    }

    if (escritores.empty())
    {
        --numeroToma;

        if (hayEntradaInvalida)
            throw ErrorMotor { "Las pistas listas para grabar usan entradas que tu interfaz no tiene. Revisá la pestaña Configuración." };

        throw ErrorMotor { "No hay ninguna pista lista para grabar. Tocá «+ Agregar pista» primero." };
    }

    const ScopedLock sl (lockAudio);

    for (auto& [pista, escritor] : escritores)
        pista->grabador = std::move (escritor);

    inicioGrabacion = posicion.load();
    inicioReproduccion = inicioGrabacion;
    grabando = true;
    reproduciendo = true;
}

void Motor::detenerTransporte()
{
    std::vector<std::unique_ptr<AudioFormatWriter::ThreadedWriter>> escritores;
    std::vector<Pista*> grabadas;

    {
        const ScopedLock sl (lockAudio);
        grabando = false;
        reproduciendo = false;

        for (auto& p : pistas)
        {
            if (p->grabador != nullptr)
            {
                escritores.push_back (std::move (p->grabador));
                grabadas.push_back (p.get());
            }
        }
    }

    escritores.clear();

    for (auto* p : grabadas)
    {
        const auto archivo = p->archivoGrabacion;
        p->archivoGrabacion = File();

        if (archivo.getSize() < 1024)
        {
            archivo.deleteFile();
            continue;
        }

        try
        {
            cargarAudio (*p, archivo, inicioGrabacion);
            p->armada = false;
        }
        catch (const ErrorMotor&) {}
    }

    if (! grabadas.empty())
        guardarSesion();
}

void Motor::cargarAudio (Pista& p, const File& archivo, int64 desplazamiento)
{
    auto* lector = formatosAudio.createReaderFor (archivo);

    if (lector == nullptr)
        throw ErrorMotor { "No se pudo abrir el audio: " + archivo.getFileName() };

    const auto longitud = lector->lengthInSamples;
    auto* buffer = new BufferingAudioReader (lector, hiloLectura, (int) (sampleRate * 4));
    buffer->setReadTimeout (0);
    std::unique_ptr<AudioFormatReader> nuevo (buffer);

    {
        const ScopedLock sl (lockAudio);
        p.archivo = archivo;
        p.desplazamiento = desplazamiento;
        p.longitud = longitud;
        p.lector = std::move (nuevo);
    }

    calcularForma (p.id, archivo);
}

Pista& Motor::crearPistaVacia (int entrada, const String& nombre)
{
    auto pista = std::make_unique<Pista>();
    pista->id = siguienteIdPista++;
    pista->nombre = nombre;
    pista->entrada = entrada;
    pista->armada = true;

    auto& referencia = *pista;

    {
        const ScopedLock sl (lockAudio);
        pistas.push_back (std::move (pista));
    }

    return referencia;
}

Pista& Motor::agregarPista (const File& archivo, int64 desplazamiento, const String& nombre)
{
    auto& p = crearPistaVacia (-1, nombre);
    p.armada = false;

    try
    {
        cargarAudio (p, archivo, desplazamiento);
    }
    catch (...)
    {
        quitarPista (p.id);
        throw;
    }

    return p;
}

Pista* Motor::pistaPorId (int id)
{
    for (auto& p : pistas)
        if (p->id == id)
            return p.get();

    return nullptr;
}

void Motor::quitarPista (int id)
{
    std::unique_ptr<Pista> quitada;

    {
        const ScopedLock sl (lockAudio);

        for (auto it = pistas.begin(); it != pistas.end(); ++it)
        {
            if ((*it)->id == id)
            {
                quitada = std::move (*it);
                pistas.erase (it);
                break;
            }
        }
    }

    if (quitada != nullptr)
        vaciarCadena (quitada->cadena);
}

void Motor::calcularForma (int id, const File& archivo)
{
    poolTareas.addJob ([id, archivo]
    {
        AudioFormatManager formatos;
        formatos.registerBasicFormats();
        std::unique_ptr<AudioFormatReader> lector (formatos.createReaderFor (archivo));

        if (lector == nullptr)
            return;

        const int paso = jmax (1, (int) (lector->sampleRate / 20.0));
        AudioBuffer<float> buffer ((int) jmax (1u, lector->numChannels), paso);
        Array<var> picos;

        for (int64 pos = 0; pos < lector->lengthInSamples; pos += paso)
        {
            const int n = (int) jmin<int64> (paso, lector->lengthInSamples - pos);
            lector->read (&buffer, 0, n, pos, true, true);

            float maximo = 0.0f;

            for (int c = 0; c < buffer.getNumChannels(); ++c)
                maximo = jmax (maximo, buffer.getMagnitude (c, 0, n));

            picos.add (redondear (jmin (1.0f, maximo), 100.0));
        }

        var forma = objeto();
        poner (forma, "evt", "forma");
        poner (forma, "id", id);
        poner (forma, "puntosPorSegundo", lector->sampleRate / paso);
        poner (forma, "picos", picos);
        io::escribirLinea (JSON::toString (forma, true).toStdString());
    });
}

int64 Motor::longitudSesion() const
{
    int64 total = 0;

    for (auto& p : pistas)
        total = jmax (total, p->desplazamiento + p->longitud);

    return total;
}

void Motor::exportarMezcla (const File& destino)
{
    if (renderizando.load() || (hiloExportar != nullptr && hiloExportar->isThreadRunning()))
        throw ErrorMotor { "Ya hay una exportación en curso." };

    if (longitudSesion() <= 0)
        throw ErrorMotor { "Todavía no hay nada grabado para exportar." };

    detenerTransporte();
    hiloExportar = std::make_unique<HiloExportar> (*this, destino);
    hiloExportar->startThread();
}

void Motor::renderizarMezcla (const File& destino, Thread& hilo)
{
    const ScopedLock sl (lockAudio);
    renderizando = true;

    const int64 total = longitudSesion();
    String error;

    std::vector<std::unique_ptr<AudioFormatReader>> lectores;

    for (auto& p : pistas)
        lectores.emplace_back (p->lector != nullptr ? formatosAudio.createReaderFor (p->archivo) : nullptr);

    destino.deleteFile();
    std::unique_ptr<OutputStream> salida = destino.createOutputStream();
    WavAudioFormat wav;
    std::unique_ptr<AudioFormatWriter> escritor;

    if (salida != nullptr)
        escritor = wav.createWriterFor (salida, AudioFormatWriterOptions{}.withSampleRate (sampleRate)
                                                                          .withNumChannels (2)
                                                                          .withBitsPerSample (24));

    if (escritor == nullptr)
    {
        error = "No se pudo crear el archivo " + destino.getFullPathName();
    }
    else
    {
        for (auto& p : pistas)
            for (auto& r : p->cadena.ranuras)
                if (r->plugin != nullptr)
                {
                    r->plugin->setNonRealtime (true);
                    r->plugin->reset();
                }

        AudioBuffer<float> bufPista (2, tamBloque), bufMezcla (2, tamBloque), bufTrabajo (16, tamBloque);
        MidiBuffer midiLocal;

        bool haySolo = false;

        for (auto& p : pistas)
            haySolo = haySolo || p->solo.load();

        int ultimoPorcentaje = -1;

        for (int64 pos = 0; pos < total && ! hilo.threadShouldExit(); pos += tamBloque)
        {
            const int n = (int) jmin<int64> (tamBloque, total - pos);
            bufMezcla.clear();

            for (size_t i = 0; i < pistas.size(); ++i)
            {
                auto& p = *pistas[i];

                if (lectores[i] == nullptr || p.mute.load() || (haySolo && ! p.solo.load()))
                    continue;

                leerPista (*lectores[i], p, pos, n, bufPista);
                p.cadena.procesar (bufPista, n, bufTrabajo, midiLocal);

                float gi = 1.0f, gd = 1.0f;
                ganancias (p.ganancia.load(), p.pan.load(), gi, gd);
                bufMezcla.addFrom (0, 0, bufPista, 0, 0, n, gi);
                bufMezcla.addFrom (1, 0, bufPista, 1, 0, n, gd);
            }

            bufMezcla.applyGain (0, n, masterGanancia.load());
            escritor->writeFromAudioSampleBuffer (bufMezcla, 0, n);

            const int porcentaje = (int) (100 * pos / jmax<int64> (1, total));

            if (porcentaje != ultimoPorcentaje)
            {
                ultimoPorcentaje = porcentaje;
                var progreso = objeto();
                poner (progreso, "evt", "exportando");
                poner (progreso, "porcentaje", porcentaje);
                emitir (progreso);
            }
        }

        escritor.reset();

        for (auto& p : pistas)
            for (auto& r : p->cadena.ranuras)
                if (r->plugin != nullptr)
                {
                    r->plugin->setNonRealtime (false);
                    r->plugin->reset();
                }

        if (hilo.threadShouldExit())
            error = "Exportación cancelada.";
    }

    renderizando = false;

    var fin = objeto();
    poner (fin, "evt", "exportacionFin");
    poner (fin, "ok", error.isEmpty());
    poner (fin, "archivo", destino.getFullPathName());
    poner (fin, "error", error);
    emitir (fin);
}
