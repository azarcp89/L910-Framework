const fs = require("node:fs/promises");
const path = require("node:path");

const employeesPath = path.join(__dirname, "employees.json");
const equipmentPath = path.join(__dirname, "equipment.json");

async function readRecords(filePath) {
    const data = await fs.readFile(filePath, "utf8");
    return JSON.parse(data);
}

async function saveEmployees(employees) {
    const temp = employeesPath + ".tmp";
    await fs.writeFile(temp, JSON.stringify(employees, null, 4) + "\n");
    await fs.rename(temp, employeesPath);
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

function parseEmployee(body) {
    if (!body) return null;
    const { name, position, workshop, isOnShift, hiredAt, skills } = body;
    if (![name, position, workshop].every(isText) || typeof isOnShift !== "boolean") {
        return null;
    }
    if (!Array.isArray(skills) || !skills.every(isText)) return null;

    if (typeof hiredAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(hiredAt)) return null;
    const date = new Date(hiredAt);
    if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== hiredAt) return null;

    return { name, position, workshop, isOnShift, hiredAt, skills };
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
        const id = employees.reduce((max, item) => Math.max(max, item.id), 0) + 1;
        const employee = { id, ...data };
        employees.push(employee);
        await saveEmployees(employees);
        res.status(201).json(employee);
    }));

    app.put("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        const data = parseEmployee(req.body);
        if (!data) return res.status(400).json({ error: "Invalid employee data" });

        employees[index] = { id: employees[index].id, ...data };
        await saveEmployees(employees);
        res.json(employees[index]);
    })));

    app.patch("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        if (req.body?.toggleShift !== true || Object.keys(req.body).length !== 1) {
            return res.status(400).json({ error: "Expected toggleShift: true" });
        }

        const employee = employees[index];
        employee.isOnShift = !employee.isOnShift;
        await saveEmployees(employees);
        res.json(employee);
    })));

    app.delete("/employees/:id", serialize(withEmployee(async (req, res, employees, index) => {
        employees.splice(index, 1);
        await saveEmployees(employees);
        res.status(204).end();
    })));

    app.get("/equipment", async (req, res) => {
        res.json(await readRecords(equipmentPath));
    });

    app.get("/equipment/:id", withRecord(equipmentPath, "Equipment", (req, res, equipment, index) => {
        res.json(equipment[index]);
    }));
};
