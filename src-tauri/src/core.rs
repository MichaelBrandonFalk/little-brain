use serde::{Deserialize, Serialize};
use serde_json::Value;
pub const MINUTE: u64 = 60_000;
const RETENTION: u64 = 90 * 24 * 60 * MINUTE;
fn yes() -> bool { true }
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings { pub audio: bool, pub voice: bool, #[serde(rename="voiceURI")] pub voice_uri: String, pub login: bool, pub mute_on_mic: bool, pub reports: bool }
impl Default for Settings { fn default() -> Self { Self { audio:yes(),voice:yes(),voice_uri:String::new(),login:yes(),mute_on_mic:yes(),reports:yes() } } }
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CareEvent { #[serde(rename="type")] pub kind: String, pub duration: u64, pub at: u64 }
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Data { pub settings: Settings, pub events: Vec<CareEvent> }
#[derive(Clone, Serialize)]
#[serde(rename_all="camelCase")]
pub struct Snapshot { pub mic_muted:bool, pub mic_status:String, pub long_break:bool, pub eye_at:u64, pub break_at:u64, pub mode:String, pub pending:Option<String>, pub started:Option<u64>, pub now:u64, pub message:String, pub settings:Settings, pub events:Vec<CareEvent>, pub startup_error:String, pub audio_error:String }
pub struct Engine {pub mic:crate::microphone::Gate,pub long_break:bool, pub data:Data, pub eye_at:u64, pub break_at:u64, pub mode:String, pub pending:Option<String>, pub started:Option<u64>, pub message:String, pub startup_error:String, pub audio_error:String, eye_started:Option<u64>, last_tick:u64, prompt_index:usize }
impl Engine {
 pub fn new(mut data:Data, now:u64)->Self {
  data.events.retain(|e| e.at<=now && e.at>=now.saturating_sub(RETENTION) && ["eye-completed","break-completed","eye-offered","break-offered"].contains(&e.kind.as_str()));
  if !data.settings.reports {data.events.clear();}
  Self {mic:crate::microphone::Gate::default(),long_break:false,data,eye_at:now+20*MINUTE,break_at:now+50*MINUTE,mode:"working".into(),pending:None,started:None,message:String::new(),startup_error:String::new(),audio_error:String::new(),eye_started:None,last_tick:now,prompt_index:0}
 }
 pub fn reset(&mut self,now:u64) { self.eye_at=now+20*MINUTE;self.break_at=now+50*MINUTE;self.mode="working".into();self.pending=None;self.started=None;self.long_break=false;self.eye_started=None;self.last_tick=now; }
 pub fn record(&mut self,kind:&str,duration:u64,now:u64) { if self.data.settings.reports { self.data.events.push(CareEvent {kind:kind.into(),duration,at:now});self.data.events.retain(|e| e.at>=now.saturating_sub(RETENTION)); } }
 pub fn tick(&mut self,now:u64)->Option<String> {
  let gap=now.saturating_sub(self.last_tick); let backwards=now<self.last_tick; self.last_tick=now;
  if self.mode!="working" {return None;}
  if gap>MINUTE || backwards {self.reset(now);return None;}
  let kind=if now>=self.break_at {self.break_at=now+50*MINUTE;self.eye_at=now+20*MINUTE;"break"} else if now>=self.eye_at {self.eye_at=now+20*MINUTE;"eye"} else {return None;};
  let prompts=["Get up and stretch. A little room for your shoulders.","Get up and walk around.","Have you had a tasty meal lately?","Have you felt the sunshine today?","Put your feet in the dirt, if that sounds lovely.","A sip of water, a deep breath, a little time for you."];
  self.message=if kind=="eye" {"Look at something at least 20 feet away for 20 seconds.".into()} else {let p=prompts[self.prompt_index%prompts.len()];self.prompt_index+=1;p.into()};
  self.pending=Some(kind.into());self.eye_started=None;self.record(&format!("{kind}-offered"),0,now);Some(kind.into())
 }
 pub fn action(&mut self,action:&str,value:&Value,now:u64)->bool {
  let mut save=false;
  match action {
   "start-break"|"start-long-break"=>{if self.mode!="break" {self.mode="break".into();self.long_break=action=="start-long-break";self.started=Some(now);self.pending=None;self.eye_started=None;}},
   "end-break"=>{if self.mode=="break" {let elapsed=now.saturating_sub(self.started.unwrap_or(now));self.record("break-completed",elapsed,now);self.reset(now);save=true;}},
   "eye-start"=>{if self.pending.as_deref()==Some("eye") {self.eye_started=Some(now);}},
   "eye-done"=>{if self.pending.as_deref()==Some("eye") && self.eye_started.is_some_and(|n|now.saturating_sub(n)>=20000) {self.record("eye-completed",0,now);self.eye_at=now+20*MINUTE;self.pending=None;self.eye_started=None;save=true;}},
   "dismiss"=>{self.pending=None;self.eye_started=None;},
   "pause"=>{self.mode="paused".into();self.pending=None;self.eye_started=None;},
   "reset"=>self.reset(now),
   "clear-history"=>{self.data.events.clear();save=true;},
   "voice-choice"=>{if let Some(s)=value.as_str().filter(|s|s.len()<=512) {self.data.settings.voice_uri=s.into();save=true;}},
   "setting"=>{if let (Some(key),Some(enabled))=(value.get("key").and_then(Value::as_str),value.get("enabled").and_then(Value::as_bool)) {match key {"audio"=>self.data.settings.audio=enabled,"voice"=>self.data.settings.voice=enabled,"login"=>self.data.settings.login=enabled,"muteOnMic"=>self.data.settings.mute_on_mic=enabled,"reports"=>{self.data.settings.reports=enabled;if !enabled {self.data.events.clear();}},_=>return false}save=true;}},
   _=>{}
  } save
 }
 pub fn snapshot(&self,now:u64)->Snapshot {Snapshot {mic_muted:self.mic.muted(self.data.settings.mute_on_mic),mic_status:self.mic.status(self.data.settings.mute_on_mic),long_break:self.long_break,eye_at:self.eye_at,break_at:self.break_at,mode:self.mode.clone(),pending:self.pending.clone(),started:self.started,now,message:self.message.clone(),settings:self.data.settings.clone(),events:self.data.events.clone(),startup_error:self.startup_error.clone(),audio_error:self.audio_error.clone()}}
}
#[cfg(test)] mod tests {
 use super::*;use serde_json::json;
 fn advance(e:&mut Engine,to:u64)->Vec<String>{let mut result=vec![];for now in (1000..=to).step_by(1000){if let Some(k)=e.tick(now){result.push(k);}}result}
 #[test] fn timing(){let mut e=Engine::new(Data::default(),0);assert_eq!(advance(&mut e,50*MINUTE),vec!["eye","eye","break"]);assert_eq!(e.eye_at,70*MINUTE);}
 #[test] fn sleep_and_clock_change(){let mut e=Engine::new(Data::default(),0);assert!(e.tick(100*MINUTE).is_none());assert_eq!(e.eye_at,120*MINUTE);assert!(e.tick(0).is_none());assert_eq!(e.eye_at,20*MINUTE);}
 #[test] fn breaks(){let mut e=Engine::new(Data::default(),0);e.action("start-break",&Value::Null,MINUTE);e.action("start-break",&Value::Null,2*MINUTE);assert!(e.tick(11*MINUTE).is_none());e.action("end-break",&Value::Null,11*MINUTE);assert_eq!(e.data.events[0].duration,10*MINUTE);assert_eq!(e.eye_at,31*MINUTE);e.action("end-break",&Value::Null,12*MINUTE);assert_eq!(e.data.events.len(),1);}
 #[test] fn mute_and_optout(){let mut e=Engine::new(Data::default(),0);e.action("setting",&json!({"key":"audio","enabled":false}),0);assert!(!e.data.settings.audio);assert_eq!(advance(&mut e,20*MINUTE),vec!["eye"]);e.action("setting",&json!({"key":"reports","enabled":false}),20*MINUTE);assert!(e.data.events.is_empty());}
 #[test] fn eye_completion_needs_twenty_seconds(){let mut e=Engine::new(Data::default(),0);advance(&mut e,20*MINUTE);e.action("eye-start",&Value::Null,20*MINUTE);e.action("eye-done",&Value::Null,20*MINUTE+19999);assert!(e.pending.is_some());e.action("eye-done",&Value::Null,20*MINUTE+20000);assert!(e.pending.is_none());assert_eq!(e.data.events.last().unwrap().kind,"eye-completed");}
 #[test] fn pause(){let mut e=Engine::new(Data::default(),0);e.action("pause",&Value::Null,0);assert!(advance(&mut e,100*MINUTE).is_empty());e.action("reset",&Value::Null,100*MINUTE);assert_eq!(e.break_at,150*MINUTE);}
 #[test] fn migration_preserves_preferences(){let d:Data=serde_json::from_str(r#"{"settings":{"audio":false,"reports":false,"voiceURI":"old-voice"},"events":[]}"#).unwrap();assert!(!d.settings.audio);assert!(!d.settings.reports);assert!(d.settings.login);assert!(d.settings.mute_on_mic);assert_eq!(d.settings.voice_uri,"old-voice");}
 #[test] fn eye_break_preserves_long_timer(){let mut e=Engine::new(Data::default(),0);advance(&mut e,20*MINUTE);let deadline=e.break_at;e.action("eye-start",&Value::Null,20*MINUTE);e.action("eye-done",&Value::Null,20*MINUTE+20000);assert_eq!(e.break_at,deadline);assert_eq!(e.eye_at,40*MINUTE+20000);}
 #[test] fn longer_break_counts_until_return(){let mut e=Engine::new(Data::default(),0);e.action("start-long-break",&Value::Null,0);assert!(e.long_break);assert!(e.tick(200*MINUTE).is_none());assert_eq!(e.started,Some(0));e.action("end-break",&Value::Null,200*MINUTE);assert!(!e.long_break);assert_eq!(e.eye_at,220*MINUTE);assert_eq!(e.break_at,250*MINUTE);}

}

#[cfg(test)] mod mic_tests {
 use super::*; use serde_json::json;
 #[test] fn microphone_changes_do_not_touch_manual_mute_or_timers() {
  let mut engine=Engine::new(Data::default(),0);
  let deadlines=(engine.eye_at,engine.break_at);
  engine.action("setting",&json!({"key":"audio","enabled":false}),0);
  engine.mic.update(Some(true),1000);assert!(engine.snapshot(1000).mic_muted);
  engine.mic.update(Some(false),2000);engine.mic.update(Some(false),5000);
  assert!(!engine.snapshot(5000).mic_muted);assert!(!engine.data.settings.audio);
  assert_eq!((engine.eye_at,engine.break_at),deadlines);
 }
 #[test] fn mic_setting_is_default_on_and_opt_out_persists() {
  let mut engine=Engine::new(Data::default(),0);assert!(engine.data.settings.mute_on_mic);
  engine.mic.update(Some(true),0);
  engine.action("setting",&json!({"key":"muteOnMic","enabled":false}),0);
  assert!(!engine.snapshot(0).mic_muted);
  let restored:Data=serde_json::from_str(&serde_json::to_string(&engine.data).unwrap()).unwrap();
  assert!(!restored.settings.mute_on_mic);
 }
}
