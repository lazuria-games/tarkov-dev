use tauri::Manager;

mod archive;
mod closing;
mod game_files;
mod photos;
mod state_file;

/// Brings the window that is already open to the front.
fn show_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // First, so that a second start of the app ends here. Two open at once would write their
        // progress over each other's, and the photos of one would be deleted as unlisted.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show_window(app);
        }))
        .plugin(tauri_plugin_window_state::Builder::new().build())
        // Without its own handling of links: it would take over those in the map's popups.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        // Used from Rust only, so no capability lets the page open dialogs.
        .plugin(tauri_plugin_dialog::init())
        .register_asynchronous_uri_scheme_protocol("photo", |context, request, responder| {
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(match state_file::data_dir(&app) {
                    Ok(dir) => {
                        photos::photo_response(&dir.join(photos::PHOTOS_DIR), request.uri().path())
                    }
                    Err(_) => photos::not_found(),
                });
            });
        })
        .manage(game_files::ReadRoots::default())
        .manage(archive::PickedArchive::default())
        .manage(closing::Closing::default())
        .on_window_event(closing::on_window_event)
        .invoke_handler(tauri::generate_handler![
            game_files::set_read_roots,
            game_files::list_dir,
            game_files::list_files,
            game_files::read_appended,
            state_file::load_state,
            state_file::save_state,
            state_file::keep_old_progress,
            photos::save_photo,
            photos::clean_photos,
            archive::export_progress,
            archive::pick_progress_file,
            archive::import_photos,
            closing::close_window,
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
