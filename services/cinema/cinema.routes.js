const fs = require("fs").promises;
const path = require("path");

const moviePath = path.join(__dirname, "movies.json");
const sessionPath = path.join(__dirname, "sessions.json");


async function readJSON(file) {
    const data = await fs.readFile(file, "utf-8");
    return JSON.parse(data);
}

async function writeJSON(file, data) {
    await fs.writeFile(file, JSON.stringify(data, null, 2));
}

function isValidMovie(movie) {
    return movie &&
        typeof movie.title === "string" &&
        typeof movie.year === "number" &&
        typeof movie.isAvailable === "boolean" &&
        Array.isArray(movie.genres) &&
        typeof movie.releaseDate === "string";
}

function isValidSession(session) {
    return session &&
        typeof session.movieId === "number" &&
        typeof session.hall === "string" &&
        typeof session.time === "string" &&
        typeof session.price === "number" &&
        typeof session.isActive === "boolean" &&
        Array.isArray(session.availableSeats);
}


module.exports = (app) => {

    //MOVIES


    app.get("/movies", async (req, res) => {
        try {

            const movies = await readJSON(moviePath);
            res.json(movies);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not read movies" });
        }

        
    });

    app.get("/movies/:id", async (req, res) => {
        try {
            const movies = await readJSON(moviePath);
            const movie = movies.find(m => m.id === Number(req.params.id));

            if (!movie) {
                return res.status(404).json({ error: "Movie not found" });
            }

            res.json(movie);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not read movie" });
        }

    });

    app.post("/movies", async (req, res) => {

        try {
            const movies = await readJSON(moviePath);

            if (!isValidMovie(req.body)) {
                return res.status(400).json({ error: "Invalid movie data" });
            }

            const newMovie = {
                id: Date.now(),
                title: req.body.title,
                year: req.body.year,
                isAvailable: req.body.isAvailable,
                genres: req.body.genres,
                releaseDate: req.body.releaseDate
            };

            movies.push(newMovie);
            await writeJSON(moviePath, movies);

            res.status(201).json(newMovie);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not create movie" });
        }
    });

    app.put("/movies/:id", async (req, res) => {


        try {
            const movies = await readJSON(moviePath);
            const index = movies.findIndex(m => m.id === Number(req.params.id));

            if (index === -1) {
                return res.status(404).json({ error: "Movie not found" });
            }

            if (!isValidMovie(req.body)) {
                return res.status(400).json({ error: "Invalid movie data" });
            }

            movies[index] = {
                id: movies[index].id,
                title: req.body.title,
                year: req.body.year,
                isAvailable: req.body.isAvailable,
                genres: req.body.genres,
                releaseDate: req.body.releaseDate
            };

            await writeJSON(moviePath, movies);

            res.json(movies[index]);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not update movie" });
        }


    });


    app.patch("/movies/:id", async (req, res) => {
        try {
            const movies = await readJSON(moviePath);
            const index = movies.findIndex(m => m.id === Number(req.params.id));

            if (index === -1) {
                return res.status(404).json({ error: "Movie not found" });
            }

            if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
                return res.status(400).json({ error: "Invalid movie data" });
            }


            movies[index] = {
                id: movies[index].id,
                title: req.body.title ?? movies[index].title,
                year: req.body.year ?? movies[index].year,
                isAvailable: !movies[index].isAvailable,
                genres: req.body.genres ?? movies[index].genres,
                releaseDate: req.body.releaseDate ?? movies[index].releaseDate
            };

            if (!isValidMovie(movies[index])) {
                return res.status(400).json({ error: "Invalid movie data" });
            }

            await writeJSON(moviePath, movies);

            res.json(movies[index]);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not update movie" });
        }

    });

    app.delete("/movies/:id", async (req, res) => {
        try {
            let movies = await readJSON(moviePath);
            const moviesCountBefore = movies.length;

            movies = movies.filter(m => m.id !== Number(req.params.id));

            if (movies.length === moviesCountBefore) {
                return res.status(404).json({ error: "Movie not found" });
            }

            await writeJSON(moviePath, movies);

            res.json({ message: "Movie deleted" });
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not delete movie" });
        }
    });


    
    //SESSIONS
    

    app.get("/sessions", async (req, res) => {
        try {
            const sessions = await readJSON(sessionPath);
            res.json(sessions);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not read sessions" });
        }

    });


    app.get("/sessions/:id", async (req, res) => {
        try {
            const sessions = await readJSON(sessionPath);
            const session = sessions.find(s => s.id === Number(req.params.id));

            if (!session) {
                return res.status(404).json({ error: "Session not found" });
            }

            res.json(session);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not read session" });
        }
    });


    app.post("/sessions", async (req, res) => {
        try {
            const sessions = await readJSON(sessionPath);

            if (!isValidSession(req.body)) {
                return res.status(400).json({ error: "Invalid session data" });
            }

            const newSession = {
                id: Date.now(),
                movieId: req.body.movieId,
                hall: req.body.hall,
                time: req.body.time,
                price: req.body.price,
                isActive: req.body.isActive,
                availableSeats: req.body.availableSeats
            };

            sessions.push(newSession);
            await writeJSON(sessionPath, sessions);

            res.status(201).json(newSession);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not create session" });
        }
    });


    app.put("/sessions/:id", async (req, res) => {
        try {

            const sessions = await readJSON(sessionPath);
            const index = sessions.findIndex(s => s.id === Number(req.params.id));

            if (index === -1) {
                return res.status(404).json({ error: "Session not found" });
            }

            if (!isValidSession(req.body)) {
                return res.status(400).json({ error: "Invalid session data" });
            }

            sessions[index] = {
                id: sessions[index].id,
                movieId: req.body.movieId,
                hall: req.body.hall,
                time: req.body.time,
                price: req.body.price,
                isActive: req.body.isActive,
                availableSeats: req.body.availableSeats
            };

            await writeJSON(sessionPath, sessions);

            res.json(sessions[index]);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not update session" });
        }
    });

    app.patch("/sessions/:id", async (req, res) => {
        try {

            const sessions = await readJSON(sessionPath);
            const index = sessions.findIndex(s => s.id === Number(req.params.id));

            if (index === -1) {
                return res.status(404).json({ error: "Session not found" });
            }

            if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
                return res.status(400).json({ error: "Invalid session data" });
            }

            sessions[index] = {

                id: sessions[index].id,
                movieId: req.body.movieId ?? sessions[index].movieId,
                hall: req.body.hall ?? sessions[index].hall,
                time: req.body.time ?? sessions[index].time,
                price: req.body.price ?? sessions[index].price,
                isActive: !sessions[index].isActive,
                availableSeats: req.body.availableSeats ?? sessions[index].availableSeats
            };

            if (!isValidSession(sessions[index])) {
                return res.status(400).json({ error: "Invalid session data" });
            }

            await writeJSON(sessionPath, sessions);

            res.json(sessions[index]);
        }
        catch (error) {
            console.log(error);
            res.status(500).json({ error: "Could not update session" });
        }
    });


    app.delete("/sessions/:id", async (req, res) => {
        try {
            let sessions = await readJSON(sessionPath);
            const sessionsCountBefore = sessions.length;

            sessions = sessions.filter(s => s.id !== Number(req.params.id));

            if (sessions.length === sessionsCountBefore) {
                return res.status(404).json({ error: "Session not found" });
            }

            await writeJSON(sessionPath, sessions);

            res.json({ message: "Session deleted" });
        }
        catch (error) {

            console.log(error);
            res.status(500).json({ error: "Could not delete session" });
        }


    });


};