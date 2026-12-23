const fs = require("node:fs/promises");
const path = require("node:path");

const channelsPath = path.join(__dirname, "channels.json");
const streamsPath = path.join(__dirname, "streams.json");

async function readRecords(filePath) {
    const data = await fs.readFile(filePath, "utf8");
    return JSON.parse(data);
}

function parseId(raw) {
    if (!/^[1-9]\d*$/.test(raw)) return null;
    const id = Number(raw);
    return Number.isSafeInteger(id) ? id : null;
}

function withRecord(filePath, label, handler) {
    return async (req, res) => {
        const id = parseId(req.params.id);
        if (id === null) {
            return res.status(400).json({ error: `Invalid ${label.toLowerCase()} id` });
        }

        const records = await readRecords(filePath);
        const index = records.findIndex(record => record.id === id);
        if (index === -1) {
            return res.status(404).json({ error: `${label} not found` });
        }

        return handler(req, res, records, index);
    };
}

module.exports = (app) => {
    app.get("/channels", async (req, res) => {
        res.json(await readRecords(channelsPath));
    });

    app.get("/channels/:id", withRecord(channelsPath, "Channel", (req, res, channels, index) => {
        res.json(channels[index]);
    }));

    app.get("/streams", async (req, res) => {
        res.json(await readRecords(streamsPath));
    });

    app.get("/streams/:id", withRecord(streamsPath, "Stream", (req, res, streams, index) => {
        res.json(streams[index]);
    }));
};
