#include "Io.h"

#include <mutex>

#ifdef _WIN32
 #define WIN32_LEAN_AND_MEAN
 #define NOMINMAX
 #include <windows.h>
#else
 #include <csignal>
 #include <cstdio>
 #include <unistd.h>
#endif

namespace io
{
    static std::mutex mutexEscritura;

   #ifdef _WIN32
    static HANDLE entrada = INVALID_HANDLE_VALUE;
    static HANDLE salida = INVALID_HANDLE_VALUE;
    static HANDLE errores = INVALID_HANDLE_VALUE;

    static HANDLE duplicar (DWORD cual)
    {
        HANDLE original = GetStdHandle (cual);

        if (original == nullptr || original == INVALID_HANDLE_VALUE)
            return INVALID_HANDLE_VALUE;

        HANDLE copia = INVALID_HANDLE_VALUE;

        if (! DuplicateHandle (GetCurrentProcess(), original, GetCurrentProcess(), &copia, 0, FALSE, DUPLICATE_SAME_ACCESS))
            return original;

        return copia;
    }

    static bool escribirTodo (HANDLE h, const std::string& texto)
    {
        if (h == INVALID_HANDLE_VALUE)
            return false;

        size_t enviado = 0;

        while (enviado < texto.size())
        {
            DWORD escritos = 0;

            if (! WriteFile (h, texto.data() + enviado, (DWORD) (texto.size() - enviado), &escritos, nullptr))
                return false;

            enviado += escritos;
        }

        return true;
    }
   #else
    static int entrada = -1;
    static int salida = -1;

    static bool escribirTodo (int fd, const std::string& texto)
    {
        size_t enviado = 0;

        while (enviado < texto.size())
        {
            const auto n = ::write (fd, texto.data() + enviado, texto.size() - enviado);

            if (n <= 0)
                return false;

            enviado += (size_t) n;
        }

        return true;
    }
   #endif

    // Los plugins a veces imprimen texto o reemplazan stdout. Se guarda una copia privada
    // de los canales antes de cargar cualquier plugin y stdout del proceso pasa a stderr.
    void iniciar()
    {
       #ifdef _WIN32
        entrada = duplicar (STD_INPUT_HANDLE);
        salida = duplicar (STD_OUTPUT_HANDLE);
        errores = duplicar (STD_ERROR_HANDLE);

        if (HANDLE err = GetStdHandle (STD_ERROR_HANDLE); err != nullptr && err != INVALID_HANDLE_VALUE)
            SetStdHandle (STD_OUTPUT_HANDLE, err);
       #else
        std::signal (SIGPIPE, SIG_IGN);
        entrada = ::dup (STDIN_FILENO);
        salida = ::dup (STDOUT_FILENO);
        ::dup2 (STDERR_FILENO, STDOUT_FILENO);
       #endif
    }

    void escribirLinea (const std::string& linea)
    {
        const std::lock_guard<std::mutex> lock (mutexEscritura);
        escribirTodo (salida, linea + "\n");
    }

    void log (const std::string& mensaje)
    {
       #ifdef _WIN32
        escribirTodo (errores, "[motor] " + mensaje + "\n");
       #else
        escribirTodo (STDERR_FILENO, "[motor] " + mensaje + "\n");
       #endif
    }

    bool leerLinea (std::string& linea)
    {
        static std::string pendiente;

        for (;;)
        {
            const auto pos = pendiente.find ('\n');

            if (pos != std::string::npos)
            {
                linea = pendiente.substr (0, pos);
                pendiente.erase (0, pos + 1);

                if (! linea.empty() && linea.back() == '\r')
                    linea.pop_back();

                return true;
            }

            char buffer[8192];

           #ifdef _WIN32
            DWORD leidos = 0;

            if (entrada == INVALID_HANDLE_VALUE || ! ReadFile (entrada, buffer, sizeof (buffer), &leidos, nullptr) || leidos == 0)
                return false;
           #else
            const auto leidos = ::read (entrada, buffer, sizeof (buffer));

            if (leidos <= 0)
                return false;
           #endif

            pendiente.append (buffer, (size_t) leidos);
        }
    }
}
