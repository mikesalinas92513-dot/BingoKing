const {
  HOST,
  PORT,
  PUBLIC_URL,
  ARK_KEY,
  ARK_ID,
  ARK_TOKEN,
} = require("../config/constants");
const { decodeArkRequestBody, makeCommandResponse, sendBase64Json } = require("../utils/arkCodec");
const {
  getSession,
  resolveCid,
  buildJoinPayload,
  buildPlayPayload,
  buildSgPlayPayload,
  buildDefaultPayload,
} = require("../services/gameStateService");
const jackpotService = require("../services/jackpotService");

function isBackendRootPath(pathname) {
  const clean = pathname.replace(/\/+$/, "");
  if (!clean) return false;
  const parts = clean.split("/").filter(Boolean);
  return parts.length === 1 && parts[0].includes(".");
}

function isBackendApiPath(pathname) {
  return (
    pathname.endsWith("/command") ||
    pathname.endsWith("/drtcmd") ||
    pathname.endsWith("/login") ||
    pathname.endsWith("/auth")
  );
}

function backendSessionKey(pathname, inner) {
  const firstSeg = pathname.split("/").filter(Boolean)[0] || "default";
  const arkId = inner?.ark_id || "guest";
  return `${firstSeg.toLowerCase()}::${arkId}`;
}

function resolveCommandData(inner) {
  if (inner?.cmd_data && typeof inner.cmd_data === "object") return inner.cmd_data;
  if (inner?.data && typeof inner.data === "object") return inner.data;
  if (inner && typeof inner === "object") return inner;
  return {};
}

function handleRootRequest(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (!isBackendRootPath(req.path)) return next();

  if (req.method === "HEAD") {
    res.status(200).end();
    return;
  }

  res.status(200).type("text/plain; charset=utf-8").send(ARK_KEY);
}

function handleApiRequest(req, res, next) {
  if (req.method !== "POST") return next();
  if (!isBackendApiPath(req.path)) return next();

  const bodyText = typeof req.body === "string" ? req.body : "";
  const decoded = decodeArkRequestBody(bodyText);
  const inner = decoded.inner || {};

  if (req.path.endsWith("/login")) {
    sendBase64Json(res, 200, { auto_id: "local-auto", invite_code: "local-invite" });
    return;
  }

  if (req.path.endsWith("/auth")) {
    sendBase64Json(res, 200, { ark_id: ARK_ID, ark_token: ARK_TOKEN });
    return;
  }

  const cmdName = String(inner.cmd_name || "");
  const cmdData = resolveCommandData(inner);
  const cmdSn = inner.cmd_sn;
  const cid = resolveCid(cmdData, 0);
  const session = getSession(backendSessionKey(req.path, inner));

  let payload;
  switch (cmdName) {
    case "JOIN_GAME":
      payload = buildJoinPayload(session, cid, cmdData);
      break;
    case "PLAY":
      payload = buildPlayPayload(session, cid, cmdData);
      break;
    case "SG_PLAY":
      payload = buildSgPlayPayload(session, cid, cmdData);
      break;
    case "KioskUrl":
      payload = {
        cid,
        status: 0,
        url: PUBLIC_URL,
        surl: PUBLIC_URL,
      };
      break;
    case "jp":
    case "ingame_jp":
      payload = jackpotService.buildJpValuePayload();
      break;
    case "req":
      payload = jackpotService.buildReqAckPayload(cmdData);
      break;
    case "candidate":
      payload = {
        JPSerialID: String(cmdData?.JPSerialID || cmdData?.jp_serial_id || `local-${Date.now()}`),
      };
      break;
    case "gameSettle":
      payload = { status: 0 };
      break;
    case "jplog":
      payload = { list: [] };
      break;
    default:
      payload = buildDefaultPayload(session, cid);
      break;
  }

  console.log(`[ARK] ${req.method} ${req.path} cmd=${cmdName || "UNKNOWN"} cid=${cid}`);
  sendBase64Json(res, 200, makeCommandResponse(cmdName, cmdSn, payload));
}

module.exports = {
  handleRootRequest,
  handleApiRequest,
};
