// Read activity metadata only. Never open an audio capture stream.
#include <cstdint>
#include <vector>

#if defined(__APPLE__)
#include <CoreAudio/CoreAudio.h>

template <typename T>
static bool read_list(AudioObjectID object, AudioObjectPropertySelector selector, std::vector<T>& values) {
    AudioObjectPropertyAddress address{selector, kAudioObjectPropertyScopeGlobal, 0};
    UInt32 bytes = 0;
    if (AudioObjectGetPropertyDataSize(object, &address, 0, nullptr, &bytes) != noErr) return false;
    if (bytes % sizeof(T)) return false;
    values.resize(bytes / sizeof(T));
    if (!bytes) return true;
    if (AudioObjectGetPropertyData(object, &address, 0, nullptr, &bytes, values.data()) != noErr) return false;
    values.resize(bytes / sizeof(T));
    return true;
}

static int microphone_active() {
    // Process input activity distinguishes recording from playback on duplex headsets.
    // Numeric selectors avoid linking to new OS symbols on older supported macOS.
    constexpr auto processes = static_cast<AudioObjectPropertySelector>(0x70727323); // prs#
    constexpr auto input_running = static_cast<AudioObjectPropertySelector>(0x70697269); // piri
    AudioObjectPropertyAddress list_address{processes, kAudioObjectPropertyScopeGlobal, 0};
    if (!AudioObjectHasProperty(kAudioObjectSystemObject, &list_address)) return -1;
    std::vector<AudioObjectID> objects;
    if (!read_list(kAudioObjectSystemObject, processes, objects)) return -1;
    bool failed = false;
    for (auto object : objects) {
        AudioObjectPropertyAddress address{input_running, kAudioObjectPropertyScopeGlobal, 0};
        UInt32 running = 0, bytes = sizeof(running);
        auto result = AudioObjectGetPropertyData(object, &address, 0, nullptr, &bytes, &running);
        if (result == noErr && running) return 1;
        // A process can exit between enumeration and inspection.
        if (result != noErr && result != kAudioHardwareBadObjectError) failed = true;
    }
    return failed ? -1 : 0;
}

#elif defined(_WIN32)
#define NOMINMAX
#include <windows.h>
#include <mmdeviceapi.h>
#include <audiopolicy.h>
#include <wrl/client.h>
#include <atomic>
#include <mutex>
#include <map>
#include <set>
#include <string>
#include <memory>
using Microsoft::WRL::ComPtr;

class Sessions final : public IAudioSessionNotification {
    std::atomic<ULONG> references{1};
    std::mutex mutex;
    std::vector<ComPtr<IAudioSessionControl>> sessions;
public:
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id, void** result) override {
        if (!result) return E_POINTER;
        *result = nullptr;
        if (id == __uuidof(IUnknown) || id == __uuidof(IAudioSessionNotification)) {
            *result = static_cast<IAudioSessionNotification*>(this); AddRef(); return S_OK;
        }
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++references; }
    ULONG STDMETHODCALLTYPE Release() override { auto count = --references; if (!count) delete this; return count; }
    HRESULT STDMETHODCALLTYPE OnSessionCreated(IAudioSessionControl* session) override {
        if (!session) return E_POINTER;
        try {
            std::lock_guard<std::mutex> lock(mutex);
            for (const auto& item : sessions) if (item.Get() == session) return S_OK;
            sessions.emplace_back(session);
            return S_OK;
        } catch (...) { return E_OUTOFMEMORY; }
    }
    int active() {
        std::lock_guard<std::mutex> lock(mutex);
        bool failed = false;
        for (auto item = sessions.begin(); item != sessions.end();) {
            AudioSessionState state;
            if (FAILED((*item)->GetState(&state))) { failed = true; item = sessions.erase(item); continue; }
            if (state == AudioSessionStateActive) return 1;
            if (state == AudioSessionStateExpired) item = sessions.erase(item); else ++item;
        }
        return failed ? -1 : 0;
    }
};

struct Endpoint {
    ComPtr<IAudioSessionManager2> manager;
    ComPtr<Sessions> sessions;
    bool registered = false;
    ~Endpoint() { if (registered) manager->UnregisterSessionNotification(sessions.Get()); }
    bool initialize(IMMDevice* device) {
        if (FAILED(device->Activate(__uuidof(IAudioSessionManager2), CLSCTX_ALL, nullptr,
                                   reinterpret_cast<void**>(manager.GetAddressOf())))) return false;
        sessions.Attach(new Sessions());
        if (FAILED(manager->RegisterSessionNotification(sessions.Get()))) return false;
        registered = true;
        ComPtr<IAudioSessionEnumerator> enumerator;
        if (FAILED(manager->GetSessionEnumerator(&enumerator))) return false;
        int count = 0;
        // GetCount also enables delivery of new-session callbacks.
        if (FAILED(enumerator->GetCount(&count))) return false;
        for (int i = 0; i < count; ++i) {
            ComPtr<IAudioSessionControl> session;
            if (FAILED(enumerator->GetSession(i, &session)) || FAILED(sessions->OnSessionCreated(session.Get()))) return false;
        }
        return true;
    }
};

struct WindowsMonitor {
    HRESULT initialized = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    std::map<std::wstring, std::unique_ptr<Endpoint>> endpoints;
    ~WindowsMonitor() { endpoints.clear(); if (SUCCEEDED(initialized)) CoUninitialize(); }
    int active() {
        if (FAILED(initialized)) return -1;
        ComPtr<IMMDeviceEnumerator> enumerator;
        if (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL,
                                    IID_PPV_ARGS(&enumerator)))) return -1;
        ComPtr<IMMDeviceCollection> devices;
        if (FAILED(enumerator->EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE, &devices))) return -1;
        UINT count = 0;
        if (FAILED(devices->GetCount(&count))) return -1;
        bool busy = false, failed = false;
        std::set<std::wstring> present;
        for (UINT i = 0; i < count; ++i) {
            ComPtr<IMMDevice> device;
            LPWSTR raw_id = nullptr;
            if (FAILED(devices->Item(i, &device)) || FAILED(device->GetId(&raw_id))) { failed = true; continue; }
            std::wstring id(raw_id); CoTaskMemFree(raw_id); present.insert(id);
            auto found = endpoints.find(id);
            if (found == endpoints.end()) {
                auto endpoint = std::make_unique<Endpoint>();
                if (!endpoint->initialize(device.Get())) { failed = true; continue; }
                found = endpoints.emplace(id, std::move(endpoint)).first;
            }
            int state = found->second->sessions->active();
            if (state == 1) busy = true;
            if (state < 0) { failed = true; endpoints.erase(found); }
        }
        for (auto it = endpoints.begin(); it != endpoints.end();) {
            if (!present.count(it->first)) it = endpoints.erase(it); else ++it;
        }
        return busy ? 1 : failed ? -1 : 0;
    }
};
static int microphone_active() { thread_local WindowsMonitor monitor; return monitor.active(); }

#elif defined(__linux__)
#include <pulse/pulseaudio.h>
#include <chrono>
#include <thread>
#include <unordered_set>

struct PulseMonitor {
    pa_mainloop* loop = nullptr;
    pa_context* context = nullptr;
    ~PulseMonitor() { reset(); }
    void reset() {
        if (context) { pa_context_disconnect(context); pa_context_unref(context); context = nullptr; }
        if (loop) { pa_mainloop_free(loop); loop = nullptr; }
    }
    bool step() {
        if (pa_mainloop_iterate(loop, 0, nullptr) < 0) return false;
        std::this_thread::sleep_for(std::chrono::milliseconds(5));
        return PA_CONTEXT_IS_GOOD(pa_context_get_state(context));
    }
    bool connect() {
        if (context && pa_context_get_state(context) == PA_CONTEXT_READY) return true;
        reset(); loop = pa_mainloop_new();
        if (!loop) return false;
        context = pa_context_new(pa_mainloop_get_api(loop), "Little Brain microphone status");
        if (!context || pa_context_connect(context, nullptr, PA_CONTEXT_NOAUTOSPAWN, nullptr) < 0) return false;
        auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(1);
        while (pa_context_get_state(context) != PA_CONTEXT_READY) {
            if (std::chrono::steady_clock::now() >= deadline || !step()) return false;
        }
        return true;
    }
    bool wait(pa_operation* operation) {
        if (!operation) return false;
        auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(1);
        bool ok = true;
        while (pa_operation_get_state(operation) == PA_OPERATION_RUNNING) {
            if (std::chrono::steady_clock::now() >= deadline || !step()) { ok = false; break; }
        }
        if (pa_operation_get_state(operation) != PA_OPERATION_DONE) { pa_operation_cancel(operation); ok = false; }
        pa_operation_unref(operation);
        return ok;
    }
    struct Query { std::unordered_set<uint32_t> inputs; bool busy = false, done = false, failed = false; };
    static void sources(pa_context*, const pa_source_info* info, int end, void* data) {
        auto& query = *static_cast<Query*>(data);
        if (end) { query.done = true; query.failed |= end < 0; return; }
        // Exclude speaker-monitor/loopback sources: music playback is not mic use.
        try { if (info && info->monitor_of_sink == PA_INVALID_INDEX) query.inputs.insert(info->index); }
        catch (...) { query.failed = true; }
    }
    static void streams(pa_context*, const pa_source_output_info* info, int end, void* data) {
        auto& query = *static_cast<Query*>(data);
        if (end) { query.done = true; query.failed |= end < 0; return; }
        // A muted but still running capture stream should keep reminders quiet.
        if (info && !info->corked && query.inputs.count(info->source)) query.busy = true;
    }
    int active() {
        if (!connect()) { reset(); return -1; }
        Query query;
        if (!wait(pa_context_get_source_info_list(context, sources, &query)) || !query.done || query.failed) { reset(); return -1; }
        query.done = false;
        if (!wait(pa_context_get_source_output_info_list(context, streams, &query)) || !query.done || query.failed) { reset(); return -1; }
        return query.busy ? 1 : 0;
    }
};
static int microphone_active() { thread_local PulseMonitor monitor; return monitor.active(); }
#else
static int microphone_active() { return -1; }
#endif

extern "C" int little_brain_microphone_active() {
    try { return microphone_active(); } catch (...) { return -1; }
}
