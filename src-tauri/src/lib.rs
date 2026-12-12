mod game_files;
mod state_file;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .manage(game_files::ReadRoots::default())
        .invoke_handler(tauri::generate_handler![
            game_files::set_read_roots,
            game_files::list_dir,
            game_files::list_files,
            game_files::read_appended,
            state_file::load_state,
            state_file::save_state,
            state_file::export_progress,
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
