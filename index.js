const App = require("./framework/app");

const app = new App();

require("./services/cinema/cinema.routes")(app);

app.listen(8080, () => {
    console.log("Server started on port 8080");
});