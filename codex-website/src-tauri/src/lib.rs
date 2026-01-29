#[cfg(windows)]
use rfd::FileDialog;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicI32, Ordering},
        Arc,
    },
};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, Runtime, State, WindowEvent};

const DB_FILE_NAME: &str = "focus-memo-state.db";
const TRAY_ID: &str = "main-tray";
const TRAY_MENU_SHOW: &str = "tray_show";
const TRAY_MENU_QUIT: &str = "tray_quit";
const SNAP_THRESHOLD_DEFAULT_PX: i32 = 12;
const COMPLETION_HISTORY_LIMIT: i64 = 50;
const COLUMN_DRAG_HISTORY_LIMIT: i64 = 50;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Task {
    id: String,
    title: String,
    description: String,
    due: String,
    completed: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Column {
    id: String,
    title: String,
    tasks: Vec<Task>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct CompletionStats {
    total_completed: u32,
    last_completed_at: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CompletionEvent {
    task_id: String,
    title: String,
    column_id: String,
    completed_at: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ColumnDragEvent {
    column_id: String,
    from_index: i32,
    to_index: i32,
    moved_at: String,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct PersistedState {
    columns: HashMap<String, Column>,
    column_order: Vec<String>,
    dark_mode: bool,
    completion_stats: CompletionStats,
    completion_history: Vec<CompletionEvent>,
    column_drag_history: Vec<ColumnDragEvent>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AppStatePayload {
    columns: HashMap<String, Column>,
    column_order: Vec<String>,
    dark_mode: bool,
}

struct SnapSettings {
    threshold_px: AtomicI32,
}

fn db_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join(DB_FILE_NAME))
}

fn init_db_schema(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS columns (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            sort_index INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            column_id TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            due TEXT NOT NULL,
            completed INTEGER NOT NULL,
            sort_index INTEGER NOT NULL,
            FOREIGN KEY(column_id) REFERENCES columns(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS completion_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_id TEXT NOT NULL,
            title TEXT NOT NULL,
            column_id TEXT NOT NULL,
            completed_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS column_drag_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            column_id TEXT NOT NULL,
            from_index INTEGER NOT NULL,
            to_index INTEGER NOT NULL,
            moved_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tasks_column ON tasks(column_id, sort_index);
        CREATE INDEX IF NOT EXISTS idx_completion_events_time ON completion_events(completed_at);
        CREATE INDEX IF NOT EXISTS idx_column_drag_time ON column_drag_events(moved_at);
        ",
    )
}

fn open_db(app: &tauri::AppHandle) -> Result<Connection, String> {
    let path = db_path(app)?;
    let conn = Connection::open(&path).map_err(|error| error.to_string())?;
    if let Err(_error) = init_db_schema(&conn) {
        let _ = fs::remove_file(&path);
        let conn = Connection::open(&path).map_err(|error| error.to_string())?;
        init_db_schema(&conn).map_err(|error| error.to_string())?;
        return Ok(conn);
    }
    Ok(conn)
}

fn get_setting(conn: &Connection, key: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
}

fn set_setting(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

fn copy_db_file(from: &PathBuf, to: &PathBuf) -> Result<(), String> {
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    fs::copy(from, to).map_err(|error| error.to_string())?;
    Ok(())
}

#[tauri::command]
#[allow(non_snake_case)]
fn export_db(app: tauri::AppHandle, suggestedName: Option<String>) -> Result<(), String> {
    #[cfg(windows)]
    {
        let source = db_path(&app)?;
        let mut dialog = FileDialog::new();
        if let Some(name) = suggestedName.as_ref() {
            dialog = dialog.set_file_name(name);
        }
        let Some(target) = dialog.save_file() else {
            return Ok(());
        };
        copy_db_file(&source, &target)?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        let _ = suggestedName;
        Err("export_db not supported on this platform".to_string())
    }
}

#[tauri::command]
fn import_db(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        let Some(source) = FileDialog::new().pick_file() else {
            return Ok(());
        };
        let target = db_path(&app)?;
        let backup = target.with_extension("db.bak");

        if target.exists() {
            fs::copy(&target, &backup).map_err(|error| error.to_string())?;
        }

        if let Err(error) = copy_db_file(&source, &target) {
            if backup.exists() {
                let _ = fs::copy(&backup, &target);
            }
            return Err(error);
        }

        let conn = open_db(&app)?;
        if let Err(error) = init_db_schema(&conn) {
            if backup.exists() {
                let _ = fs::copy(&backup, &target);
            }
            return Err(error.to_string());
        }

        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("import_db not supported on this platform".to_string())
    }
}

#[tauri::command]
fn reset_db(app: tauri::AppHandle) -> Result<(), String> {
    let target = db_path(&app)?;
    if target.exists() {
        fs::remove_file(&target).map_err(|error| error.to_string())?;
    }
    let conn = open_db(&app)?;
    init_db_schema(&conn).map_err(|error| error.to_string())?;
    Ok(())
}

fn log_utf8_bytes(label: &str, value: &str) {
    let bytes = value.as_bytes();
    let preview_len = bytes.len().min(64);
    let preview = bytes[..preview_len]
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(" ");
    println!(
        "[utf8-bytes] {} len={} preview={}",
        label,
        bytes.len(),
        preview
    );
}

fn log_state_strings(label: &str, state: &PersistedState) {
    println!("[debug] {}", label);
    for (column_id, column) in &state.columns {
        log_utf8_bytes(&format!("column.title id={}", column_id), &column.title);
        for task in &column.tasks {
            log_utf8_bytes(&format!("task.title id={}", task.id), &task.title);
            if !task.description.is_empty() {
                log_utf8_bytes(
                    &format!("task.description id={}", task.id),
                    &task.description,
                );
            }
        }
    }
    for event in &state.completion_history {
        log_utf8_bytes(
            &format!("completion.title task_id={}", event.task_id),
            &event.title,
        );
    }
    for event in &state.column_drag_history {
        log_utf8_bytes(
            &format!("column_drag.column_id {}", event.column_id),
            &event.column_id,
        );
    }
}

fn log_payload_strings(label: &str, payload: &AppStatePayload) {
    println!("[debug] {}", label);
    for (column_id, column) in &payload.columns {
        log_utf8_bytes(&format!("column.title id={}", column_id), &column.title);
        for task in &column.tasks {
            log_utf8_bytes(&format!("task.title id={}", task.id), &task.title);
            if !task.description.is_empty() {
                log_utf8_bytes(
                    &format!("task.description id={}", task.id),
                    &task.description,
                );
            }
        }
    }
}

fn log_completion_event(label: &str, event: &CompletionEvent) {
    println!("[debug] {}", label);
    log_utf8_bytes("completion.title", &event.title);
}

fn log_column_drag_event(label: &str, event: &ColumnDragEvent) {
    println!("[debug] {}", label);
    log_utf8_bytes("column_drag.column_id", &event.column_id);
}

fn bool_to_int(value: bool) -> i32 {
    if value {
        1
    } else {
        0
    }
}

fn int_to_bool(value: i32) -> bool {
    value != 0
}

fn load_state_from_db(app: &tauri::AppHandle) -> PersistedState {
    let conn = match open_db(app) {
        Ok(conn) => conn,
        Err(error) => {
            println!("[db] open error: {}", error);
            return PersistedState::default();
        }
    };

    let mut columns: HashMap<String, Column> = HashMap::new();
    let mut column_order: Vec<String> = Vec::new();

    let mut stmt = match conn.prepare(
        "SELECT id, title, sort_index FROM columns ORDER BY sort_index ASC",
    ) {
        Ok(stmt) => stmt,
        Err(error) => {
            println!("[db] columns query error: {}", error);
            return PersistedState::default();
        }
    };

    let column_rows = match stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, i32>(2)?,
        ))
    }) {
        Ok(rows) => rows,
        Err(error) => {
            println!("[db] columns map error: {}", error);
            return PersistedState::default();
        }
    };

    for row in column_rows.flatten() {
        let (id, title, _index) = row;
        columns.insert(
            id.clone(),
            Column {
                id: id.clone(),
                title,
                tasks: Vec::new(),
            },
        );
        column_order.push(id);
    }

    let mut task_stmt = match conn.prepare(
        "SELECT id, column_id, title, description, due, completed, sort_index
         FROM tasks ORDER BY column_id ASC, sort_index ASC",
    ) {
        Ok(stmt) => stmt,
        Err(error) => {
            println!("[db] tasks query error: {}", error);
            return PersistedState::default();
        }
    };

    let task_rows = match task_stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, String>(4)?,
            row.get::<_, i32>(5)?,
        ))
    }) {
        Ok(rows) => rows,
        Err(error) => {
            println!("[db] tasks map error: {}", error);
            return PersistedState::default();
        }
    };

    for row in task_rows.flatten() {
        let (id, column_id, title, description, due, completed) = row;
        let task = Task {
            id,
            title,
            description,
            due,
            completed: int_to_bool(completed),
        };
        if let Some(column) = columns.get_mut(&column_id) {
            column.tasks.push(task);
        } else {
            columns.insert(
                column_id.clone(),
                Column {
                    id: column_id.clone(),
                    title: column_id.clone(),
                    tasks: vec![task],
                },
            );
            column_order.push(column_id);
        }
    }

    let dark_mode = get_setting(&conn, "dark_mode")
        .ok()
        .flatten()
        .map(|value| value == "1" || value.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    let completion_stats = conn
        .query_row(
            "SELECT COUNT(*), MAX(completed_at) FROM completion_events",
            [],
            |row| {
                Ok(CompletionStats {
                    total_completed: row.get::<_, i64>(0)? as u32,
                    last_completed_at: row.get::<_, Option<String>>(1)?,
                })
            },
        )
        .unwrap_or_default();

    let completion_history = match conn.prepare(
        "SELECT task_id, title, column_id, completed_at
         FROM completion_events
         ORDER BY id DESC
         LIMIT ?1",
    ) {
        Ok(mut stmt) => match stmt.query_map(params![COMPLETION_HISTORY_LIMIT], |row| {
            Ok(CompletionEvent {
                task_id: row.get(0)?,
                title: row.get(1)?,
                column_id: row.get(2)?,
                completed_at: row.get(3)?,
            })
        }) {
            Ok(rows) => rows.flatten().collect::<Vec<_>>(),
            Err(error) => {
                println!("[db] completion history map error: {}", error);
                Vec::new()
            }
        },
        Err(error) => {
            println!("[db] completion history prepare error: {}", error);
            Vec::new()
        }
    };

    let column_drag_history = match conn.prepare(
        "SELECT column_id, from_index, to_index, moved_at
         FROM column_drag_events
         ORDER BY id DESC
         LIMIT ?1",
    ) {
        Ok(mut stmt) => match stmt.query_map(params![COLUMN_DRAG_HISTORY_LIMIT], |row| {
            Ok(ColumnDragEvent {
                column_id: row.get(0)?,
                from_index: row.get(1)?,
                to_index: row.get(2)?,
                moved_at: row.get(3)?,
            })
        }) {
            Ok(rows) => rows.flatten().collect::<Vec<_>>(),
            Err(error) => {
                println!("[db] column drag history map error: {}", error);
                Vec::new()
            }
        },
        Err(error) => {
            println!("[db] column drag history prepare error: {}", error);
            Vec::new()
        }
    };

    PersistedState {
        columns,
        column_order,
        dark_mode,
        completion_stats,
        completion_history,
        column_drag_history,
    }
}

fn save_state_to_db(app: &tauri::AppHandle, payload: AppStatePayload) -> Result<(), String> {
    let mut conn = open_db(app)?;
    let tx = conn.transaction().map_err(|error| error.to_string())?;

    tx.execute("DELETE FROM tasks", [])
        .map_err(|error| error.to_string())?;
    tx.execute("DELETE FROM columns", [])
        .map_err(|error| error.to_string())?;

    let mut order_index = 0;
    for column_id in &payload.column_order {
        if let Some(column) = payload.columns.get(column_id) {
            tx.execute(
                "INSERT INTO columns (id, title, sort_index) VALUES (?1, ?2, ?3)",
                params![column.id, column.title, order_index],
            )
            .map_err(|error| error.to_string())?;
            order_index += 1;
        }
    }

    for (column_id, column) in &payload.columns {
        if payload.column_order.contains(column_id) {
            continue;
        }
        tx.execute(
            "INSERT INTO columns (id, title, sort_index) VALUES (?1, ?2, ?3)",
            params![column.id, column.title, order_index],
        )
        .map_err(|error| error.to_string())?;
        order_index += 1;
    }

    {
        let mut task_insert = tx
            .prepare(
                "INSERT INTO tasks (id, column_id, title, description, due, completed, sort_index)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            )
            .map_err(|error| error.to_string())?;

        for (column_id, column) in &payload.columns {
            for (index, task) in column.tasks.iter().enumerate() {
                task_insert
                    .execute(params![
                        task.id,
                        column_id,
                        task.title,
                        task.description,
                        task.due,
                        bool_to_int(task.completed),
                        index as i32
                    ])
                    .map_err(|error| error.to_string())?;
            }
        }
    }

    set_setting(&tx, "dark_mode", if payload.dark_mode { "1" } else { "0" })
        .map_err(|error| error.to_string())?;

    tx.commit().map_err(|error| error.to_string())?;
    Ok(())
}

fn append_completion_event(
    app: &tauri::AppHandle,
    event: CompletionEvent,
) -> Result<CompletionStats, String> {
    let conn = open_db(app)?;
    conn.execute(
        "INSERT INTO completion_events (task_id, title, column_id, completed_at)
         VALUES (?1, ?2, ?3, ?4)",
        params![event.task_id, event.title, event.column_id, event.completed_at],
    )
    .map_err(|error| error.to_string())?;

    let stats = conn
        .query_row(
            "SELECT COUNT(*), MAX(completed_at) FROM completion_events",
            [],
            |row| {
                Ok(CompletionStats {
                    total_completed: row.get::<_, i64>(0)? as u32,
                    last_completed_at: row.get::<_, Option<String>>(1)?,
                })
            },
        )
        .map_err(|error| error.to_string())?;

    Ok(stats)
}

fn append_column_drag_event(app: &tauri::AppHandle, event: ColumnDragEvent) -> Result<(), String> {
    let conn = open_db(app)?;
    conn.execute(
        "INSERT INTO column_drag_events (column_id, from_index, to_index, moved_at)
         VALUES (?1, ?2, ?3, ?4)",
        params![event.column_id, event.from_index, event.to_index, event.moved_at],
    )
    .map_err(|error| error.to_string())?;
    Ok(())
}
fn sanitize_snap_threshold(value: i32) -> i32 {
    value.max(0)
}

#[tauri::command]
fn get_snap_threshold(state: State<'_, SnapSettings>) -> i32 {
    state.threshold_px.load(Ordering::SeqCst)
}

#[tauri::command]
fn set_snap_threshold(app: tauri::AppHandle, state: State<'_, SnapSettings>, threshold: i32) -> i32 {
    let threshold = sanitize_snap_threshold(threshold);
    state.threshold_px.store(threshold, Ordering::SeqCst);
    if let Ok(conn) = open_db(&app) {
        let _ = set_setting(&conn, "snap_threshold", &threshold.to_string());
    }
    threshold
}

fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, TRAY_MENU_SHOW, "열기", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, TRAY_MENU_QUIT, "종료", true, None::<&str>)?;
    let menu = Menu::new(app)?;
    menu.append(&show_item)?;
    menu.append(&quit_item)?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip("codex-website")
        .on_menu_event(|app, event| match event.id().as_ref() {
            TRAY_MENU_SHOW => show_main_window(app),
            TRAY_MENU_QUIT => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    ..
                } | TrayIconEvent::DoubleClick { .. }
            ) {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    let tray = builder.build(app)?;
    app.manage(tray);
    Ok(())
}

fn snap_window_to_monitor<R: Runtime>(
    window: &tauri::WebviewWindow<R>,
    threshold: i32,
) -> tauri::Result<bool> {
    let monitor = match window.current_monitor()? {
        Some(monitor) => monitor,
        None => return Ok(false),
    };

    let position = window.outer_position()?;
    let size = window.outer_size()?;
    let work_area = monitor.work_area();
    let left = work_area.position.x;
    let top = work_area.position.y;
    let right = work_area.position.x + work_area.size.width as i32 - size.width as i32;
    let bottom = work_area.position.y + work_area.size.height as i32 - size.height as i32;

    let mut snapped_x = position.x;
    let mut snapped_y = position.y;
    let mut snapped = false;

    if (position.x - left).abs() <= threshold {
        snapped_x = left;
        snapped = true;
    } else if (position.x - right).abs() <= threshold {
        snapped_x = right;
        snapped = true;
    }

    if (position.y - top).abs() <= threshold {
        snapped_y = top;
        snapped = true;
    } else if (position.y - bottom).abs() <= threshold {
        snapped_y = bottom;
        snapped = true;
    }

    if snapped && (snapped_x != position.x || snapped_y != position.y) {
        window.set_position(tauri::Position::Physical(PhysicalPosition {
            x: snapped_x,
            y: snapped_y,
        }))?;
        return Ok(true);
    }

    Ok(false)
}


#[tauri::command]
fn load_app_state(app: tauri::AppHandle) -> PersistedState {
    let state = load_state_from_db(&app);
    log_state_strings("load_app_state return", &state);
    state
}

#[tauri::command]
fn save_app_state(app: tauri::AppHandle, payload: AppStatePayload) -> Result<(), String> {
    log_payload_strings("save_app_state input", &payload);
    save_state_to_db(&app, payload)?;
    let state = load_state_from_db(&app);
    log_state_strings("save_app_state persisted", &state);
    Ok(())
}

#[tauri::command]
fn log_completion(app: tauri::AppHandle, event: CompletionEvent) -> Result<CompletionStats, String> {
    log_completion_event("log_completion input", &event);
    let stats = append_completion_event(&app, event)?;
    let state = load_state_from_db(&app);
    log_state_strings("log_completion persisted", &state);
    Ok(stats)
}

#[tauri::command]
fn log_column_drag(app: tauri::AppHandle, event: ColumnDragEvent) -> Result<(), String> {
    log_column_drag_event("log_column_drag input", &event);
    append_column_drag_event(&app, event)?;
    let state = load_state_from_db(&app);
    log_state_strings("log_column_drag persisted", &state);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    {
        unsafe {
            use std::os::windows::io::AsRawHandle;
            use windows_sys::Win32::Foundation::HANDLE;
            let handle = std::io::stdout().as_raw_handle();
            const ENABLE_VIRTUAL_TERMINAL_PROCESSING: u32 = 0x0004;
            let mut mode: u32 = 0;
            let handle = handle as HANDLE;
            if windows_sys::Win32::System::Console::GetConsoleMode(handle, &mut mode) != 0 {
                windows_sys::Win32::System::Console::SetConsoleMode(
                    handle,
                    mode | ENABLE_VIRTUAL_TERMINAL_PROCESSING,
                );
            }
        }
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            setup_tray(&app.handle())?;
            let snap_threshold = open_db(&app.handle())
                .ok()
                .and_then(|conn| get_setting(&conn, "snap_threshold").ok().flatten())
                .and_then(|value| value.parse::<i32>().ok())
                .map(sanitize_snap_threshold)
                .unwrap_or(SNAP_THRESHOLD_DEFAULT_PX);
            app.manage(SnapSettings {
                threshold_px: AtomicI32::new(snap_threshold),
            });
            if let Some(window) = app.get_webview_window("main") {
                let window_clone = window.clone();
                let is_snapping = Arc::new(AtomicBool::new(false));
                let snap_flag = Arc::clone(&is_snapping);
                window.on_window_event(move |event| {
                    match event {
                        WindowEvent::CloseRequested { api, .. } => {
                            api.prevent_close();
                            let _ = window_clone.hide();
                        }
                        WindowEvent::Moved(_) => {
                            if snap_flag.load(Ordering::SeqCst) {
                                return;
                            }
                            snap_flag.store(true, Ordering::SeqCst);
                            let threshold = window_clone
                                .app_handle()
                                .state::<SnapSettings>()
                                .threshold_px
                                .load(Ordering::SeqCst);
                            let _ = snap_window_to_monitor(&window_clone, threshold);
                            snap_flag.store(false, Ordering::SeqCst);
                        }
                        _ => {}
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_app_state,
            save_app_state,
            log_completion,
            log_column_drag,
            get_snap_threshold,
            set_snap_threshold,
            export_db,
            import_db,
            reset_db
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
