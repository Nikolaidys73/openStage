#pragma once

#include <juce_audio_utils/juce_audio_utils.h>

#include <atomic>
#include <memory>
#include <vector>

using namespace juce;

//==============================================================================
class VentanaPlugin final : public DocumentWindow
{
public:
    VentanaPlugin (AudioProcessor& procesador, const String& titulo);
    void closeButtonPressed() override { setVisible (false); }
};

//==============================================================================
struct Ranura
{
    PluginDescription descripcion;
    std::unique_ptr<AudioPluginInstance> plugin;
    std::unique_ptr<VentanaPlugin> ventana; // se destruye antes que el plugin
    std::atomic<bool> bypass { false };
};

struct Cadena
{
    std::vector<std::unique_ptr<Ranura>> ranuras;

    // estereo: buffer de 2 canales que entra y sale de la cadena
    void procesar (AudioBuffer<float>& estereo, int numMuestras, AudioBuffer<float>& trabajo, MidiBuffer& midi);
    int latenciaMuestras() const;
};

struct CanalVivo
{
    Cadena cadena;
    std::atomic<bool> activo { false };
    std::atomic<float> picoEntrada { 0.0f };
    std::atomic<float> picoSalida { 0.0f };
};

struct Pista
{
    int id = 0;
    String nombre;
    File archivo;
    int64 desplazamiento = 0;
    int64 longitud = 0;
    std::unique_ptr<AudioFormatReader> lector; // nullptr = pista vacía, todavía sin grabar
    int entrada = -1;                          // entrada de la interfaz desde la que graba
    std::atomic<bool> armada { false };
    std::unique_ptr<AudioFormatWriter::ThreadedWriter> grabador;
    File archivoGrabacion;
    Cadena cadena;
    float volumenDb = 0.0f;
    std::atomic<float> ganancia { 1.0f };
    std::atomic<float> pan { 0.5f };
    std::atomic<bool> mute { false };
    std::atomic<bool> solo { false };
    std::atomic<int> salida { -1 }; // -1 = master estéreo, n = salida directa n
    std::atomic<float> pico { 0.0f };
};

//==============================================================================
class Motor final : public AudioIODeviceCallback,
                    private Timer
{
public:
    Motor();
    ~Motor() override;

    static Motor* instancia;

    void procesarLinea (const String& linea);

    // AudioIODeviceCallback
    void audioDeviceIOCallbackWithContext (const float* const* entradas, int numEntradas,
                                           float* const* salidas, int numSalidas,
                                           int numMuestras, const AudioIODeviceCallbackContext&) override;
    void audioDeviceAboutToStart (AudioIODevice*) override;
    void audioDeviceStopped() override {}

    // Modo proceso hijo: analiza un solo archivo de plugin y guarda su descripción como XML.
    // Se corre en otro proceso para que un plugin defectuoso no cierre el motor.
    static void escanearUnArchivo (const String& formato, const String& ruta, const String& archivoSalida);

    void terminarEscaneo (const Array<PluginDescription>& encontrados, const StringArray& fallidos);
    void renderizarMezcla (const File& destino, Thread& hilo);

private:
    struct ErrorMotor { String mensaje; };

    void timerCallback() override;

    var ejecutar (const String& cmd, const var& a);
    void emitir (const var& v);
    void emitirEstado();

    // Estado
    var estadoCompleto();
    var describirCadena (const Cadena&);
    var describirDispositivo();
    var listarDispositivos();
    var listarPlugins();

    // Dispositivo
    void configurarDispositivo (const var& a);
    void guardarDispositivo();

    // Plugins
    void cargarListaPlugins();
    void guardarListaPlugins();
    void iniciarEscaneo();
    const PluginDescription* buscarDescripcion (const String& id) const;
    Cadena& cadenaDe (const var& a, String& titulo);
    Ranura& agregarPlugin (Cadena&, const PluginDescription&, const String& estadoBase64 = {}, bool bypass = false);
    void prepararPlugin (AudioPluginInstance&);
    void quitarPlugin (Cadena&, int indice);
    void moverPlugin (Cadena&, int desde, int hacia);
    void abrirEditor (Cadena&, int indice, const String& titulo);
    var serializarCadena (const Cadena&);
    void restaurarCadena (Cadena&, const var& lista);
    void vaciarCadena (Cadena&);

    // Rack en vivo
    void guardarRack (const File&);
    void cargarRack (const File&);

    // Grabador / sesión
    void asegurarSesion();
    void nuevaSesion (const File& carpeta, const String& nombre);
    void guardarSesion();
    void abrirSesion (const File& archivo);
    void iniciarGrabacion();
    void detenerTransporte();
    Pista& agregarPista (const File& archivo, int64 desplazamiento, const String& nombre);
    Pista& crearPistaVacia (int entrada, const String& nombre);
    void cargarAudio (Pista&, const File& archivo, int64 desplazamiento);
    Pista* pistaPorId (int id);
    void quitarPista (int id);
    void calcularForma (int id, const File& archivo);
    int64 longitudSesion() const;
    void exportarMezcla (const File& destino);

    static void leerPista (AudioFormatReader& lector, const Pista& p, int64 posicion, int numMuestras, AudioBuffer<float>& destino);

    File carpetaDatos() const;

    //==============================================================================
    AudioDeviceManager dispositivos;
    AudioPluginFormatManager formatosPlugin;
    AudioFormatManager formatosAudio;
    Array<PluginDescription> pluginsConocidos;

    CriticalSection lockAudio;
    std::vector<std::unique_ptr<CanalVivo>> vivos;
    std::vector<std::unique_ptr<Pista>> pistas;

    TimeSliceThread hiloLectura { "XAir lectura" };
    TimeSliceThread hiloEscritura { "XAir escritura" };
    ThreadPool poolTareas { 2 };
    std::unique_ptr<Thread> hiloEscaneo;
    std::unique_ptr<Thread> hiloExportar;

    std::atomic<bool> vivoGeneral { true };
    std::atomic<bool> reproduciendo { false };
    std::atomic<bool> grabando { false };
    std::atomic<bool> renderizando { false };
    std::atomic<bool> escaneando { false };
    std::atomic<int64> posicion { 0 };
    std::atomic<float> masterGanancia { 1.0f };
    float masterDb = 0.0f;
    std::atomic<int> masterSalida { 0 };
    bool masterSalidaElegida = false;
    int64 inicioReproduccion = 0;
    std::atomic<float> picoMasterL { 0.0f }, picoMasterR { 0.0f };

    double sampleRate = 48000.0;
    int tamBloque = 512;
    int numEntradasActivas = 0;
    int numSalidasActivas = 0;

    AudioBuffer<float> trabajo, estereo, mezcla;
    MidiBuffer midi;

    File carpetaSesion;
    String nombreSesion;
    int siguienteIdPista = 1;
    int numeroToma = 0;
    int64 inicioGrabacion = 0;

    friend class HiloEscaneo;
    friend class HiloExportar;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Motor)
};
