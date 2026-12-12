# Changelog

## 1.4 standalone Windows bundle

- Added `AERIUM.exe` to supervise the private workspace and open the default browser.
- Bundled Python, a CPU inference server and SmolLM2 for offline use.
- Added a shutdown control, startup log and free-port fallback.

## 1.3 AI Chat redesign

- Added a dedicated conversation pane, a responsive chat history sidebar, and a composer that remains accessible while messages scroll.
- Moved model setup and advanced controls into a chat settings dialog.
- Grouped reply actions in a compact menu and kept model connection feedback beside the composer.

## 1.2.2 appearance mode and AI recovery

- Added Light, Dark and Follow system across the desktop and studios, independently of themes and wallpapers.
- Added local model connection checks and separate guidance for stopped servers, empty Ollama libraries, missing models, and timeouts.
- Updated the Windows AI setup script to start Ollama when it is installed but stopped.

## 1.2.1 Settings cache fix

- Versioned the desktop and theme module URLs together so a previously cached theme module cannot break the Settings import.
- Revalidated frontend code and refreshed the offline shell cache on upgrade.

## 1.2 full interface themes

- Extended Monochrome Lime, Dark Fantasy, and Solar Dunes across the desktop and studio interface.
- Added local theme typography and live UI swatches in Theme Studio.
- Kept the wallpaper switch independent of interface styling.

## 1.1 chat and productivity upgrade

- Added local model discovery, Windows AI setup, Enter-to-send, a retry flow, and connection status.
- Added chat-to-Writer drafts, reviewed task creation, and Productivity Hub.
- Added the Monochrome Lime, Dark Fantasy, and Solar Dunes themes.

## 1.0 workspace archive

- Added the local desktop, theme and sound controls, application library, window management and workspace restoration.
- Added revisioned SQLite storage, portable export and a full data snapshot utility.
- Bundled Neo Frutiger Aero environment artwork, application illustrations, firmware sources and local startup scripts.
- Integrated the studio implementations documented in the feature matrix.
