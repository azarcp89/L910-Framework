const fs = require("node:fs/promises");
const path = require("node:path");

const channelsPath = path.join(__dirname, "channels.json");
const streamsPath = path.join(__dirname, "streams.json");

async function readRecords(filePath) {
    const data = await fs.readFile(filePath, "utf8");
    return JSON.parse(data);
}

async function saveRecords(filePath, records) {
    const tempPath = `${filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(records, null, 4) + "\n", "utf8");
    await fs.rename(tempPath, filePath);
}

function createQueue() {
    let pending = Promise.resolve();

    return handler => (req, res) => {
        const task = pending.then(() => handler(req, res));
        pending = task.catch(() => {});
        return task;
    };
}

const serializeChannels = createQueue();
const serializeStreams = createQueue();

function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInteger(value) {
    return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value) {
    return Number.isInteger(value) && value >= 0;
}

function isStringArray(value) {
    return Array.isArray(value) && value.every(isNonEmptyString);
}

function isDateString(value) {
    return typeof value === "string" &&
        value.trim().length > 0 &&
        !Number.isNaN(Date.parse(value));
}

function parseChannel(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;

    const { name, displayName, followers, isVerified, createdAt, categories } = body;
    if (!isNonEmptyString(name) || !isNonEmptyString(displayName)) return null;
    if (!isNonNegativeInteger(followers)) return null;
    if (typeof isVerified !== "boolean") return null;
    if (!isDateString(createdAt)) return null;
    if (!isStringArray(categories)) return null;

    return { name, displayName, followers, isVerified, createdAt, categories };
}

function parseChannelPatch(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;

    const changes = {};

    if ("name" in body) {
        if (!isNonEmptyString(body.name)) return null;
        changes.name = body.name;
    }
    if ("displayName" in body) {
        if (!isNonEmptyString(body.displayName)) return null;
        changes.displayName = body.displayName;
    }
    if ("followers" in body) {
        if (!isNonNegativeInteger(body.followers)) return null;
        changes.followers = body.followers;
    }
    if ("createdAt" in body) {
        if (!isDateString(body.createdAt)) return null;
        changes.createdAt = body.createdAt;
    }
    if ("categories" in body) {
        if (!isStringArray(body.categories)) return null;
        changes.categories = body.categories;
    }

    return changes;
}

function parseStream(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;

    const { channelId, title, category, viewerCount, isLive, startedAt, tags } = body;
    if (!isPositiveInteger(channelId)) return null;
    if (!isNonEmptyString(title) || !isNonEmptyString(category)) return null;
    if (!isNonNegativeInteger(viewerCount)) return null;
    if (typeof isLive !== "boolean") return null;
    if (!isDateString(startedAt)) return null;
    if (!isStringArray(tags)) return null;

    return { channelId, title, category, viewerCount, isLive, startedAt, tags };
}

function parseStreamPatch(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;

    const changes = {};

    if ("channelId" in body) {
        if (!isPositiveInteger(body.channelId)) return null;
        changes.channelId = body.channelId;
    }
    if ("title" in body) {
        if (!isNonEmptyString(body.title)) return null;
        changes.title = body.title;
    }
    if ("category" in body) {
        if (!isNonEmptyString(body.category)) return null;
        changes.category = body.category;
    }
    if ("viewerCount" in body) {
        if (!isNonNegativeInteger(body.viewerCount)) return null;
        changes.viewerCount = body.viewerCount;
    }
    if ("startedAt" in body) {
        if (!isDateString(body.startedAt)) return null;
        changes.startedAt = body.startedAt;
    }
    if ("tags" in body) {
        if (!isStringArray(body.tags)) return null;
        changes.tags = body.tags;
    }

    return changes;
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

function withChannel(handler) {
    return withRecord(channelsPath, "Channel", handler);
}

function withStream(handler) {
    return withRecord(streamsPath, "Stream", handler);
}

module.exports = (app) => {
    app.get("/channels", async (req, res) => {
        res.json(await readRecords(channelsPath));
    });

    app.get("/channels/:id", withChannel((req, res, channels, index) => {
        res.json(channels[index]);
    }));

    app.post("/channels", serializeChannels(async (req, res) => {
        const data = parseChannel(req.body);
        if (!data) return res.status(400).json({ error: "Invalid channel data" });

        const channels = await readRecords(channelsPath);
        const id = channels.reduce((max, channel) => Math.max(max, channel.id), 0) + 1;
        const channel = { id, ...data };

        channels.push(channel);
        await saveRecords(channelsPath, channels);
        res.status(201).json(channel);
    }));

    app.put("/channels/:id", serializeChannels(withChannel(async (req, res, channels, index) => {
        const data = parseChannel(req.body);
        if (!data) return res.status(400).json({ error: "Invalid channel data" });

        channels[index] = { id: channels[index].id, ...data };
        await saveRecords(channelsPath, channels);
        res.json(channels[index]);
    })));

    app.patch("/channels/:id", serializeChannels(withChannel(async (req, res, channels, index) => {
        const changes = parseChannelPatch(req.body);
        if (!changes) return res.status(400).json({ error: "Invalid channel data" });

        channels[index] = {
            ...channels[index],
            ...changes,
            isVerified: !channels[index].isVerified
        };

        await saveRecords(channelsPath, channels);
        res.json(channels[index]);
    })));

    app.delete("/channels/:id", serializeChannels(withChannel(async (req, res, channels, index) => {
        channels.splice(index, 1);
        await saveRecords(channelsPath, channels);
        res.json({ message: "Channel deleted" });
    })));

    app.get("/streams", async (req, res) => {
        res.json(await readRecords(streamsPath));
    });

    app.get("/streams/:id", withStream((req, res, streams, index) => {
        res.json(streams[index]);
    }));

    app.post("/streams", serializeStreams(async (req, res) => {
        const data = parseStream(req.body);
        if (!data) return res.status(400).json({ error: "Invalid stream data" });

        const streams = await readRecords(streamsPath);
        const id = streams.reduce((max, stream) => Math.max(max, stream.id), 0) + 1;
        const stream = { id, ...data };

        streams.push(stream);
        await saveRecords(streamsPath, streams);
        res.status(201).json(stream);
    }));

    app.put("/streams/:id", serializeStreams(withStream(async (req, res, streams, index) => {
        const data = parseStream(req.body);
        if (!data) return res.status(400).json({ error: "Invalid stream data" });

        streams[index] = { id: streams[index].id, ...data };
        await saveRecords(streamsPath, streams);
        res.json(streams[index]);
    })));

    app.patch("/streams/:id", serializeStreams(withStream(async (req, res, streams, index) => {
        const changes = parseStreamPatch(req.body);
        if (!changes) return res.status(400).json({ error: "Invalid stream data" });

        streams[index] = {
            ...streams[index],
            ...changes,
            isLive: !streams[index].isLive
        };

        await saveRecords(streamsPath, streams);
        res.json(streams[index]);
    })));

    app.delete("/streams/:id", serializeStreams(withStream(async (req, res, streams, index) => {
        streams.splice(index, 1);
        await saveRecords(streamsPath, streams);
        res.json({ message: "Stream deleted" });
    })));
};
