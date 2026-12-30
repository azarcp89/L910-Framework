const fs = require("node:fs/promises");
const path = require("node:path");

const { parseCourier, parseOrder } = require("./validation");

const couriersPath = path.join(__dirname, "couriers.json");
const ordersPath = path.join(__dirname, "orders.json");

async function readRecords(filePath) {
    const records = JSON.parse(await fs.readFile(filePath, "utf8"));
    if (!Array.isArray(records)) throw new Error("Invalid delivery data");
    const parse = filePath === couriersPath ? parseCourier : parseOrder;
    const ids = new Set();
    for (const record of records) {
        if (!parse(record) || !Number.isSafeInteger(record.id) || record.id < 1 || ids.has(record.id)) {
            throw new Error("Invalid delivery record");
        }
        ids.add(record.id);
    }
    return records;
}

// Both files participate in courier assignment, so writes share one queue.
let pending = Promise.resolve();

function serialize(handler) {
    return (req, res) => {
        const task = pending.then(() => handler(req, res));
        pending = task.catch(() => {});
        return task;
    };
}

async function saveRecords(filePath, records) {
    const tempPath = filePath + ".tmp";
    try {
        await fs.writeFile(tempPath, JSON.stringify(records, null, 4) + "\n", "utf8");
        await fs.rename(tempPath, filePath);
    } catch (error) {
        await fs.unlink(tempPath).catch(() => {});
        throw error;
    }
}

async function createRecord(filePath, data, res) {
    const records = await readRecords(filePath);
    const id = records.reduce((max, record) => Math.max(max, record.id), 0) + 1;
    if (!Number.isSafeInteger(id)) throw new Error("No available delivery id");

    const record = { id, ...data };
    records.push(record);
    await saveRecords(filePath, records);
    res.status(201).json(record);
}

function withRecord(filePath, label, handler) {
    return async (req, res) => {
        const id = Number(req.params.id);
        if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
            return res.status(400).json({ error: "Invalid " + label.toLowerCase() + " id" });
        }

        const records = await readRecords(filePath);
        const index = records.findIndex(record => record.id === id);
        if (index === -1) return res.status(404).json({ error: label + " not found" });
        return handler(req, res, records, index);
    };
}

function editCourier(handler) {
    return serialize(withRecord(couriersPath, "Courier", handler));
}

function editOrder(handler) {
    return serialize(withRecord(ordersPath, "Order", handler));
}

async function courierExists(id) {
    const couriers = await readRecords(couriersPath);
    return couriers.some(courier => courier.id === id);
}

module.exports = (app) => {
    app.get("/couriers", async (req, res) => {
        res.json(await readRecords(couriersPath));
    });

    app.get("/couriers/:id", withRecord(couriersPath, "Courier", (req, res, couriers, index) => {
        res.json(couriers[index]);
    }));

    app.post("/couriers", serialize(async (req, res) => {
        const data = parseCourier(req.body);
        if (!data) return res.status(400).json({ error: "Invalid courier data" });
        await createRecord(couriersPath, data, res);
    }));

    app.put("/couriers/:id", editCourier(async (req, res, couriers, index) => {
        const data = parseCourier(req.body);
        if (!data) return res.status(400).json({ error: "Invalid courier data" });

        couriers[index] = { id: couriers[index].id, ...data };
        await saveRecords(couriersPath, couriers);
        res.json(couriers[index]);
    }));

    app.patch("/couriers/:id", editCourier(async (req, res, couriers, index) => {
        if (req.body?.toggleAvailability !== true || Object.keys(req.body).length !== 1) {
            return res.status(400).json({ error: "Expected toggleAvailability: true" });
        }

        const courier = couriers[index];
        courier.isAvailable = !courier.isAvailable;
        await saveRecords(couriersPath, couriers);
        res.json(courier);
    }));

    app.delete("/couriers/:id", editCourier(async (req, res, couriers, index) => {
        const orders = await readRecords(ordersPath);
        if (orders.some(order => order.courierId === couriers[index].id)) {
            return res.status(409).json({ error: "Courier has linked orders" });
        }

        couriers.splice(index, 1);
        await saveRecords(couriersPath, couriers);
        res.status(204).end();
    }));

    app.get("/orders", async (req, res) => {
        res.json(await readRecords(ordersPath));
    });

    app.get("/orders/:id", withRecord(ordersPath, "Order", (req, res, orders, index) => {
        res.json(orders[index]);
    }));

    app.post("/orders", serialize(async (req, res) => {
        const data = parseOrder(req.body);
        if (!data) return res.status(400).json({ error: "Invalid order data" });
        if (!await courierExists(data.courierId)) {
            return res.status(400).json({ error: "Unknown courier" });
        }
        await createRecord(ordersPath, data, res);
    }));

    app.put("/orders/:id", editOrder(async (req, res, orders, index) => {
        const data = parseOrder(req.body);
        if (!data) return res.status(400).json({ error: "Invalid order data" });
        if (!await courierExists(data.courierId)) {
            return res.status(400).json({ error: "Unknown courier" });
        }

        orders[index] = { id: orders[index].id, ...data };
        await saveRecords(ordersPath, orders);
        res.json(orders[index]);
    }));

    app.patch("/orders/:id", editOrder(async (req, res, orders, index) => {
        const amount = req.body?.addTipCents;
        const order = orders[index];
        if (!Number.isSafeInteger(amount) || amount <= 0 || Object.keys(req.body).length !== 1 ||
            !Number.isSafeInteger(order.tipCents + amount)) {
            return res.status(400).json({ error: "Invalid tip increment" });
        }

        order.tipCents += amount;
        await saveRecords(ordersPath, orders);
        res.json(order);
    }));

    app.delete("/orders/:id", editOrder(async (req, res, orders, index) => {
        orders.splice(index, 1);
        await saveRecords(ordersPath, orders);
        res.status(204).end();
    }));
};
