const App = require("./framework/app");

const app = new App();

app.get("/test", (req, res) => {
    res.end("GET route works!");
});

app.get("/movies/:id", (req, res) => {
    res.end(`Movie ID: ${req.params.id}`);
});

app.get("/sessions/:id", (req, res) => {
    res.end(`Movie ID: ${req.params.id}`);
});

app.listen(8080, () => {
    console.log("Server started on port 8080");
});