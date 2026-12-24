//! Mouse position for interactive wallpapers, taskbar gestures, and the typing pet's taps.
use crate::{desktop, stream, Shared};
use serde_json::json;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering::Relaxed},
        mpsc::{channel, Sender},
        OnceLock,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::{
    Foundation::*,
    System::Com::*,
    UI::{Accessibility::*, Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};

pub static VOLUME: AtomicBool = AtomicBool::new(false);
pub static ICONS: AtomicBool = AtomicBool::new(false);
pub static PET: AtomicBool = AtomicBool::new(false);
pub static EXACT: AtomicBool = AtomicBool::new(false);

enum Act {
    Volume(bool),
    TaskbarDouble(POINT),
}
static ACTS: OnceLock<Sender<Act>> = OnceLock::new();

fn on_taskbar(p: POINT) -> bool {
    matches!(desktop::root_class_at(p.x, p.y).as_str(), "Shell_TrayWnd" | "Shell_SecondaryTrayWnd")
}

unsafe extern "system" fn hook(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    static LAST: std::sync::Mutex<Option<(Instant, i32, i32)>> = std::sync::Mutex::new(None);
    if code == HC_ACTION as i32 {
        let m = &*(lp.0 as *const MSLLHOOKSTRUCT);
        match wp.0 as u32 {
            WM_MOUSEWHEEL if VOLUME.load(Relaxed) && on_taskbar(m.pt) => {
                let up = (m.mouseData >> 16) as i16 > 0;
                if let Some(tx) = ACTS.get() {
                    let _ = tx.send(Act::Volume(up));
                }
                return LRESULT(1);
            }
            WM_LBUTTONDOWN if ICONS.load(Relaxed) && on_taskbar(m.pt) => {
                if let Ok(mut last) = LAST.lock() {
                    let hit = last.is_some_and(|(t, x, y)| {
                        t.elapsed().as_millis() as u32 <= GetDoubleClickTime()
                            && (x - m.pt.x).abs() < 6
                            && (y - m.pt.y).abs() < 6
                    });
                    *last = if hit { None } else { Some((Instant::now(), m.pt.x, m.pt.y)) };
                    if hit {
                        if let Some(tx) = ACTS.get() {
                            let _ = tx.send(Act::TaskbarDouble(m.pt));
                        }
                    }
                }
            }
            _ => {}
        }
    }
    CallNextHookEx(None, code, wp, lp)
}

/// Double-clicking an app button on the taskbar must not hide the icons, only empty space.
fn taskbar_is_empty_at(ui: &Option<IUIAutomation>, p: POINT) -> bool {
    let Some(ui) = ui else { return false };
    unsafe {
        let Ok(el) = ui.ElementFromPoint(p) else { return false };
        let class = el.CurrentClassName().map(|s| s.to_string()).unwrap_or_default();
        let kind = el.CurrentControlType().unwrap_or(UIA_ButtonControlTypeId);
        !class.contains("Button")
            && ![UIA_ButtonControlTypeId, UIA_ListItemControlTypeId, UIA_MenuItemControlTypeId, UIA_SplitButtonControlTypeId]
                .contains(&kind)
    }
}

fn pet_rect() -> Option<RECT> {
    let mut r = RECT::default();
    unsafe { FindWindowW(None, windows::core::w!("DeskLoom pet")).and_then(|h| GetWindowRect(h, &mut r)) }.ok().map(|_| r)
}

/// Keys usually pressed by the left hand. With exact keys off this is all the pet is told.
fn left_hand(vk: i32) -> bool {
    matches!(vk, 0x09 | 0x10 | 0x11 | 0x14 | 0x1B | 0x31..=0x35 | 0xA0 | 0xA2 | 0xC0)
        || (0x41..=0x5A).contains(&vk) && b"QWERTASDFGZXCVB".contains(&(vk as u8))
}

pub fn media_key(vk: VIRTUAL_KEY) {
    unsafe {
        keybd_event(vk.0 as u8, 0, KEYEVENTF_EXTENDEDKEY, 0);
        keybd_event(vk.0 as u8, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0);
    }
}

pub fn spawn(app: AppHandle) {
    let (tx, rx) = channel();
    let _ = ACTS.set(tx);

    thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let ui: Option<IUIAutomation> = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok();
        for a in rx {
            match a {
                Act::Volume(up) => {
                    let vk = if up { VK_VOLUME_UP } else { VK_VOLUME_DOWN };
                    keybd_event(vk.0 as u8, 0, KEYEVENTF_EXTENDEDKEY, 0);
                    keybd_event(vk.0 as u8, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0);
                }
                Act::TaskbarDouble(p) => {
                    if taskbar_is_empty_at(&ui, p) {
                        desktop::toggle_icons();
                    }
                }
            }
        }
    });

    // The hook exists only while a taskbar feature is on.
    thread::spawn(|| unsafe {
        let mut h: Option<HHOOK> = None;
        loop {
            let want = VOLUME.load(Relaxed) || ICONS.load(Relaxed);
            if want && h.is_none() {
                h = SetWindowsHookExW(WH_MOUSE_LL, Some(hook), None, 0).ok();
            } else if !want {
                if let Some(x) = h.take() {
                    let _ = UnhookWindowsHookEx(x);
                }
            }
            MsgWaitForMultipleObjects(None, false, 400, QS_ALLINPUT);
            let mut m = MSG::default();
            while PeekMessageW(&mut m, None, 0, 0, PM_REMOVE).as_bool() {
                DispatchMessageW(&m);
            }
        }
    });

    thread::spawn(move || {
        let sh = app.state::<Shared>();
        let (mut last, mut was_down) = ((i32::MIN, 0), false);
        let mut keys = [false; 256];
        let mut pet_at = (0, 0);
        loop {
            thread::sleep(Duration::from_millis(20));
            let (x, y) = desktop::cursor_pos();
            let down = unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) } as u16 & 0x8000 != 0;
            if (x, y) != last || down != was_down {
                let on = desktop::over_desktop(x, y);
                let walls = sh.walls.lock().unwrap().clone();
                for w in walls.iter().filter(|w| !w.paused) {
                    let m = &w.mon;
                    let inside = x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h;
                    let _ = app.emit_to(
                        w.label.as_str(),
                        "cursor",
                        json!({
                            "x": (x - m.x) as f64 / m.w as f64, "y": (y - m.y) as f64 / m.h as f64,
                            "click": down && !was_down && on && inside, "on": on && inside
                        }),
                    );
                }
                last = (x, y);
                was_down = down;
            }
            let (pet, live) = (PET.load(Relaxed), stream::ON.load(Relaxed));
            if pet || live {
                let (exact, shown) = (EXACT.load(Relaxed), stream::KEYS.load(Relaxed));
                let tell = |name: &str, v: serde_json::Value| {
                    if live {
                        stream::send(name, &v.to_string());
                    }
                    if pet {
                        let _ = app.emit_to("pet", name, v);
                    }
                };
                for vk in 0x08..0xDFi32 {
                    let d = unsafe { GetAsyncKeyState(vk) } as u16 & 0x8000 != 0;
                    if d == std::mem::replace(&mut keys[vk as usize], d) || (0x10..=0x12).contains(&vk) {
                        continue; // unchanged, or a generic modifier that repeats its left/right version
                    }
                    // The desktop pet and the stream each get the real key only if they are allowed to.
                    let real = json!({ "vk": vk, "left": left_hand(vk), "down": d });
                    let vague = json!({ "vk": 0, "left": left_hand(vk), "down": true });
                    if live && (shown || d) {
                        stream::send("key", &if shown { &real } else { &vague }.to_string());
                    }
                    if pet && (exact || d) {
                        let _ = app.emit_to("pet", "key", if exact { real } else { vague });
                    }
                }
                let swap = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
                for (i, vk) in [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON].into_iter().enumerate() {
                    let d = unsafe { GetAsyncKeyState(vk.0 as i32) } as u16 & 0x8000 != 0;
                    if d != std::mem::replace(&mut keys[vk.0 as usize], d) {
                        let b = if swap && i < 2 { 1 - i } else { i };
                        tell("click", json!({ "b": b, "down": d }));
                    }
                }
                if (x, y) != pet_at {
                    pet_at = (x, y);
                    let (w, h) = unsafe { (GetSystemMetrics(SM_CXSCREEN).max(1), GetSystemMetrics(SM_CYSCREEN).max(1)) };
                    let at = |v: i32, m: i32| (v as f64 / m as f64).clamp(0.0, 1.0);
                    // Also where the pointer is in the pet's own picture, so it can look at it from anywhere.
                    let near = pet_rect().map(|r| ((x - r.left) as f64 / (r.right - r.left).max(1) as f64, (y - r.top) as f64 / (r.bottom - r.top).max(1) as f64));
                    tell("move", json!({ "x": at(x, w), "y": at(y, h), "px": near.map(|n| n.0), "py": near.map(|n| n.1) }));
                }
            }
        }
    });
}
