#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod core;
mod audio;
mod microphone;
use std::{fs,io::Write,path::PathBuf,sync::{Arc,Mutex,mpsc::Sender},time::{Duration,SystemTime,UNIX_EPOCH}};
use tauri::{Manager,Emitter,menu::{Menu,MenuItem},tray::TrayIconBuilder};
#[cfg(target_os="macos")]
mod mac_login;
#[cfg(not(target_os="macos"))]
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
use serde_json::{Value,json};
use core::{Data,Engine,Snapshot};
use audio::{AudioCommand,VoiceInfo};
struct AppState {engine:Arc<Mutex<Engine>>,file:PathBuf,audio:Sender<AudioCommand>,voices:Vec<VoiceInfo>,audio_error:Arc<Mutex<String>>}
fn now()->u64 {SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64}
fn show(app:&tauri::AppHandle){if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}}
fn read_data(file:&PathBuf,home:&PathBuf)->Data {
 if file.exists(){return fs::read(file).ok().and_then(|b|serde_json::from_slice(&b).ok()).unwrap_or_default();}
 #[cfg(target_os="macos")] let base=home.join("Library/Application Support");
 #[cfg(target_os="windows")] let base=std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(||home.join("AppData/Roaming"));
 #[cfg(target_os="linux")] let base=std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(||home.join(".config"));
 for name in ["little-brain","Little Brain"] {if let Some(d)=fs::read(base.join(name).join("care.json")).ok().and_then(|b|serde_json::from_slice(&b).ok()){return d;}}
 Data::default()
}
fn save(state:&AppState,engine:&mut Engine){
 let result=(||->Result<(),Box<dyn std::error::Error>>{let parent=state.file.parent().unwrap();fs::create_dir_all(parent)?;let mut f=tempfile::NamedTempFile::new_in(parent)?;f.write_all(&serde_json::to_vec(&engine.data)?)?;f.as_file().sync_all()?;f.persist(&state.file)?;Ok(())})();
 if let Err(e)=result {engine.startup_error=format!("Could not save your settings or journal: {e}");}
}
fn startup(app:&tauri::AppHandle,engine:&mut Engine){
 if cfg!(debug_assertions) {return;}
 #[cfg(target_os="macos")]
 let result=app.path().home_dir().map_err(|e|e.to_string()).and_then(|home|mac_login::configure(&home,engine.data.settings.login));
 #[cfg(not(target_os="macos"))]
 let result=if engine.data.settings.login {app.autolaunch().enable()}else{app.autolaunch().disable()};
 engine.startup_error=result.err().map(|e|format!("Could not change login startup: {e}")).unwrap_or_default();
}
#[tauri::command]
fn get_state(state:tauri::State<AppState>)->Snapshot {let mut e=state.engine.lock().unwrap();e.audio_error=state.audio_error.lock().unwrap().clone();e.snapshot(now())}
#[tauri::command]
fn get_voices(state:tauri::State<AppState>)->Vec<VoiceInfo>{state.voices.clone()}
fn act(app:&tauri::AppHandle,action:&str,value:Value)->Snapshot {
 let state=app.state::<AppState>();let mut e=state.engine.lock().unwrap();
 let changed=e.action(action,&value,now());
 if action=="setting" && value.get("key").and_then(Value::as_str)==Some("login"){startup(app,&mut e);}
 if changed {save(&state,&mut e);}
 let _=state.audio.send(AudioCommand::SetMicMuted(e.mic.muted(e.data.settings.mute_on_mic)));
 if !e.data.settings.audio || action=="voice-choice" {let _=state.audio.send(AudioCommand::Stop);}
 if !e.data.settings.voice {let _=state.audio.send(AudioCommand::StopVoice);}
 if action=="test-audio" {let _=state.audio.send(AudioCommand::Play("Take care of yourself, little brain. There is time for a breath.".into(),e.data.settings.clone()));}
 let snapshot=e.snapshot(now());let _=app.emit("state",&snapshot);snapshot
}
#[tauri::command]
fn perform_action(app:tauri::AppHandle,action:String,value:Value)->Snapshot {act(&app,&action,value)}
fn notify(app:&tauri::AppHandle,title:&str,body:&str){
 #[cfg(not(target_os="linux"))]
 {let _=app.notification().builder().title(title).body(body).show();}
 #[cfg(target_os="linux")]
 {let a=app.clone();if let Ok(notification)=notify_rust::Notification::new().summary(title).body(body).appname("Little Brain").hint(notify_rust::Hint::SuppressSound(true)).action("default","Open Little Brain").show(){std::thread::spawn(move||notification.wait_for_action(|action|{if action=="default" {show(&a);}}));}}
}
fn main(){
 tauri::Builder::default()
 .plugin(tauri_plugin_single_instance::init(|app,_,_|show(app)))
 .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent,Some(vec!["--hidden"])))
 .plugin(tauri_plugin_notification::init())
 .invoke_handler(tauri::generate_handler![get_state,get_voices,perform_action])
 .setup(|app|{
  let handle=app.handle().clone();
  let file=app.path().app_data_dir()?.join("care.json");
  let data=read_data(&file,&app.path().home_dir()?);
  let mut engine=Engine::new(data,now());startup(&handle,&mut engine);
  let (audio,voices,audio_error)=audio::start();
  let engine=Arc::new(Mutex::new(engine));
  let state=AppState {engine:engine.clone(),file,audio,voices,audio_error};
  save(&state,&mut engine.lock().unwrap());app.manage(state);
  let open=MenuItem::with_id(app,"open","Open Little Brain",true,None::<&str>)?;
  let mute=MenuItem::with_id(app,"mute","Mute / unmute reminders",true,None::<&str>)?;
  let take_break=MenuItem::with_id(app,"break","Take a break",true,None::<&str>)?;
  let longer=MenuItem::with_id(app,"long-break","Longer Break",true,None::<&str>)?;
  let pause=MenuItem::with_id(app,"pause","Pause reminders",true,None::<&str>)?;
  let reset=MenuItem::with_id(app,"reset","Resume / reset timers",true,None::<&str>)?;
  let quit=MenuItem::with_id(app,"quit","Quit Little Brain",true,None::<&str>)?;
  let menu=Menu::with_items(app,&[&open,&mute,&take_break,&longer,&pause,&reset,&quit])?;
  TrayIconBuilder::new().icon(tauri::image::Image::from_bytes(include_bytes!("../../app/assets/tray.png"))?).tooltip("Take Care of Yourself Little Brain").menu(&menu).show_menu_on_left_click(true).on_menu_event(|app,event|{
   match event.id.as_ref(){"open"=>show(app),"quit"=>app.exit(0),"mute"=>{let enabled=!app.state::<AppState>().engine.lock().unwrap().data.settings.audio;act(app,"setting",json!({"key":"audio","enabled":enabled}));},"break"=>{act(app,"start-break",Value::Null);show(app);},"long-break"=>{act(app,"start-long-break",Value::Null);show(app);},"pause"=>{act(app,"pause",Value::Null);},"reset"=>{act(app,"reset",Value::Null);},_=>{}}
  }).build(app)?;
  let notification_app=handle.clone();
  let _ = app.notification().on_action(move |_| show(&notification_app));
  let window=app.get_webview_window("main").unwrap();
  let hidden=std::env::args().any(|a|a=="--hidden");if !hidden {window.show()?;}
  let w=window.clone();window.on_window_event(move|event|{if let tauri::WindowEvent::CloseRequested {api,..}=event {api.prevent_close();let _=w.hide();}});
  let mic_app=handle.clone();
  std::thread::spawn(move||loop {
   // Native queries happen outside the timer lock and never capture audio.
   let activity=microphone::activity();
   {let state=mic_app.state::<AppState>();let mut e=state.engine.lock().unwrap();
    let before=e.mic.muted(e.data.settings.mute_on_mic);
    e.mic.update(activity,now());
    let after=e.mic.muted(e.data.settings.mute_on_mic);
    if before!=after {let _=state.audio.send(AudioCommand::SetMicMuted(after));}
   }
   std::thread::sleep(Duration::from_millis(500));
  });
  let thread_app=handle.clone();
  std::thread::spawn(move||loop{
   std::thread::sleep(Duration::from_secs(1));
   let state=thread_app.state::<AppState>();let mut e=state.engine.lock().unwrap();
   if let Some(kind)=e.tick(now()) {
    save(&state,&mut e);
    let title=if kind=="eye" {"A little space for your eyes"}else{"Ten minutes for you"};
    notify(&thread_app,title,&e.message);
    let _=state.audio.send(AudioCommand::Play(e.message.clone(),e.data.settings.clone()));
   }
   e.audio_error=state.audio_error.lock().unwrap().clone();let _=thread_app.emit("state",e.snapshot(now()));
  });
  Ok(())
 })
 .build(tauri::generate_context!()).expect("Unable to start Little Brain")
  .run(|app,event|match event {
  // Closing hides the window; a Dock click must bring that same window back.
  #[cfg(target_os="macos")]
  tauri::RunEvent::Reopen { .. } => show(app),
  tauri::RunEvent::Exit => {let _=app.state::<AppState>().audio.send(AudioCommand::Stop);},
  _ => {}
 });
}
