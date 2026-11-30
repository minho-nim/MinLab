use std::sync::atomic::{AtomicBool, Ordering};

struct Readiness(AtomicBool);
impl Readiness {
    const fn new() -> Self {
        Self(AtomicBool::new(false))
    }
    fn is_ready(&self) -> bool {
        self.0.load(Ordering::Acquire)
    }
    fn mark_ready(&self) {
        self.0.store(true, Ordering::Release);
    }
    fn guard_writes(&self) -> Result<(), String> {
        if self.is_ready() {
            Ok(())
        } else {
            Err("앱을 준비하고 있어요. 잠시 뒤 다시 시도해 주세요.".into())
        }
    }
}
#[cfg(feature = "desktop")]
static STATE: Readiness = Readiness::new();

#[cfg(feature = "desktop")]
pub(crate) fn guard_writes() -> Result<(), String> {
    STATE.guard_writes()
}
#[cfg(feature = "desktop")]
pub(crate) fn complete() {
    STATE.mark_ready();
    #[cfg(windows)]
    native::unhook();
    #[cfg(windows)]
    native::trace("ready");
}
#[cfg(feature = "desktop")]
pub(crate) fn watch() {
    #[cfg(windows)]
    native::watch();
}

// Wry creates WebView2 before Tauri attaches the normal window event listeners.
// During that creation it pumps Windows messages, so observe only our own main
// window's close messages on that thread. No user file mutation is allowed until the
// frontend registers its normal close guard and calls complete_startup. Once it
// does, remove these hooks; normal approval/busy/close handling owns the window.
#[cfg(all(windows, feature = "desktop"))]
mod native {
    use super::STATE;
    use std::{
        ptr::null_mut,
        sync::atomic::{AtomicIsize, AtomicUsize, Ordering},
        thread,
        time::{Duration, Instant},
    };
    use windows_sys::Win32::{
        Foundation::{BOOL, HWND, LPARAM, LRESULT, WPARAM},
        UI::WindowsAndMessaging::*,
    };
    static WINDOW: AtomicIsize = AtomicIsize::new(0);
    static CALL_HOOK: AtomicIsize = AtomicIsize::new(0);
    static GET_HOOK: AtomicIsize = AtomicIsize::new(0);
    static SENT: AtomicUsize = AtomicUsize::new(0);
    static POSTED: AtomicUsize = AtomicUsize::new(0);
    static CLOSE_SEEN: AtomicUsize = AtomicUsize::new(0);
    pub(super) fn trace(stage: &str) {
        if let Some(directory) = std::env::var_os("MINFOLDER_STARTUP_TRACE") {
            let value = format!(
                "{{\"stage\":\"{}\",\"ready\":{},\"sent\":{},\"posted\":{},\"closeSeen\":{}}}",
                stage,
                STATE.is_ready(),
                SENT.load(Ordering::Relaxed),
                POSTED.load(Ordering::Relaxed),
                CLOSE_SEEN.load(Ordering::Relaxed)
            );
            let _ = std::fs::write(
                std::path::PathBuf::from(directory).join(format!("startup-hook-{stage}.json")),
                value,
            );
        }
    }

    fn startup_close(hwnd: HWND, message: u32, param: WPARAM) {
        if message == WM_CLOSE || (message == WM_SYSCOMMAND && param & 0xfff0 == SC_CLOSE as usize)
        {
            CLOSE_SEEN.fetch_add(1, Ordering::Relaxed);
            if hwnd as isize != WINDOW.load(Ordering::Acquire) {
                trace("unmatched-close");
            }
        }
        if !STATE.is_ready()
            && hwnd as isize == WINDOW.load(Ordering::Acquire)
            && (message == WM_CLOSE
                || (message == WM_SYSCOMMAND && param & 0xfff0 == SC_CLOSE as usize))
        {
            // Explicit close before the app can write files. Avoid waiting for
            // WebView2's initialization to return to Tauri's event loop.
            trace("close");
            std::process::exit(0);
        }
    }
    unsafe extern "system" fn sent(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
        SENT.fetch_add(1, Ordering::Relaxed);
        if code >= 0 && lp != 0 {
            let msg = &*(lp as *const CWPSTRUCT);
            startup_close(msg.hwnd, msg.message, msg.wParam);
        }
        CallNextHookEx(null_mut(), code, wp, lp)
    }
    unsafe extern "system" fn posted(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
        POSTED.fetch_add(1, Ordering::Relaxed);
        if code >= 0 && lp != 0 {
            let msg = &*(lp as *const MSG);
            startup_close(msg.hwnd, msg.message, msg.wParam);
        }
        CallNextHookEx(null_mut(), code, wp, lp)
    }
    unsafe extern "system" fn find(hwnd: HWND, pid: LPARAM) -> BOOL {
        let mut owner = 0;
        GetWindowThreadProcessId(hwnd, &mut owner);
        if owner == pid as u32 && IsWindowVisible(hwnd) != 0 && GetWindow(hwnd, GW_OWNER).is_null()
        {
            let mut title = [0u16; 256];
            let length = GetWindowTextW(hwnd, title.as_mut_ptr(), title.len() as i32);
            let caption = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32 & WS_CAPTION == WS_CAPTION;
            if caption
                && length > 0
                && String::from_utf16_lossy(&title[..length as usize]).starts_with("MinFolder")
            {
                WINDOW.store(hwnd as isize, Ordering::Release);
                return 0;
            }
        }
        1
    }
    pub(super) fn unhook() {
        for slot in [&CALL_HOOK, &GET_HOOK] {
            let handle = slot.swap(0, Ordering::AcqRel);
            if handle != 0 {
                unsafe {
                    UnhookWindowsHookEx(handle as _);
                }
            }
        }
    }
    pub(super) fn watch() {
        let _ = thread::Builder::new()
            .name("minfolder-startup-close".into())
            .spawn(|| {
                while !STATE.is_ready() {
                    unsafe {
                        WINDOW.store(0, Ordering::Release);
                        EnumWindows(Some(find), std::process::id() as LPARAM);
                        let hwnd = WINDOW.load(Ordering::Acquire) as HWND;
                        if !hwnd.is_null() {
                            let id = GetWindowThreadProcessId(hwnd, null_mut());
                            if id != 0 {
                                let call =
                                    SetWindowsHookExW(WH_CALLWNDPROC, Some(sent), null_mut(), id);
                                let get =
                                    SetWindowsHookExW(WH_GETMESSAGE, Some(posted), null_mut(), id);
                                CALL_HOOK.store(call as isize, Ordering::Release);
                                GET_HOOK.store(get as isize, Ordering::Release);
                                if STATE.is_ready() {
                                    unhook();
                                    return;
                                }
                                if !call.is_null() && !get.is_null() {
                                    trace("installed");
                                    // Windows can deliver hook callbacks through
                                    // the installing thread: it must keep pumping
                                    // messages until normal close handling is ready.
                                    let tracing =
                                        std::env::var_os("MINFOLDER_STARTUP_TRACE").is_some();
                                    let mut sampled = Instant::now();
                                    let mut message: MSG = std::mem::zeroed();
                                    while !STATE.is_ready() {
                                        while PeekMessageW(
                                            &mut message,
                                            null_mut(),
                                            0,
                                            0,
                                            PM_REMOVE,
                                        ) != 0
                                        {
                                            TranslateMessage(&message);
                                            DispatchMessageW(&message);
                                        }
                                        if tracing
                                            && sampled.elapsed() >= Duration::from_millis(250)
                                        {
                                            trace("active");
                                            sampled = Instant::now();
                                        }
                                        thread::sleep(Duration::from_millis(10));
                                    }
                                    unhook();
                                    return;
                                }
                                unhook();
                            }
                        }
                    }
                    thread::sleep(Duration::from_millis(10));
                }
            });
    }
}
#[cfg(test)]
mod tests {
    use super::Readiness;
    #[test]
    fn file_mutation_is_blocked_until_normal_close_handling_is_ready() {
        let state = Readiness::new();
        assert!(state.guard_writes().is_err());
        state.mark_ready();
        assert!(state.guard_writes().is_ok());
    }
}
