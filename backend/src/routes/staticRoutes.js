const { handleStaticRequest } = require("../controllers/staticController");

function registerStaticRoutes(app) {
  app.all(/.*/, handleStaticRequest);
}

module.exports = {
  registerStaticRoutes,
};
