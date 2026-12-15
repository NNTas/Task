use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH, Duration};
use tauri::{Manager, WebviewWindow, Emitter, AppHandle};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;

#[derive(Default)]
pub struct CheatWake(AtomicU64);
fn now_ms()->u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}
// Restoring from the taskbar or tray does not cancel the armed bedtime wake.
fn show_main(app:&AppHandle,scheduled_return:bool){
    if let Some(main)=app.get_webview_window("main"){
        let _=main.show();
        let _=main.unminimize();
        let _=main.set_focus();
        if scheduled_return{
            let _=main.emit("daystack-cheat-returned",());
        }
    }
}
pub fn setup(app:&AppHandle)->tauri::Result<()>{
    let show=MenuItem::with_id(app,"daystack-show","DayStackを表示",true,None::<&str>)?;
    let quit=MenuItem::with_id(app,"daystack-quit","DayStackを終了",true,None::<&str>)?;
    let menu=Menu::with_items(app,&[&show,&quit])?;
    let mut builder=TrayIconBuilder::with_id("daystack-tray")
        .menu(&menu).tooltip("DayStack")
        .on_menu_event(|app,event|match event.id.as_ref(){
            "daystack-show"=>show_main(app,false),
            "daystack-quit"=>app.exit(0),
            _=>{}
        });
    if let Some(icon)=app.default_window_icon(){builder=builder.icon(icon.clone());}
    builder.build(app)?;
    let handle=app.clone();
    std::thread::spawn(move||loop{
        std::thread::sleep(Duration::from_secs(1));
        if handle.state::<crate::automation::DeveloperMode>().enabled(){continue;}
        let wake=handle.state::<CheatWake>().0.load(Ordering::SeqCst);
        if wake!=0&&now_ms()>=wake{
            if handle.state::<CheatWake>().0.compare_exchange(wake,0,Ordering::SeqCst,Ordering::SeqCst).is_ok(){
                let app=handle.clone();
                let _=handle.run_on_main_thread(move||show_main(&app,true));
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn enter_cheat_background(window:WebviewWindow,wake_at:u64)->Result<(),String>{
    if window.label()!="main"{return Err("Only main window can enter cheat day".into());}
    let now=now_ms();
    if wake_at<=now||wake_at>now+26*60*60*1000{return Err("Invalid wake time".into());}
    let app=window.app_handle();
    window.set_fullscreen(false).map_err(|e|e.to_string())?;
    for label in ["free-timer","day-schedule"]{
        if let Some(child)=app.get_webview_window(label){child.close().map_err(|e|e.to_string())?;}
    }
    app.state::<CheatWake>().0.store(wake_at,Ordering::SeqCst);
    // Minimize the visible window instead of hiding it: Windows keeps its taskbar button.
    // Explicitly retain taskbar presence before arming the background return.
    if let Err(e)=window.set_skip_taskbar(false).and_then(|_|window.minimize()){
        app.state::<CheatWake>().0.store(0,Ordering::SeqCst);
        return Err(e.to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn update_cheat_wake(window:WebviewWindow,wake_at:u64)->Result<(),String>{
    if window.label()!="main"{return Err("Only main window can update bedtime wake".into());}
    let now=now_ms();
    if wake_at<=now||wake_at>now+26*60*60*1000{return Err("Invalid wake time".into());}
    let state=window.app_handle().state::<CheatWake>();
    let previous=state.0.load(Ordering::SeqCst);
    if previous>now {
        let _=state.0.compare_exchange(previous,wake_at,Ordering::SeqCst,Ordering::SeqCst);
    }
    Ok(())
}

#[tauri::command]
pub fn daystack_idle_ms(window:WebviewWindow)->Result<u32,String>{
    if window.label()!="main"{return Err("Only main window can query idle time".into());}
    #[cfg(target_os="windows")]
    {
        #[repr(C)]
        struct LastInputInfo{size:u32,tick:u32}
        #[link(name="user32")]
        extern "system"{fn GetLastInputInfo(info:*mut LastInputInfo)->i32;}
        #[link(name="kernel32")]
        extern "system"{fn GetTickCount()->u32;}
        let mut info=LastInputInfo{size:std::mem::size_of::<LastInputInfo>() as u32,tick:0};
        unsafe{
            if GetLastInputInfo(&mut info)==0{return Err(std::io::Error::last_os_error().to_string());}
            Ok(GetTickCount().wrapping_sub(info.tick))
        }
    }
    #[cfg(not(target_os="windows"))]
    {Err("Windows only".into())}
}
