//! Mic activity is temporary state, never a change to the saved audio preference.
#[derive(Default)]
pub struct Gate {
    blocked: bool,
    available: bool,
    quiet_since: Option<u64>,
}

impl Gate {
    pub fn update(&mut self, activity: Option<bool>, now: u64) {
        self.available = activity.is_some();
        match activity {
            Some(true) => { self.blocked = true; self.quiet_since = None; }
            Some(false) if self.blocked => {
                let since = self.quiet_since.get_or_insert(now);
                if now < *since { *since = now; }
                if now.saturating_sub(*since) >= 3_000 { self.blocked = false; self.quiet_since = None; }
            }
            Some(false) => { self.quiet_since = None; }
            // A failed sample must not unmute an ongoing call.
            None => { self.quiet_since = None; }
        }
    }
    pub fn muted(&self, enabled: bool) -> bool { enabled && self.blocked }
    pub fn status(&self, enabled: bool) -> String {
        if !enabled { String::new() }
        else if !self.available { "Mic detection unavailable".into() }
        else if self.blocked { "Microphone in use".into() }
        else { String::new() }
    }
}

extern "C" { fn little_brain_microphone_active() -> std::ffi::c_int; }
pub fn activity() -> Option<bool> {
    match unsafe { little_brain_microphone_active() } { 0 => Some(false), 1 => Some(true), _ => None }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn active_mutes_and_three_quiet_seconds_restore_sound() {
        let mut gate = Gate::default();
        gate.update(Some(true), 0); assert!(gate.muted(true));
        gate.update(Some(false), 500); gate.update(Some(false), 3499); assert!(gate.muted(true));
        gate.update(Some(false), 3500); assert!(!gate.muted(true));
    }
    #[test]
    fn activity_resuming_restarts_the_quiet_delay() {
        let mut gate = Gate::default();
        gate.update(Some(true), 0); gate.update(Some(false), 500);
        gate.update(Some(true), 3000); gate.update(Some(false), 3500);
        gate.update(Some(false), 6000); assert!(gate.muted(true));
        gate.update(Some(false), 6500); assert!(!gate.muted(true));
    }
    #[test]
    fn errors_do_not_unmute_and_disabled_setting_overrides_gate() {
        let mut gate = Gate::default();
        gate.update(Some(true), 0); gate.update(None, 10000);
        assert!(gate.muted(true)); assert!(!gate.muted(false));
        assert_eq!(gate.status(true), "Mic detection unavailable");
        gate.update(Some(false), 11000); assert!(gate.muted(true));
        gate.update(Some(false), 14000); assert!(!gate.muted(true));
    }
    #[test]
    fn missing_detector_does_not_permanently_disable_audio() {
        let mut gate = Gate::default(); gate.update(None, 0);
        assert!(!gate.muted(true)); assert_eq!(gate.status(true), "Mic detection unavailable");
    }
}
