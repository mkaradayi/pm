# Scripts

Start and stop the app's Docker container (`pm`), run from anywhere.

- `start.sh` / `stop.sh` - Mac and Linux
- `start.ps1` / `stop.ps1` - Windows (PowerShell)

`start` builds the `pm` image from the project root `Dockerfile`, replaces any existing `pm` container, and runs it on http://localhost:8000 with `--env-file .env` and the `pm-data` named volume mounted at `/app/data`. `stop` removes the container (the volume is kept).
