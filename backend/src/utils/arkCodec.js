function decodeBase64Text(input) {
  if (!input) return null;
  try {
    const decoded = Buffer.from(input, "base64").toString("utf8");
    return decoded.length > 0 ? decoded : null;
  } catch (_) {
    return null;
  }
}

function safeJsonParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

function parseOuterObject(candidate) {
  const parsedRaw = safeJsonParse(candidate);
  if (parsedRaw && typeof parsedRaw === "object") return parsedRaw;

  const decodedRaw = decodeBase64Text(candidate);
  const parsedDecoded = safeJsonParse(decodedRaw);
  if (parsedDecoded && typeof parsedDecoded === "object") return parsedDecoded;

  return null;
}

function decodeArkRequestBody(bodyText = "") {
  let candidate = String(bodyText).trim();
  let outer = parseOuterObject(candidate);

  if (!outer && candidate.includes("=")) {
    const params = new URLSearchParams(candidate);
    for (const value of params.values()) {
      const v = String(value || "").trim();
      if (!v) continue;
      outer = parseOuterObject(v);
      if (outer) break;
    }
  }

  if (!outer) outer = {};
  let inner = {};

  if (outer && typeof outer === "object" && typeof outer.ark_data === "string") {
    const innerDecoded = decodeBase64Text(outer.ark_data);
    const innerParsed = safeJsonParse(innerDecoded);
    if (innerParsed && typeof innerParsed === "object") inner = innerParsed;
  }

  if ((!inner || Object.keys(inner).length === 0) && outer && outer.cmd_name) inner = outer;

  return { outer, inner };
}

function makeCommandResponse(cmdName, cmdSn, payload) {
  return {
    cmd_id: "gameBingoKing",
    cmd_name: cmdName || "UNKNOWN",
    cmd_sn: String(cmdSn || Date.now()),
    result: 0,
    data: payload,
    cmd_data: {
      result: 0,
      data: payload,
    },
  };
}

function sendBase64Json(res, statusCode, payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
  res.status(statusCode).type("text/plain; charset=utf-8").send(encoded);
}

module.exports = {
  decodeArkRequestBody,
  makeCommandResponse,
  sendBase64Json,
};
