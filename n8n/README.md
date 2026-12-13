# n8n import (parked)

The app imports with the scripts in `scripts/`; nothing calls this yet.

`workflows/f1-import.json` is an n8n version of the same pipeline, writing the
same tables. `compose.yaml` runs n8n in Docker. To pick it up again:

1. Add a MySQL credential in n8n named `superbru_f1 MySQL` (host
   `host.docker.internal`, port 3306, database `superbru_f1`).
2. Import the workflow and publish it.
3. Point the dashboard's import routes in `src/server.js` at its webhook,
   `POST /webhook/f1-import` with `{"mode": "sync" | "meeting" | "season"}`.

It matched `src/importHelpers.js` when it was parked. Changes made to the
scripts since then need porting.
