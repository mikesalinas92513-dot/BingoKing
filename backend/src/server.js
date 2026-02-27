const { createApp } = require("./app");
const { HOST, PORT } = require("./config/constants");

const app = createApp();

app.listen(PORT, HOST, () => {
  console.log(`Express server running at http://${HOST}:${PORT}`);
  console.log("Open BingoKing:");
  console.log(
    `http://${HOST}:${PORT}/www.playwinmobi.com/SSLobby/m4398.3/web-mobile/index.html`
  );
  console.log(
    `http://${HOST}:${PORT}/www.playwinmobi.com/Game/S152-BingoKing/7147.0/web-mobile/index.html`
  );
});
