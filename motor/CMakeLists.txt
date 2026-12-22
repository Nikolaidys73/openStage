cmake_minimum_required(VERSION 3.22)

project(XAIR_MOTOR VERSION 1.0.0)

# En Mac el motor se compila para Intel y Apple Silicon (binario universal)
if(APPLE)
    set(CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "Arquitecturas Mac" FORCE)
    set(CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "Versión mínima de macOS" FORCE)
endif()

add_subdirectory(JUCE)

juce_add_gui_app(XAirMotor
    PRODUCT_NAME "XAirMotor"
    COMPANY_NAME "OpenStage"
    BUNDLE_ID "com.openstage.motor"
    NEEDS_WEB_BROWSER FALSE
    NEEDS_CURL FALSE
    PLUGINHOST_AU TRUE
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "OpenStage necesita acceder a la interfaz de audio para grabar y procesar los canales.")

target_sources(XAirMotor
    PRIVATE
        Source/Main.cpp
        Source/Motor.cpp
        Source/Io.cpp)

target_compile_definitions(XAirMotor
    PRIVATE
        JUCE_WEB_BROWSER=0
        JUCE_USE_CURL=0
        JUCE_ASIO=1
        JUCE_WASAPI=1
        JUCE_DIRECTSOUND=1
        JUCE_PLUGINHOST_VST3=1
        JUCE_PLUGINHOST_AU=1
        JUCE_APPLICATION_NAME_STRING="$<TARGET_PROPERTY:XAirMotor,JUCE_PRODUCT_NAME>"
        JUCE_APPLICATION_VERSION_STRING="$<TARGET_PROPERTY:XAirMotor,JUCE_VERSION>")

target_link_libraries(XAirMotor
    PRIVATE
        juce::juce_audio_utils
        juce::juce_audio_processors
        juce::juce_audio_devices
        juce::juce_audio_formats
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_warning_flags)
