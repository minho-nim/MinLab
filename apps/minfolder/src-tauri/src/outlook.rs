use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OutlookRequest {
    action: Action,
    entry_id: Option<String>,
    store_id: Option<String>,
    offset: Option<u32>,
    anchor: Option<String>,
    before: Option<i64>,
    #[serde(default)]
    ties: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Action {
    Defaults,
    Pick,
    List,
    Open,
}

#[tauri::command]
pub async fn outlook_request(request: OutlookRequest) -> Result<Value, String> {
    let action = match request.action {
        Action::Defaults => "defaults",
        Action::Pick => "pick",
        Action::List => "list",
        Action::Open => "open",
    };
    if !matches!(action, "pick" | "defaults")
        && ![&request.entry_id, &request.store_id].iter().all(|id| {
            id.as_ref().is_some_and(|id| {
                !id.is_empty() && id.len() <= 4096 && id.bytes().all(|byte| byte.is_ascii_hexdigit())
            })
        })
    {
        return Err("Outlook 연결 정보를 다시 선택해 주세요.".into());
    }
    if request.anchor.as_ref().is_some_and(|s| s.len() > 4096 || !s.bytes().all(|b| b.is_ascii_hexdigit())) {
        return Err("이전 메일 위치를 확인하지 못했어요.".into());
    }
    let payload = serde_json::json!({
        "action": action, "entryId": request.entry_id, "storeId": request.store_id, "offset": request.offset.unwrap_or(0), "anchor":request.anchor, "before":request.before, "ties":request.ties
    });
    tauri::async_runtime::spawn_blocking(move || run(action, payload))
        .await
        .map_err(|_| "Outlook 작업을 완료하지 못했어요.".to_string())?
}

#[cfg(not(windows))]
fn run(_: &str, _: Value) -> Result<Value, String> {
    Err("Windows의 클래식 Outlook에서 사용할 수 있어요.".into())
}

#[cfg(windows)]
fn run(action: &str, payload: Value) -> Result<Value, String> {
    use std::{
        io::{Read, Write},
        os::windows::process::CommandExt,
        path::PathBuf,
        process::{Command, Stdio},
        sync::Mutex,
        thread,
        time::{Duration, Instant},
    };

    static OUTLOOK: Mutex<()> = Mutex::new(());
    let _guard = OUTLOOK
        .try_lock()
        .map_err(|_| "이미 Outlook 작업을 진행 중이에요.".to_string())?;
    let failed = || "Outlook 응답을 받지 못했어요. 클래식 Outlook과 회사 접근 설정을 확인해 주세요.".to_string();
    let executable = PathBuf::from(std::env::var_os("SystemRoot").ok_or_else(failed)?)
        .join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
    let mut child = Command::new(executable)
        .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-STA", "-Command", include_str!("outlook.ps1")])
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| failed())?;
    let mut stdin = child.stdin.take().expect("piped stdin");
    let stdout = child.stdout.take().expect("piped stdout");
    let reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        stdout.take(8 * 1024 * 1024).read_to_end(&mut bytes)?;
        Ok::<_, std::io::Error>(bytes)
    });
    let write = stdin.write_all(payload.to_string().as_bytes());
    drop(stdin);
    let limit = Duration::from_secs(if action == "pick" { 180 } else { 45 });
    let start = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if write.is_ok() && start.elapsed() < limit => {
                thread::sleep(Duration::from_millis(50));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(failed());
            }
        }
    };
    if !status.success() {
        return Err(failed());
    }
    let bytes = reader.join().map_err(|_| failed())?.map_err(|_| failed())?;
    let response: Value = serde_json::from_slice(&bytes).map_err(|_| failed())?;
    if let Some(result) = response.get("result") {
        return Ok(result.clone());
    }
    Err(match response.get("error").and_then(Value::as_str) {
        Some("pick") => "Outlook에서 메일 폴더를 선택해 주세요.".into(),
        Some("list") => "지정한 Outlook 폴더를 읽지 못했어요. 폴더 위치나 접근 상태를 확인해 주세요.".into(),
        Some("open") => "Outlook 원본을 열지 못했어요. 메일이 이동했거나 현재 접근할 수 없어요.".into(),
        _ => failed(),
    })
}
