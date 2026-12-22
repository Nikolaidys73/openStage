#pragma once

#include <string>

// Comunicación con la app de Electron: una línea JSON por mensaje por stdin/stdout.
namespace io
{
    void iniciar();
    void escribirLinea (const std::string& linea);
    bool leerLinea (std::string& linea);
    void log (const std::string& mensaje); // stderr, para diagnóstico
}
