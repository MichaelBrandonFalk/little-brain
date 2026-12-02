"""Exercise the real detector with private, virtual PulseAudio devices only."""
import ctypes
import os
import pathlib
import subprocess
import tempfile
import time

root = pathlib.Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix="little-brain-mic-") as directory:
    library = pathlib.Path(directory) / "microphone.so"
    subprocess.run(["c++", "-std=c++17", "-shared", "-fPIC",
                    str(root / "src-tauri/native/microphone.cpp"), "-lpulse", "-pthread",
                    "-o", str(library)], check=True)
    socket = pathlib.Path(directory) / "pulse.sock"
    os.environ["PULSE_SERVER"] = "unix:" + str(socket)
    detector = ctypes.CDLL(str(library)).little_brain_microphone_active
    detector.restype = ctypes.c_int
    recordings = []
    server = None
    log = open(pathlib.Path(directory) / "pulse.log", "w+")

    def command(*args):
        return subprocess.check_output(["pactl", *args], text=True, stderr=subprocess.DEVNULL)

    def wait_for(expected):
        deadline = time.monotonic() + 6
        value = None
        while time.monotonic() < deadline:
            value = detector()
            if value == expected:
                return
            time.sleep(0.05)
        raise AssertionError(f"Expected microphone activity {expected}, got {value}")

    def start_server():
        process = subprocess.Popen([
            "pulseaudio", "-n", "--daemonize=no", "--exit-idle-time=-1", "--use-pid-file=no",
            "--load=module-native-protocol-unix socket=" + str(socket) + " auth-anonymous=1",
            "--load=module-null-sink sink_name=test_output",
        ], stdout=log, stderr=log)
        for _ in range(100):
            try:
                command("info")
                command("load-module", "module-remap-source", "master=test_output.monitor", "source_name=test_mic")
                return process
            except subprocess.CalledProcessError:
                if process.poll() is not None:
                    break
                time.sleep(0.05)
        process.terminate(); process.wait(timeout=5)
        log.seek(0)
        raise AssertionError(log.read())

    def record(device):
        process = subprocess.Popen(["parec", "--device=" + device], stdout=subprocess.DEVNULL, stderr=log)
        recordings.append(process)
        return process

    def stop(process):
        process.terminate(); process.wait(timeout=5)
        recordings.remove(process)

    try:
        server = start_server()
        wait_for(0)
        monitor = record("test_output.monitor")
        time.sleep(0.15)
        wait_for(0)  # Speaker loopback is not microphone activity.
        first = record("test_mic"); wait_for(1)
        second = record("test_mic"); time.sleep(0.15)
        stop(first); wait_for(1)  # Another app is still capturing.
        # Muting a capture stream must not unmute Little Brain mid-call.
        for line in command("list", "short", "source-outputs").splitlines():
            command("set-source-output-mute", line.split()[0], "1")
        wait_for(1)
        stop(second); wait_for(0)
        stop(monitor)
        server.terminate(); server.wait(timeout=5); server = None
        wait_for(-1)  # Loss of the audio server is unknown, not idle.
        server = start_server(); wait_for(0)
        last = record("test_mic"); wait_for(1); stop(last); wait_for(0)
        print("Microphone detection passed: idle, loopback exclusion, capture, overlapping apps, muted capture, stop, server recovery.")
    finally:
        for process in recordings:
            process.terminate(); process.wait(timeout=5)
        if server:
            server.terminate(); server.wait(timeout=5)
        log.close()
