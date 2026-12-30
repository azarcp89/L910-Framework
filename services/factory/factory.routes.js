const fs = require("node:fs/promises");
const path = require("node:path");

const employeesPath = path.join(__dirname, "employees.json");
const equipmentPath = path.join(__dirname, "equipment.json");

async function readRecords(filePath) {
    const data = await fs.readFile(filePath, "utf8");
    const records = JSON.parse(data);
    const error = new Error("Invalid records in " + path.basename(filePath));
    if (!Array.isArray(records)) throw error;

    const parse = filePath === employeesPath ? parseEmployee : parseEquipment;
    const ids = new Set();
    for (const record of records) {
        const id = record?.id;
        if (!Number.isSafeInteger(id) || id < 1 || ids.has(id) || !parse(record)) {
            throw error;
        }
        ids.add(id);
    }
    return records;
}

async function saveRecords(filePath, records) {
    const temp = filePath + ".tmp";
    await fs.writeFile(temp, JSON.stringify(records, null, 4) + "\n");
    await fs.rename(temp, filePath);
}

// Последовательная запись защищает от потери изменений при одновременных запросах.
let pending = Promise.resolve();

function serialize(handler) {
    return (req, res) => {
        const task = pending.then(() => handler(req, res));
        pending = task.catch(() => {});
        return task;
    };
}

function withRecord(filePath, name, handler) {
    return async (req, res) => {
        const id = Number(req.params.id);
        if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
            return res.status(400).json({ error: `Invalid ${name.toLowerCase()} ID` });
        }

        const records = await readRecords(filePath);
        const index = records.findIndex(item => item.id === id);
        if (index === -1) {
            return res.status(404).json({ error: `${name} not found` });
        }

        return handler(req, res, records, index);
    };
}

function withEmployee(handler) {
    return withRecord(employeesPath, "Employee", handler);
}

function isText(value) {
    return typeof value === "string" && value.trim().length > 0;
}

function withEquipment(handler) {
    return withRecord(equipmentPath, "Equipment", handler);
}

function isDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nextId(records) {
    const id = records.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    if (!Number.isSafeInteger(id)) throw new Error("No safe ID available");
    return id;
}

function parseEmployee(body) {
    if (!body) return null;
    const { name, position, workshop, isOnShift, hiredAt, skills } = body;
    if (![name, position, workshop].every(isText) || typeof isOnShift !== "boolean") {
        return null;
    }
    if (!Array.isArray(skills) || !skills.every(isText)) return null;

    if (!isDate(hiredAt)) return null;

    return { name, position, workshop, isOnShift, hiredAt, skills };
}

function parseEquipment(body) {
    if (!body) return null;
    const { name, inventoryNumber, workshop, isOperational, installedAt, operatingHours, operations } = body;
    if (![name, inventoryNumber, workshop].every(isText)) return null;
    if (typeof isOperational !== "boolean" || !isDate(installedAt)) return null;
    if (!Number.isSafeInteger(operatingHours) || operatingHours < 0) return null;
    if (!Array.isArray(operations) || !operations.every(isText)) return null;

    return {
        name, inventoryNumber: inventoryNumber.trim(), workshop,
        isOperational, installedAt, operatingHours, operations
    };
}

function inventoryNumberTaken(equipment, number, excludeIndex = -1) {
    return equipment.some((item, index) =>
        index !== excludeIndex && item.inventoryNumber.trim().toUpperCase() === number.toUpperCase()
    );
}

module.exports = (app) => {
    app.get("/employees", async (req, res) => {
        res.json(await readRecords(employeesPath));
    });

    app.get("/employees/:id", withEmployee((req, res, employees, index) => {
        res.json(employees[index]);
    }));

    app.post("/employees", serialize(async (req, res) => {
        const data = parseEmployee(req.body);
        if (!data) return res.status(400).json({ error: "Invalid employee data" });

        const employees = await readRecords(employeesPath);
        const id = nextId(employees);
        const employee = { id, ...data };
        employees.push(employee);
        await saveRecords(employeesPath, employees);
        res.status(201).json(employee);
    }));

    app.put("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        const data = parseEmployee(req.body);
        if (!data) return res.status(400).json({ error: "Invalid employee data" });

        employees[index] = { id: employees[index].id, ...data };
        await saveRecords(employeesPath, employees);
        res.json(employees[index]);
    })));

    app.patch("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        if (req.body?.toggleShift !== true || Object.keys(req.body).length !== 1) {
            return res.status(400).json({ error: "Expected toggleShift: true" });
        }

        const employee = employees[index];
        employee.isOnShift = !employee.isOnShift;
        await saveRecords(employeesPath, employees);
        res.json(employee);
    })));

    app.delete("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        employees.splice(index, 1);
        await saveRecords(employeesPath, employees);
        res.status(204).end();
    })));

    app.get("/equipment", async (req, res) => {
        res.json(await readRecords(equipmentPath));
    });

    app.get("/equipment/:id", withEquipment((req, res, equipment, index) => {
        res.json(equipment[index]);
    }));

    app.post("/equipment", serialize(async (req, res) => {
        const data = parseEquipment(req.body);
        if (!data) return res.status(400).json({ error: "Invalid equipment data" });

        const equipment = await readRecords(equipmentPath);
        if (inventoryNumberTaken(equipment, data.inventoryNumber)) {
            return res.status(409).json({ error: "Inventory number already in use" });
        }

        const item = { id: nextId(equipment), ...data };
        equipment.push(item);
        await saveRecords(equipmentPath, equipment);
        res.status(201).json(item);
    }));

    app.put("/equipment/:id", serialize(withEquipment(async (req, res, equipment, index) => {
        const data = parseEquipment(req.body);
        if (!data) return res.status(400).json({ error: "Invalid equipment data" });
        if (inventoryNumberTaken(equipment, data.inventoryNumber, index)) {
            return res.status(409).json({ error: "Inventory number already in use" });
        }

        equipment[index] = { id: equipment[index].id, ...data };
        await saveRecords(equipmentPath, equipment);
        res.json(equipment[index]);
    })));

    app.patch("/equipment/:id", serialize(withEquipment(async (req, res, equipment, index) => {
        const hours = req.body?.addHours;
        const item = equipment[index];
        if (!Number.isSafeInteger(hours) || hours <= 0 || Object.keys(req.body).length !== 1) {
            return res.status(400).json({ error: "Expected a positive integer in addHours" });
        }
        if (!Number.isSafeInteger(item.operatingHours + hours)) {
            return res.status(400).json({ error: "Operating hours exceed the allowed range" });
        }

        item.operatingHours += hours;
        await saveRecords(equipmentPath, equipment);
        res.json(item);
    })));

    app.delete("/equipment/:id", serialize(withEquipment(async (req, res, equipment, index) => {
        equipment.splice(index, 1);
        await saveRecords(equipmentPath, equipment);
        res.status(204).end();
    })));
};
