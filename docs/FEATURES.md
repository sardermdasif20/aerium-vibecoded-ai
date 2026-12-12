# Feature coverage

The application registry names the included routes and records their local availability, permissions and dependencies in [machine-readable form](../web/registry.json).

| Area | Delivered workflows | Boundaries |
|---|---|---|
| Desktop and system | Window movement and resizing, snap/minimize/maximize, multiple desktops, session layout restoration, keyboard search, ten themes, accessibility preferences, procedural chimes, record search, backups and scoped checklist extensions | Browser desktop and installable shell. Native executables, account isolation, and arbitrary native extensions are outside the current scope. |
| Local AI and research services | Ollama, llama.cpp and compatible adapters, hosted-provider adapters, streamed responses, fixed-source research, PDF text extraction | Inference requires a configured model. Live research queries Crossref and Wikipedia. Hosted providers and their media capabilities need credentials and separate verification. |
| Professional services | Valid editable DOCX, XLSX and PPTX, generated PDF, document assembly, numerical analysis and a bounded read-only SQL service | Office format coverage is a subset. Host terminal execution, remote deployment and authorized GitHub actions are outside the current scope. |
| Hardware | Device registration, polling, serial bridge, authenticated sample exchange, sensor history, alerts, simulated bench controls, firmware source and board documentation | Physical devices require compatible host/toolchain and wiring. Broad peripheral coverage, wireless configurations, automatic OTA and physical lab verification remain incomplete. |
| Personal and education | Local planners and records, study tools and educational simulations | See the module guide for supported tools, model dependencies and simulation constraints. |
| Creative | Local procedural sound, drawing, image transforms, audio and 3D tools with optional configured media adapters | Advanced editing and generated media depend on the particular workflow and optional local engines. |
| Games | Local entertainment and play workflows | Shared rooms and cooperative multiplayer are outside the current scope. |

The browser check exercises application loading. Feature workflows and native integration claims require the corresponding test in the verification report.
