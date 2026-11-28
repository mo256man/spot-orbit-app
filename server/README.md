# Server

Requires Node.js 22.18.0 or later. Node runs the TypeScript source directly.

Keep `secret.txt` in this directory with a JSON object containing a non-empty
`TOKEN` string. Do not commit this file.

- `npm install`: install development dependencies.
- `npm start`: run `src/app.ts`.
- `npm run dev`: run the server with automatic restart on source changes.
- `npm run build`: compile TypeScript to `dist`; `node dist/app.js` runs the output.

Express serves the built React files from `..\client\dist` at
`http://127.0.0.1:3001`. Build the client with `npm run build` in the client
directory, then run `npm start` here. Keep both directories in their current
relative locations. API routes are handled before static files; unknown `/api`
routes continue to return a JSON 404.

During development, run `npm run dev` in two terminals: one in this directory
and one in `..\client`. Open the URL printed by Vite (normally
`http://localhost:5173`). Node watch restarts the server when its source changes,
and Vite updates the client through HMR. No client rebuild is needed for this
development workflow. Changes appear in the server-served UI only after rebuilding
the client.

The server listens on `http://127.0.0.1:3001`. `POST /api/login` calls the existing
authentication API and returns `{ authenticated: true, connection, date }` on
success, or `{ error }` with HTTP 502 (failure) or 504 (timeout).

`GET /api/run_statistics/sessions` forwards a direct GET request to
`https://10.3.30.101/api/v0/run_statistics/sessions` with `Accept: application/json`
and the Bearer token from `secret.txt`. It returns the list of session objects,
or `{ error }` with HTTP 502 (including invalid JSON/data) or 504 (timeout).

`GET /api/factories` reads `spot.sqlite` and returns
`[{ factoryId, factoryName }, ...]` ordered by `factoryId`.

TLS certificate verification for the authentication API remains temporarily
disabled, as in the original implementation. Restore it after certificate renewal.

`GET /api/run_archives/{runId}` accepts a UUID and downloads the ZIP from
`https://10.3.30.101/api/v0/run_archives/{runId}` with the existing Bearer token
and `Accept: application/zip`, using the same direct connection and TLS settings.
The archive is decompressed asynchronously in memory using `fflate`; nothing is
written to disk. The response is `{ runId, files }`, where each file has `path`,
`name` (without directories), `extension` (lowercase, without a dot), `imageUrl`
(a JPEG data URL for JPG/JPEG files, otherwise `null`). Directory entries are
excluded. Images are displayed at reduced size by the client; original image bytes
are retained in the data URL. Download or decompression
errors return `{ error }` with HTTP 502, or 504 for a request timeout.
Each file also has `jsonContent`: two-space-indented JSON for JSON files, otherwise
`null`. Invalid JSON is reported as an archive error with the file path.
