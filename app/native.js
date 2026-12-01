(() => {
  const { invoke } = window.__TAURI__.core;
  const { listen } = window.__TAURI__.event;
  let receiveState = () => {}, receiveReminder = () => {};
  const ready = Promise.all([
    listen('state', event => receiveState(event.payload)),
    listen('reminder', event => receiveReminder(event.payload))
  ]);
  window.care = {
    nativeAudio: true,
    state: async () => { await ready; return invoke('get_state'); },
    voices: () => invoke('get_voices'),
    action: (action, value = null) => invoke('perform_action', {action, value}),
    onState: fn => { receiveState = fn; },
    onReminder: fn => { receiveReminder = fn; }
  };
})();
