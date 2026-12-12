# Architecture and API

AERIUM uses a native browser ES-module desktop and a modular FastAPI service. Each studio loads when its first window opens. The server delivers bundled assets from `web/`, and browser-local visualizations, media tools and games use native APIs. The web service and its board gateway share the machine but keep workspace records and device readings in separate SQLite databases.

```mermaid
flowchart LR
  Browser[Browser desktop] --> API[FastAPI on loopback]
  Browser --> Tools[Local game, drawing and audio engines]
  API --> Store[(Workspace SQLite)]
  API --> Provider[Configured inference providers]
  API --> Gateway[Hardware gateway]
  Gateway --> Hardware[(Device SQLite)]
  Bridge[USB or MQTT bridge] --> Gateway
  Board[Reference firmware] --> Bridge
```

## Workspace API

The running server publishes its schema at `/openapi.json`. Read operations are HTTP GET. JSON mutations from the desktop use `X-Aerium-Request: workspace` and, when present, a same-origin Origin header. The device exchange route uses a per-device bearer token.

| Route | Behavior |
|---|---|
| `GET /api/health` | Readiness and runtime mode |
| `GET /api/store/{namespace}` | List records in one application |
| `GET, PUT, DELETE /api/store/{namespace}/{key}` | Read, replace or erase one JSON value |
| `GET /api/inventory` | List record metadata without contents |
| `GET /api/history` | List resumable versions |
| `GET /api/history/{id}` | Read one saved version |
| `POST /api/history/{id}/restore` | Restore a version as the current value |
| `GET, POST /api/backup` | Export or transactionally merge current records |
| `GET /api/resources` | Read local process and storage measurements |

PUT accepts `{"value": ...}`. The optional `expected_revision` enables optimistic concurrency. Each JSON record is capped at 6 MiB and retains up to 20 versions, with deletion removing all its revisions. Every regular database write is transactional. The browser service worker caches public desktop files only.

## Back up and restore

Run with the same Python environment that starts AERIUM.

```sh
python scripts/backup.py create /private/path/aerium-snapshot.zip
python scripts/backup.py restore /private/path/aerium-snapshot.zip --data /private/path/restored-data
```

On Windows use a writable local drive path. The destination for a restore must be new. After verifying the restore, set `AERIUM_DATA_DIR` to that directory. Backups can contain personal data and board credentials derived from registered devices. Store them privately and maintain the configuration separately. A JSON workspace export is suitable for selected application records and current document values.

## Dependencies and interfaces

[FastAPI](https://fastapi.tiangolo.com/) · [SQLite Backup API](https://www.sqlite.org/backup.html) · [Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) · [Ollama chat](https://docs.ollama.com/api/chat) · [llama.cpp server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) · [OpenAI Chat](https://developers.openai.com/api/reference/resources/chat) · [Anthropic Messages](https://platform.claude.com/docs/en/api/messages/create) · [Gemini API](https://ai.google.dev/api/generate-content) · [PlatformIO Espressif](https://docs.platformio.org/en/latest/platforms/espressif32.html)

A private HTTPS reverse proxy can be configured with `AERIUM_EXTERNAL_ORIGIN` set to its exact HTTPS origin. Authenticate requests at the proxy before exposing the upstream. The local service does not check remote user accounts.

The Dockerfile accepts a BuildKit `pip_ca` secret for package registries behind a trusted corporate TLS inspection service. For example, `docker build --secret id=pip_ca,src=/path/to/trusted-ca-bundle.crt -t aerium .` uses that CA for the build without adding it to the resulting image.
