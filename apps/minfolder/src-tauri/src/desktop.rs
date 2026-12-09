use crate::filesystem::{Entry, MoveRecord, Moved, Page, Workspace};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;
type Shared = Arc<Mutex<Workspace>>;
async fn work<T: Send + 'static>(
    state: &Shared,
    task: impl FnOnce(&mut Workspace) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let shared = state.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut ws = shared
            .lock()
            .map_err(|_| "파일 작업을 다시 시작해 주세요.".to_string())?;
        task(&mut ws)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn connect_root(state: tauri::State<'_, Shared>, path: String) -> Result<Entry, String> {
    work(&state, move |ws| ws.connect(&PathBuf::from(path))).await
}
#[tauri::command]
async fn connect_source(state: tauri::State<'_, Shared>, path: String) -> Result<Entry, String> {
    work(&state, move |ws| ws.connect_source(&PathBuf::from(path))).await
}
#[tauri::command]
async fn import_files(
    state: tauri::State<'_, Shared>,
    paths: Vec<PathBuf>,
) -> Result<Vec<Entry>, String> {
    work(&state, move |ws| ws.import_files(&paths)).await
}
async fn read_directory(state: &Shared, id: String, reset: bool, source: bool) -> Result<Page, String> {
    let shared = state.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let request = shared.lock()
            .map_err(|_| "파일 작업을 다시 시작해 주세요.".to_string())?
            .begin_directory_read(id, reset, source)?;
        request.run(&shared)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn list_directory(
    state: tauri::State<'_, Shared>,
    id: String,
    reset: bool,
) -> Result<Page, String> {
    read_directory(&state, id, reset, false).await
}
#[tauri::command]
async fn list_source_directory(state: tauri::State<'_, Shared>, id: String, reset: bool) -> Result<Page, String> {
    read_directory(&state, id, reset, true).await
}
#[tauri::command]
async fn create_folder(
    state: tauri::State<'_, Shared>,
    parent_id: String,
    name: String,
) -> Result<Option<Entry>, String> {
    crate::startup::guard_writes()?;
    work(&state, move |ws| ws.create_folder(&parent_id, &name)).await
}
#[tauri::command]
async fn move_file(
    state: tauri::State<'_, Shared>,
    source_id: String,
    target_id: String,
) -> Result<Moved, String> {
    crate::startup::guard_writes()?;
    work(&state, move |ws| ws.move_file(&source_id, &target_id)).await
}
#[tauri::command]
async fn move_folder(
    state: tauri::State<'_, Shared>,
    source_id: String,
    target_id: String,
) -> Result<Moved, String> {
    crate::startup::guard_writes()?;
    work(&state, move |ws| ws.move_folder(&source_id, &target_id)).await
}
#[tauri::command]
async fn move_history(state: tauri::State<'_, Shared>) -> Result<Vec<MoveRecord>, String> {
    work(&state, |ws| ws.move_history()).await
}
#[tauri::command]
async fn undo_move(state: tauri::State<'_, Shared>, id: String) -> Result<Moved, String> {
    crate::startup::guard_writes()?;
    work(&state, move |ws| ws.undo_move(&id)).await
}
#[tauri::command]
async fn clear_move_history(state: tauri::State<'_, Shared>) -> Result<(), String> {
    crate::startup::guard_writes()?;
    work(&state, |ws| ws.clear_move_history()).await
}
#[tauri::command]
async fn open_entry(
    app: tauri::AppHandle,
    state: tauri::State<'_, Shared>,
    id: String,
    directory: bool,
) -> Result<(), String> {
    let path = work(&state, move |ws| ws.openable(&id, directory)).await?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("기본 프로그램으로 열지 못했어요. {e}"))
}
#[tauri::command]
async fn prepare_update(state: tauri::State<'_, Shared>, installing: bool) -> Result<(), String> {
    crate::startup::guard_writes()?;
    // This mutex is held for an entire file move: wait for it before freezing new writes.
    work(&state, move |ws| {
        ws.set_installing(installing);
        Ok(())
    })
    .await
}
#[tauri::command]
fn complete_startup() { crate::startup::complete(); }
pub fn run() {
    crate::startup::watch();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Shared::default())
        .setup(|app| {
            #[cfg(windows)]
            if let (Some(window), Some(icon)) =
                (app.get_webview_window("main"), app.default_window_icon())
            {
                let _ = window.set_icon(icon.clone());
            }
            let directory = app.path().app_local_data_dir()?;
            let state = app.state::<Shared>();
            if let Ok(mut ws) = state.lock() {
                let _ = ws.configure_recovery(&directory);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            connect_root,
            connect_source,
            list_source_directory,
            import_files,
            list_directory,
            create_folder,
            move_file,
            move_folder,
            move_history,
            undo_move,
            clear_move_history,
            open_entry,
            prepare_update,
            complete_startup,
            crate::outlook::outlook_request
        ])
        .run(tauri::generate_context!())
        .expect("MinFolder를 시작하지 못했습니다.");
}
