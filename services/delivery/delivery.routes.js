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

module.exports = (app) => {
    app.get("/couriers", async (req, res) => {
        res.json(await readRecords(couriersPath));
    });

    app.get("/couriers/:id", withRecord(couriersPath, "Courier", (req, res, couriers, index) => {
        res.json(couriers[index]);
    }));

    app.get("/orders", async (req, res) => {
        res.json(await readRecords(ordersPath));
    });

    app.get("/orders/:id", withRecord(ordersPath, "Order", (req, res, orders, index) => {
        res.json(orders[index]);
    }));
};
