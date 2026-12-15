// Windows integration scoped to the main DayStack window and current user.
#[cfg(target_os = "windows")]
mod windows_automation {
    use std::{ffi::c_void, process::Command, path::PathBuf, os::windows::process::CommandExt};
    type Handle = *mut c_void;
    #[repr(C)]
    struct WtsLevel1 {
        session_id: u32, state: i32, flags: i32,
        station: [u16; 33], user: [u16; 21], domain: [u16; 18],
        logon: i64, connect: i64, disconnect: i64, last_input: i64, current: i64,
        counters: [u32; 6],
    }
    #[repr(C)]
    struct WtsInfoEx { level: u32, data: WtsLevel1 }
    #[link(name = "wtsapi32")]
    extern "system" {
        fn WTSQuerySessionInformationW(server: Handle, session: u32, class: i32, buffer: *mut *mut c_void, bytes: *mut u32) -> i32;
        fn WTSFreeMemory(buffer: *mut c_void);
    }
    #[derive(serde::Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct Session { login_ms: i64, locked: Option<bool> }

    pub fn session() -> Result<Session,String> {
        let mut buffer = std::ptr::null_mut();
        let mut size = 0u32;
        unsafe {
            // WTSSessionInfoEx = 25, WTS_CURRENT_SESSION = -1.
            if WTSQuerySessionInformationW(std::ptr::null_mut(),u32::MAX,25,&mut buffer,&mut size)==0 {
                return Err(std::io::Error::last_os_error().to_string());
            }
            if buffer.is_null() || size < std::mem::size_of::<WtsInfoEx>() as u32 {
                if !buffer.is_null() { WTSFreeMemory(buffer); }
                return Err("Invalid session information".into());
            }
            let info = &*(buffer as *const WtsInfoEx);
            let level = info.level;
            let logon = info.data.logon;
            let flags = info.data.flags;
            WTSFreeMemory(buffer);
            if level != 1 || logon <= 116444736000000000i64 { return Err("Logon time unavailable".into()); }
            Ok(Session { login_ms:(logon-116444736000000000i64)/10000, locked:match flags {0=>Some(true),1=>Some(false),_=>None} })
        }
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Luid { low:u32, high:i32 }
    #[repr(C)]
    struct TokenPrivileges { count:u32, luid:Luid, attributes:u32 }
    #[link(name="kernel32")]
    extern "system" {
        fn GetCurrentProcess()->Handle;
        fn CloseHandle(handle:Handle)->i32;
        fn GetLastError()->u32;
        fn SetLastError(value:u32);
    }
    #[link(name="advapi32")]
    extern "system" {
        fn OpenProcessToken(process:Handle,access:u32,token:*mut Handle)->i32;
        fn LookupPrivilegeValueW(system:*const u16,name:*const u16,luid:*mut Luid)->i32;
        fn AdjustTokenPrivileges(token:Handle,disable:i32,new_state:*const TokenPrivileges,len:u32,previous:*mut TokenPrivileges,returned:*mut u32)->i32;
    }
    #[link(name="PowrProf")]
    extern "system" { fn SetSuspendState(hibernate:u8,force:u8,disable_wake:u8)->u8; }
    #[link(name="user32")]
    extern "system" { fn MessageBeep(kind:u32)->i32; }

    pub fn alarm() { unsafe { MessageBeep(0x30); } }
    pub fn sleep() -> Result<(),String> {
        unsafe {
            let mut token=std::ptr::null_mut();
            if OpenProcessToken(GetCurrentProcess(),0x0020|0x0008,&mut token)==0 {return Err(std::io::Error::last_os_error().to_string());}
            let name:Vec<u16>="SeShutdownPrivilege\0".encode_utf16().collect();
            let mut luid=Luid{low:0,high:0};
            if LookupPrivilegeValueW(std::ptr::null(),name.as_ptr(),&mut luid)==0 {
                let e=std::io::Error::last_os_error().to_string();CloseHandle(token);return Err(e);
            }
            let wanted=TokenPrivileges{count:1,luid,attributes:2};
            let mut previous=TokenPrivileges{count:0,luid,attributes:0};
            let mut returned=0;
            SetLastError(0);
            let ok=AdjustTokenPrivileges(token,0,&wanted,std::mem::size_of::<TokenPrivileges>() as u32,&mut previous,&mut returned);
            let code=GetLastError();
            if ok==0 || code!=0 {CloseHandle(token);return Err(format!("Sleep privilege unavailable ({})",code));}
            // Normal sleep only. Never force a shutdown, hibernate, or disable wake events.
            let result=SetSuspendState(0,0,0);
            let error=std::io::Error::last_os_error().to_string();
            AdjustTokenPrivileges(token,0,&previous,0,std::ptr::null_mut(),std::ptr::null_mut());
            CloseHandle(token);
            if result==0 {Err(error)} else {Ok(())}
        }
    }
    const STARTUP_SCRIPT:&str=r#"
$ErrorActionPreference='Stop'
$folder=[Environment]::GetFolderPath('Startup')
if (-not $folder) { throw 'Startup folder unavailable' }
$file=Join-Path $folder 'DayStack (managed).lnk'
$ws=New-Object -ComObject WScript.Shell
$marker='DayStack managed startup v1'
if (Test-Path -LiteralPath $file) {
  $existing=$ws.CreateShortcut($file)
  if ($existing.Description -ne $marker) { throw 'An unrelated shortcut already uses this name' }
}
switch ($env:DAYSTACK_STARTUP_ACTION) {
  'enable' {
    $link=$ws.CreateShortcut($file)
    $link.Description=$marker
    $link.TargetPath=$env:DAYSTACK_STARTUP_TARGET
    $link.Arguments=$env:DAYSTACK_STARTUP_ARGS
    $link.WorkingDirectory=$env:DAYSTACK_STARTUP_DIR
    $link.Save()
  }
  'disable' { if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file} }
  'status' {}
  default { throw 'Invalid startup operation' }
}
if(Test-Path -LiteralPath $file){[Console]::WriteLine('true')}else{[Console]::WriteLine('false')}
"#;
    pub fn startup(action:&str)->Result<bool,String>{
        let (target,dir,args):(PathBuf,PathBuf,&str)=if cfg!(debug_assertions){
            let root=PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent().ok_or("Project root unavailable")?.to_path_buf();
            if action=="enable"&&!root.join("package.json").is_file(){return Err("Development project not found".into());}
            let system=std::env::var_os("SystemRoot").ok_or("SystemRoot unavailable")?;
            (PathBuf::from(system).join("System32").join("cmd.exe"),root,"/d /c npm run tauri dev")
        }else{
            let exe=std::env::current_exe().map_err(|e|e.to_string())?;
            let dir=exe.parent().ok_or("Executable directory unavailable")?.to_path_buf();
            (exe,dir,"")
        };
        let system=std::env::var_os("SystemRoot").ok_or("SystemRoot unavailable")?;
        let powershell=PathBuf::from(system).join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let output=Command::new(powershell).args(["-NoProfile","-NonInteractive","-Command",STARTUP_SCRIPT])
            .env("DAYSTACK_STARTUP_ACTION",action).env("DAYSTACK_STARTUP_TARGET",target)
            .env("DAYSTACK_STARTUP_DIR",dir).env("DAYSTACK_STARTUP_ARGS",args)
            .creation_flags(0x08000000).output().map_err(|e|e.to_string())?;
        if !output.status.success(){return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());}
        match String::from_utf8_lossy(&output.stdout).trim() {"true"=>Ok(true),"false"=>Ok(false),_=>Err("Unexpected startup status".into())}
    }
}
fn require_main(window:&tauri::WebviewWindow)->Result<(),String>{
    if window.label()=="main" {Ok(())} else {Err("Only main DayStack window is allowed".into())}
}
#[tauri::command]
pub fn get_daystack_session(window:tauri::WebviewWindow)->Result<serde_json::Value,String>{
    require_main(&window)?;
    #[cfg(target_os="windows")]
    {serde_json::to_value(windows_automation::session()?).map_err(|e|e.to_string())}
    #[cfg(not(target_os="windows"))]
    {Err("Windows only".into())}
}
#[tauri::command]
pub fn daystack_alarm(window:tauri::WebviewWindow)->Result<(),String>{
    require_main(&window)?;
    #[cfg(target_os="windows")]
    {windows_automation::alarm();Ok(())}
    #[cfg(not(target_os="windows"))]
    {Err("Windows only".into())}
}
#[tauri::command]
pub fn show_sleep_warning(window:tauri::WebviewWindow)->Result<(),String>{
    require_main(&window)?;
    window.show().map_err(|e|e.to_string())?;
    let _=window.unminimize();
    window.set_focus().map_err(|e|e.to_string())
}
#[derive(Default)]
pub struct DeveloperMode(std::sync::atomic::AtomicBool);
impl DeveloperMode {
    pub fn enabled(&self)->bool { self.0.load(std::sync::atomic::Ordering::SeqCst) }
}
#[tauri::command]
pub fn daystack_developer_available(window:tauri::WebviewWindow)->Result<bool,String>{
    require_main(&window)?;
    Ok(cfg!(debug_assertions))
}
#[tauri::command]
pub fn set_daystack_developer_mode(window:tauri::WebviewWindow,enabled:bool)->Result<(),String>{
    use tauri::Manager;
    require_main(&window)?;
    if enabled && !cfg!(debug_assertions){return Err("Developer mode is available only in debug builds".into());}
    window.app_handle().state::<DeveloperMode>().0.store(enabled,std::sync::atomic::Ordering::SeqCst);
    Ok(())
}
#[tauri::command]
pub async fn daystack_sleep(window:tauri::WebviewWindow)->Result<(),String>{
    use tauri::Manager;
    require_main(&window)?;
    if window.app_handle().state::<DeveloperMode>().enabled(){return Err("Developer mode: physical sleep blocked".into());}
    #[cfg(target_os="windows")]
    {tauri::async_runtime::spawn_blocking(windows_automation::sleep).await.map_err(|e|e.to_string())?}
    #[cfg(not(target_os="windows"))]
    {Err("Windows only".into())}
}
#[tauri::command]
pub async fn daystack_startup_status(window:tauri::WebviewWindow)->Result<bool,String>{
    require_main(&window)?;
    #[cfg(target_os="windows")]
    {tauri::async_runtime::spawn_blocking(||windows_automation::startup("status")).await.map_err(|e|e.to_string())?}
    #[cfg(not(target_os="windows"))]
    {Err("Windows only".into())}
}
#[tauri::command]
pub async fn set_daystack_startup(window:tauri::WebviewWindow,enabled:bool)->Result<bool,String>{
    require_main(&window)?;
    #[cfg(target_os="windows")]
    {tauri::async_runtime::spawn_blocking(move||windows_automation::startup(if enabled{"enable"}else{"disable"})).await.map_err(|e|e.to_string())?}
    #[cfg(not(target_os="windows"))]
    {let _=enabled;Err("Windows only".into())}
}
