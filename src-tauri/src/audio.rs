use std::{sync::{mpsc::{self, Sender, RecvTimeoutError},Arc,Mutex},time::{Duration,Instant}};
use serde::Serialize;
use crate::core::Settings;
#[derive(Clone,Serialize)]
#[serde(rename_all="camelCase")]
pub struct VoiceInfo {pub name:String,#[serde(rename="voiceURI")] pub voice_uri:String,pub lang:String,pub local_service:bool}
pub enum AudioCommand {Play(String,Settings),Stop,StopVoice,SetMicMuted(bool)}
fn rank(name:&str)->i32 {
 let n=name.to_lowercase();
 if n.starts_with("good news"){return 1000;}
 if ["albert","bad news","bahh","bells","boing","bubbles","cellos","organ","trinoids","whisper","zarvox","jester","wobble","superstar","ralph","fred","junior","kathy","grandma","grandpa","rocko"].iter().any(|s|n.starts_with(s)){return -100;}
 let mut score=0;if ["premium","natural","neural"].iter().any(|s|n.contains(s)){score+=100;}else if n.contains("enhanced"){score+=70;}
 if ["zoe","samantha","ava","allison","serena","susan","zira","aria","jenny"].iter().any(|s|n.contains(s)){score+=25;}score
}
pub fn start()->(Sender<AudioCommand>,Vec<VoiceInfo>,Arc<Mutex<String>>) {
 let (tx,rx)=mpsc::channel();
 let mut tts=tts::Tts::default().ok();
 let voices=tts.as_ref().and_then(|t|t.voices().ok()).unwrap_or_default();
 let mut voices:Vec<_>=voices.into_iter().filter(|v|v.language().to_string().to_lowercase().starts_with("en")).collect();
 voices.sort_by_key(|v|std::cmp::Reverse(rank(&v.name())));
 let infos=voices.iter().map(|v|VoiceInfo{name:v.name(),voice_uri:v.id(),lang:v.language().to_string(),local_service:true}).collect();
 let error=Arc::new(Mutex::new(if tts.is_none(){"Speech is unavailable. On Linux, install and enable Speech Dispatcher with an English voice. The chime can still play.".into()}else{String::new()}));
 let worker_error=error.clone();
 std::thread::spawn(move||{
  let mut mic_muted=false;
  let mut output=None;let mut player:Option<rodio::Player>=None;
  let mut pending:Option<(Instant,String,Settings)>=None;
  loop {
   let command=if pending.is_some(){rx.recv_timeout(Duration::from_millis(20))}else{rx.recv().map_err(|_|RecvTimeoutError::Disconnected)};
   match command {
    Ok(AudioCommand::SetMicMuted(muted))=>{mic_muted=muted;if muted {pending=None;player=None;output=None;if let Some(t)=tts.as_mut(){let _=t.stop();}}},
    Ok(AudioCommand::StopVoice)=>{if let Some(p)=pending.as_mut(){p.2.voice=false;}if let Some(t)=tts.as_mut(){let _=t.stop();}},
    Ok(AudioCommand::Stop)=>{pending=None;player=None;output=None;if let Some(t)=tts.as_mut(){let _=t.stop();}},
    Ok(AudioCommand::Play(text,settings))=>{
     pending=None;player=None;output=None;if let Some(t)=tts.as_mut(){let _=t.stop();}
     if !settings.audio || mic_muted {continue;}
     match rodio::DeviceSinkBuilder::open_default_sink() {
      Ok(stream)=>{
       let p=rodio::Player::connect_new(stream.mixer());
       let samples:Vec<f32>=(0..35280).map(|i|{let t=i as f32/44100.;let envelope=(t/0.08).min(1.)*(-7.*t).exp();((std::f32::consts::TAU*523.25*t).sin()+(std::f32::consts::TAU*659.25*t).sin())*0.045*envelope}).collect();
       p.append(rodio::buffer::SamplesBuffer::new(std::num::NonZeroU16::new(1).unwrap(),std::num::NonZeroU32::new(44100).unwrap(),samples));player=Some(p);output=Some(stream);
      },
      Err(e)=>{*worker_error.lock().unwrap()=format!("Audio output unavailable: {e}");}
     }
     pending=Some((Instant::now()+Duration::from_millis(950),text,settings));
    },
    Err(RecvTimeoutError::Disconnected)=>break,
    Err(RecvTimeoutError::Timeout)=>{}
   }
   if pending.as_ref().is_some_and(|p|Instant::now()>=p.0) {
    let (_,text,settings)=pending.take().unwrap();player=None;output=None;
    if settings.voice {if let Some(t)=tts.as_mut(){
     let chosen=voices.iter().find(|v|v.id()==settings.voice_uri).or_else(||voices.iter().find(|v|rank(&v.name())>=0));
     if let Some(v)=chosen {let _=t.set_voice(v);}
     let features=t.supported_features();
     if features.rate {let rate=t.normal_rate();let _=t.set_rate(rate);}
     if features.volume {let volume=t.min_volume()+(t.max_volume()-t.min_volume())*0.7;let _=t.set_volume(volume);}
     if let Err(e)=t.speak(text,true){*worker_error.lock().unwrap()=format!("Voice unavailable: {e}");}
    }}
   }
   // Keep native audio handles alive until the chime finishes or is muted.
   let _=(&player,&output);
  }
 });
 (tx,infos,error)
}
