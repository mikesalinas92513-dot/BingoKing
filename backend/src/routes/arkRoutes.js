const express = require("express");
const { handleRootRequest, handleApiRequest } = require("../controllers/arkController");

const rawTextParser = express.text({ type: "*/*", limit: "10mb" });

function registerArkRoutes(app) {
  app.get(/.*/, handleRootRequest);
  app.head(/.*/, handleRootRequest);
  app.post(/.*/, rawTextParser, handleApiRequest);
}

module.exports = {
  registerArkRoutes,
};
  