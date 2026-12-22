const fs = require("fs").promises;

const moviePath = "./services/cinema/movies.json";
const sessionPath = "./services/cinema/sessions.json";

async function readJSON(file) {
    const data = await fs.readFile(file, "utf-8");
    return JSON.parse(data);
}