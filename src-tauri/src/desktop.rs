//! Everything that touches the Windows desktop itself: monitors, the layer behind the
//! icons, "is something covering this screen", icon visibility, cursors, lock screen.
use crate::config::{CursorImg, CursorSet};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::Serialize;
use std::{ffi::c_void, mem::size_of};
use windows::{
    core::{w, BOOL, HSTRING, PCWSTR},
    Win32::{
        Foundation::*,
        Graphics::{Dwm::*, Gdi::*},
        System::Power::*,
        UI::{HiDpi::*, Shell::ShellExecuteW, WindowsAndMessaging::*},
    },
};

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Mon {
    pub key: String,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub scale: f64,
    pub primary: bool,
}

fn hwnd(h: isize) -> HWND {
    HWND(h as *mut c_void)
}

pub fn class_of(h: HWND) -> String {
    let mut b = [0u16; 128];
    let n = unsafe { GetClassNameW(h, &mut b) };
    String::from_utf16_lossy(&b[..n.max(0) as usize])
}

pub fn monitors() -> Vec<Mon> {
    unsafe extern "system" fn cb(m: HMONITOR, _: HDC, _: *mut RECT, l: LPARAM) -> BOOL {
        let out = &mut *(l.0 as *mut Vec<Mon>);
        let mut i = MONITORINFOEXW::default();
        i.monitorInfo.cbSize = size_of::<MONITORINFOEXW>() as u32;
        if GetMonitorInfoW(m, &mut i as *mut _ as *mut MONITORINFO).as_bool() {
            let r = i.monitorInfo.rcMonitor;
            let (mut dx, mut dy) = (96, 96);
            let _ = GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
            let end = i.szDevice.iter().position(|c| *c == 0).unwrap_or(i.szDevice.len());
            out.push(Mon {
                key: String::from_utf16_lossy(&i.szDevice[..end]).replace("\\\\.\\", ""),
                x: r.left,
                y: r.top,
                w: r.right - r.left,
                h: r.bottom - r.top,
                scale: dx as f64 / 96.0,
                primary: i.monitorInfo.dwFlags & 1 != 0,
            });
        }
        true.into()
    }
    let mut v: Vec<Mon> = vec![];
    unsafe {
        let _ = EnumDisplayMonitors(None, None, Some(cb), LPARAM(&mut v as *mut _ as isize));
    }
    v.sort_by_key(|m| (!m.primary, m.x, m.y));
    v
}

/// The window that owns the desktop icons, and the layer that sits right below them.
fn icon_host() -> Option<(HWND, HWND)> {
    unsafe extern "system" fn cb(h: HWND, l: LPARAM) -> BOOL {
        if let Ok(view) = FindWindowExW(Some(h), None, w!("SHELLDLL_DefView"), None) {
            *(l.0 as *mut Option<(HWND, HWND)>) = Some((h, view));
            return false.into();
        }
        true.into()
    }
    let mut out: Option<(HWND, HWND)> = None;
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut out as *mut _ as isize));
    }
    out
}

/// Put one of our windows behind the desktop icons, covering one monitor.
pub fn attach(h: isize, m: &Mon) -> Result<(), String> {
    let h = hwnd(h);
    unsafe {
        let progman = FindWindowW(w!("Progman"), None).map_err(|_| "Windows desktop not found (is Explorer running?)")?;
        // Ask Explorer to split the wallpaper layer from the icon layer.
        SendMessageTimeoutW(progman, 0x052C, WPARAM(0xD), LPARAM(1), SMTO_NORMAL, 1000, None);

        let st = GetWindowLongPtrW(h, GWL_STYLE) as u32;
        let drop = WS_POPUP.0 | WS_CAPTION.0 | WS_THICKFRAME.0 | WS_SYSMENU.0 | WS_MINIMIZEBOX.0 | WS_MAXIMIZEBOX.0;
        SetWindowLongPtrW(h, GWL_STYLE, ((st & !drop) | WS_CHILD.0 | WS_CLIPCHILDREN.0) as isize);

        // Windows 11 24H2+ keeps icons and wallpaper together inside Progman ("raised" desktop).
        let raised = GetWindowLongPtrW(progman, GWL_EXSTYLE) as u32 & WS_EX_NOREDIRECTIONBITMAP.0 != 0;
        let (parent, after) = if raised {
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
            SetWindowLongPtrW(h, GWL_EXSTYLE, (ex | WS_EX_LAYERED.0) as isize);
            let _ = SetLayeredWindowAttributes(h, COLORREF(0), 255, LWA_ALPHA);
            let view = FindWindowExW(Some(progman), None, w!("SHELLDLL_DefView"), None).unwrap_or(HWND_TOP);
            (progman, view)
        } else {
            let worker = icon_host()
                .and_then(|(host, _)| FindWindowExW(None, Some(host), w!("WorkerW"), None).ok())
                .unwrap_or(progman);
            (worker, HWND_TOP)
        };
        SetParent(h, Some(parent)).map_err(|e| format!("Could not join the desktop layer: {e}"))?;
        let mut p = POINT { x: m.x, y: m.y };
        let _ = ScreenToClient(parent, &mut p);
        SetWindowPos(h, Some(after), p.x, p.y, m.w, m.h, SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW)
            .map_err(|e| e.to_string())?;
        if raised {
            if let Ok(ww) = FindWindowExW(Some(progman), None, w!("WorkerW"), None) {
                let _ = SetWindowPos(ww, Some(HWND_BOTTOM), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
        }
    }
    Ok(())
}

/// False once Explorer restarts and takes our child windows down with it.
pub fn alive(h: isize) -> bool {
    unsafe { IsWindow(Some(hwnd(h))).as_bool() && GetParent(hwnd(h)).is_ok() }
}

/// Repaint the user's normal wallpaper when we leave.
pub fn restore_wallpaper() {
    unsafe {
        let _ = SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, None, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
    }
}

pub fn cursor_pos() -> (i32, i32) {
    let mut p = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut p);
    }
    (p.x, p.y)
}

pub fn root_class_at(x: i32, y: i32) -> String {
    unsafe {
        let h = WindowFromPoint(POINT { x, y });
        class_of(GetAncestor(h, GA_ROOT))
    }
}

pub fn over_desktop(x: i32, y: i32) -> bool {
    matches!(root_class_at(x, y).as_str(), "Progman" | "WorkerW")
}

/// Which of these monitors are hidden by a maximized or fullscreen window.
pub fn covered(mons: &[Mon], mode: &str) -> Vec<bool> {
    struct Ctx<'a> {
        mons: &'a [Mon],
        maximized: bool,
        out: Vec<bool>,
    }
    unsafe extern "system" fn cb(h: HWND, l: LPARAM) -> BOOL {
        let c = &mut *(l.0 as *mut Ctx);
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
            return true.into();
        }
        let ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
        // Click-through and tool windows are overlays (GPU overlays, screen recorders), not apps.
        if ex & (WS_EX_TRANSPARENT.0 | WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 {
            return true.into();
        }
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut cloaked as *mut _ as *mut c_void, 4);
        if cloaked != 0 || matches!(class_of(h).as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
            return true.into();
        }
        let zoomed = c.maximized && IsZoomed(h).as_bool();
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r).is_err() {
            return true.into();
        }
        for (i, m) in c.mons.iter().enumerate() {
            let full = r.left <= m.x && r.top <= m.y && r.right >= m.x + m.w && r.bottom >= m.y + m.h;
            let (cx, cy) = ((r.left + r.right) / 2, (r.top + r.bottom) / 2);
            let inside = cx >= m.x && cx < m.x + m.w && cy >= m.y && cy < m.y + m.h;
            if full || (zoomed && inside) {
                c.out[i] = true;
            }
        }
        true.into()
    }
    let mut c = Ctx { mons, maximized: mode == "maximized", out: vec![false; mons.len()] };
    if mode != "never" {
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut c as *mut _ as isize));
        }
    }
    c.out
}

pub fn on_battery() -> bool {
    let mut s = SYSTEM_POWER_STATUS::default();
    unsafe { GetSystemPowerStatus(&mut s).is_ok() && s.ACLineStatus == 0 }
}

pub fn icons_visible() -> bool {
    unsafe {
        icon_host()
            .and_then(|(_, v)| FindWindowExW(Some(v), None, w!("SysListView32"), None).ok())
            .map(|l| IsWindowVisible(l).as_bool())
            .unwrap_or(true)
    }
}

/// Same command as right-click > View > Show desktop icons.
pub fn toggle_icons() {
    if let Some((_, view)) = icon_host() {
        unsafe {
            SendMessageTimeoutW(view, WM_COMMAND, WPARAM(0x7402), LPARAM(0), SMTO_ABORTIFHUNG, 1000, None);
        }
    }
}

fn make_cursor(c: &CursorImg) -> Result<HCURSOR, String> {
    let s = c.size as i32;
    let px = B64.decode(&c.rgba).map_err(|e| e.to_string())?;
    if !(16..=128).contains(&s) || px.len() != (s * s * 4) as usize || c.hx >= c.size || c.hy >= c.size {
        return Err("Cursor picture has the wrong size".into());
    }
    unsafe {
        let hdr = BITMAPV5HEADER {
            bV5Size: size_of::<BITMAPV5HEADER>() as u32,
            bV5Width: s,
            bV5Height: -s,
            bV5Planes: 1,
            bV5BitCount: 32,
            bV5Compression: BI_BITFIELDS,
            bV5RedMask: 0x00ff_0000,
            bV5GreenMask: 0x0000_ff00,
            bV5BlueMask: 0x0000_00ff,
            bV5AlphaMask: 0xff00_0000,
            ..Default::default()
        };
        let mut bits: *mut c_void = std::ptr::null_mut();
        let color = CreateDIBSection(None, &hdr as *const _ as *const BITMAPINFO, DIB_RGB_COLORS, &mut bits, None, 0)
            .map_err(|e| e.to_string())?;
        let dst = std::slice::from_raw_parts_mut(bits as *mut u8, px.len());
        for (d, s) in dst.chunks_exact_mut(4).zip(px.chunks_exact(4)) {
            d.copy_from_slice(&[s[2], s[1], s[0], s[3]]);
        }
        let zeros = vec![0u8; ((s + 15) / 16 * 2 * s) as usize];
        let mask = CreateBitmap(s, s, 1, 1, Some(zeros.as_ptr() as *const c_void));
        let info = ICONINFO { fIcon: false.into(), xHotspot: c.hx, yHotspot: c.hy, hbmMask: mask, hbmColor: color };
        let icon = CreateIconIndirect(&info);
        let _ = DeleteObject(color.into());
        let _ = DeleteObject(mask.into());
        Ok(HCURSOR(icon.map_err(|e| e.to_string())?.0))
    }
}

pub fn set_cursor(set: &CursorSet) -> Result<(), String> {
    // SetSystemCursor takes ownership of the handle, so each role needs its own.
    for (role, img) in [(OCR_NORMAL, &set.arrow), (OCR_HAND, &set.hand), (OCR_APPSTARTING, &set.arrow)] {
        let c = make_cursor(img)?;
        unsafe { SetSystemCursor(c, role).map_err(|e| e.to_string())? };
    }
    Ok(())
}

/// Back to the user's own cursor scheme.
pub fn reset_cursor() {
    unsafe {
        let _ = SystemParametersInfoW(SPI_SETCURSORS, 0, None, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
    }
}

pub fn set_lock_screen(path: &str) -> Result<(), String> {
    use windows::{Storage::StorageFile, System::UserProfile::LockScreen};
    let go = || -> windows::core::Result<()> {
        let f = StorageFile::GetFileFromPathAsync(&HSTRING::from(path))?.get()?;
        LockScreen::SetImageFileAsync(&f)?.get()
    };
    go().map_err(|e| format!("Windows refused the lock screen change: {}", e.message()))
}

pub fn open_url(url: &str) {
    if url.starts_with("https://") || url.starts_with("http://") {
        let u = HSTRING::from(url);
        unsafe {
            ShellExecuteW(None, w!("open"), &u, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL);
        }
    }
}
