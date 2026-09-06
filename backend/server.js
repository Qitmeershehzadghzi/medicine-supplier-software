// ── Compatibility Entry Point ──────────────────────────────────────────────
// The real application entry is `src/server.js`.
// This shim exists so `nodemon server.js`, `node server.js` or
// `nodemon .\server.js` (from the backend folder) all work identically.
import './src/server.js';
