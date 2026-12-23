//! Shows the pet to streaming software (OBS "Browser" source) on this PC only.
//! The address holds a random key, and requests that don't name this PC are refused.
use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::{
        atomic::{AtomicBool, AtomicU16, Ordering::Relaxed},
        Mutex,
    },
    thread,
    time::Duration,
};

pub static ON: AtomicBool = AtomicBool::new(false);
/// Real keys may leave the app only when the user allowed it for the stream.
pub static KEYS: AtomicBool = AtomicBool::new(false);
static PORT: AtomicU16 = AtomicU16::new(0);
static CLIENTS: Mutex<Vec<TcpStream>> = Mutex::new(Vec::new());
static PET: Mutex<String> = Mutex::new(String::new());

pub type Asset = Option<(Vec<u8>, String)>;

fn push(s: &mut TcpStream, event: &str, data: &str) -> bool {
    s.write_all(format!("event: {event}\ndata: {data}\n\n").as_bytes()).is_ok()
}

pub fn send(event: &str, data: &str) {
    if ON.load(Relaxed) {
        CLIENTS.lock().unwrap().retain_mut(|s| push(s, event, data));
    }
}

/// The pet's look changed.
pub fn pet(json: String) {
    send("pet", &json);
    *PET.lock().unwrap() = json;
}

pub fn stop() {
    ON.store(false, Relaxed);
    CLIENTS.lock().unwrap().clear();
}

/// Starts once and keeps its port; returns it, or None if no port was free.
pub fn start(token: String, asset: impl Fn(&str) -> Asset + Send + Sync + Clone + 'static) -> Option<u16> {
    ON.store(true, Relaxed);
    let port = PORT.load(Relaxed);
    if port != 0 {
        return Some(port);
    }
    let l = (47811..47821).find_map(|p| TcpListener::bind(("127.0.0.1", p)).ok())?;
    let port = l.local_addr().ok()?.port();
    PORT.store(port, Relaxed);
    thread::spawn(move || {
        for s in l.incoming().flatten() {
            let (t, a) = (token.clone(), asset.clone());
            thread::spawn(move || serve(s, port, &t, a));
        }
    });
    Some(port)
}

fn reply(s: &mut TcpStream, status: &str, mime: &str, body: &[u8]) {
    let _ = s.write_all(format!("HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n", body.len()).as_bytes());
    let _ = s.write_all(body);
}

fn serve(mut s: TcpStream, port: u16, token: &str, asset: impl Fn(&str) -> Asset) {
    let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = s.set_write_timeout(Some(Duration::from_millis(300)));
    let _ = s.set_nodelay(true);
    let (mut buf, mut n) = ([0u8; 8192], 0);
    while n < buf.len() && !buf[..n].windows(4).any(|w| w == b"\r\n\r\n") {
        match s.read(&mut buf[n..]) {
            Ok(k) if k > 0 => n += k,
            _ => return,
        }
    }
    let text = String::from_utf8_lossy(&buf[..n]).into_owned();
    let mut lines = text.lines();
    let mut first = lines.next().unwrap_or("").split(' ');
    let (method, path) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
    let path = path.split('?').next().unwrap_or("");
    let host = lines.find_map(|l| l.split_once(':').filter(|(k, _)| k.eq_ignore_ascii_case("host")).map(|(_, v)| v.trim().to_string())).unwrap_or_default();
    let local = host == format!("127.0.0.1:{port}") || host == format!("localhost:{port}");
    if method != "GET" || !local || !ON.load(Relaxed) {
        return reply(&mut s, "404 Not Found", "text/plain", b"");
    }
    if let Some(f) = path.strip_prefix("/assets/").filter(|f| !f.contains("..")) {
        return match asset(&format!("assets/{f}")) {
            Some((b, m)) => reply(&mut s, "200 OK", &m, &b),
            None => reply(&mut s, "404 Not Found", "text/plain", b""),
        };
    }
    if path == format!("/{token}/") {
        return match asset("pet.html") {
            Some((b, _)) => {
                let page = String::from_utf8_lossy(&b).replacen("<head>", "<head><script>window.__STREAM__=1</script>", 1);
                reply(&mut s, "200 OK", "text/html; charset=utf-8", page.as_bytes())
            }
            None => reply(&mut s, "404 Not Found", "text/plain", b""),
        };
    }
    if path == format!("/{token}/events") {
        let head = "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: keep-alive\r\n\r\nretry: 1500\n\n";
        let pet = PET.lock().unwrap().clone();
        if s.write_all(head.as_bytes()).is_ok() && push(&mut s, "pet", &pet) {
            CLIENTS.lock().unwrap().push(s);
        }
        return;
    }
    reply(&mut s, "404 Not Found", "text/plain", b"");
}

#[cfg(test)]
mod tests {
    use super::*;
    fn get(port: u16, path: &str, host: &str) -> String {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.set_read_timeout(Some(Duration::from_millis(500))).unwrap();
        write!(s, "GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n").unwrap();
        let (mut out, mut b) = (Vec::new(), [0u8; 4096]);
        while let Ok(k) = s.read(&mut b) {
            if k == 0 {
                break;
            }
            out.extend_from_slice(&b[..k]);
        }
        String::from_utf8_lossy(&out).into_owned()
    }
    #[test]
    fn serves_only_with_the_key_and_only_to_this_pc() {
        let port = start("k3y".into(), |p| match p {
            "pet.html" => Some((b"<html><head></head></html>".to_vec(), "text/html".into())),
            "assets/a.js" => Some((b"1".to_vec(), "text/javascript".into())),
            _ => None,
        })
        .unwrap();
        pet("{\"kind\":\"owl\"}".into());
        let me = format!("127.0.0.1:{port}");
        assert!(get(port, "/k3y/?bg=00ff00", &me).contains("__STREAM__"));
        assert!(get(port, "/wrong/", &me).starts_with("HTTP/1.1 404"));
        assert!(get(port, "/wrong/events", &me).starts_with("HTTP/1.1 404"));
        assert!(get(port, "/k3y/events", "evil.example").starts_with("HTTP/1.1 404"));
        assert!(get(port, "/assets/../secret", &me).starts_with("HTTP/1.1 404"));
        assert!(get(port, "/assets/a.js", &me).ends_with("\r\n\r\n1"));
        let t = thread::spawn(move || get(port, "/k3y/events", &format!("localhost:{port}")));
        thread::sleep(Duration::from_millis(200));
        send("key", "{\"vk\":0}");
        let r = t.join().unwrap();
        assert!(r.contains("event: pet\ndata: {\"kind\":\"owl\"}") && r.contains("event: key"), "{r}");
        stop();
        assert!(get(port, "/k3y/", &me).starts_with("HTTP/1.1 404"));
    }
}
