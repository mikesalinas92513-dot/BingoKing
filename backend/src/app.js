const express = require("express");
const { applyDefaultHeaders } = require("./utils/httpHeaders");
const { registerArkRoutes } = require("./routes/arkRoutes");
const { registerStaticRoutes } = require("./routes/staticRoutes");

function createApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    applyDefaultHeaders(res);
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  registerArkRoutes(app);
  registerStaticRoutes(app);

  return app;
}

module.exports = {
  createApp,
};
