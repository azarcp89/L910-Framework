const App = require("./framework/app");

const app = new App();

app.use(async (req, res, next) => {
    console.log("Middleware:", req.method, req.path);
    await next();
});

require("./services/cinema/cinema.routes")(app);
require("./services/twitch/twitch.routes")(app);
require("./services/delivery/delivery.routes")(app);
require("./services/factory/factory.routes")(app);

app.listen(8080, () => {
    console.log("Server started on port 8080");
});