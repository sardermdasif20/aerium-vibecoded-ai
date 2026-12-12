# Security model

AERIUM is designed for one trusted local user. The workspace defaults to loopback and trusts only loopback host names. There is no workspace login or multi-tenant isolation. Keep the primary service private, including when using the Docker Compose configuration. The optional TLS listener exposes only the device exchange route and still requires a per-device credential.

Cross-origin browser requests to private APIs are restricted. Browser writes require a custom header, hosts are allowlisted, private API responses are excluded from caches, and the desktop sets a Content Security Policy. Software running as the same computer user can read local records or initiate local API requests. SQLite records and exported backups are plaintext except for content explicitly encrypted by a module such as Document Vault. Store backups within your own protected directories.

Store provider keys on the server in `.env` and avoid sharing service logs and credentials. Authorized provider calls send user-selected content to the configured model. Treat generated web previews and downloaded material as untrusted. Workspace extensions contain declarative checklist data with an own-storage permission. Arbitrary downloaded scripts are outside the extension mechanism.

Use only supported low-voltage hardware. The registered-board exchange hashes device tokens at rest and validates frame data. Review [the hardware guide](docs/hardware.md) for the actual firmware features and supported command limits.

When reporting a security issue to a maintainer, share the affected version, a redacted description and the observed behavior privately.
