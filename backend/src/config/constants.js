const path = require("node:path");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 8080);

// Public-facing base URL used in KioskUrl responses.
// On Render, set PUBLIC_URL=https://your-app.onrender.com
// Locally defaults to http://HOST:PORT
const PUBLIC_URL = process.env.PUBLIC_URL || `http://${HOST}:${PORT}`;

const PROJECT_ROOT = process.env.STATIC_ROOT
  ? path.resolve(process.env.STATIC_ROOT)
  : path.resolve(__dirname, "../../..");

const ARK_KEY = process.env.ARK_KEY || "local-ark-key";
const ARK_ID = process.env.ARK_ID || "local-ark-id";
const ARK_TOKEN = process.env.ARK_TOKEN || "local-ark-token";

module.exports = {
  HOST,
  PORT,
  PUBLIC_URL,
  PROJECT_ROOT,
  ARK_KEY,
  ARK_ID,
  ARK_TOKEN,
};
