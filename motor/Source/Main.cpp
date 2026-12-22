#include <juce_audio_utils/juce_audio_utils.h>

#include "Io.h"
#include "Motor.h"

class AplicacionMotor final : public JUCEApplication
{
public:
    const String getApplicationName() override       { return JUCE_APPLICATION_NAME_STRING; }
    const String getApplicationVersion() override    { return JUCE_APPLICATION_VERSION_STRING; }
    bool moreThanOneInstanceAllowed() override       { return true; }

    void initialise (const String&) override
    {
        io::iniciar();

        const auto args = getCommandLineParameterArray();

        if (args.size() >= 4 && args[0] == "--escanear")
        {
            Motor::escanearUnArchivo (args[1], args[2], args[3]);
            quit();
            return;
        }

        motor = std::make_unique<Motor>();
    }

    void shutdown() override                          { motor.reset(); }
    void systemRequestedQuit() override               { quit(); }
    void anotherInstanceStarted (const String&) override {}

private:
    std::unique_ptr<Motor> motor;
};

START_JUCE_APPLICATION (AplicacionMotor)
