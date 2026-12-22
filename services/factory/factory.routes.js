const fs = require("node:fs/promises");
const path = require("node:path");

const employeesPath = path.join(__dirname, "employees.json");

async function readEmployees() {
    const data = await fs.readFile(employeesPath, "utf8");
    return JSON.parse(data);
}

module.exports = (app) => {
    app.get("/employees", async (req, res) => {
        const employees = await readEmployees();
        res.json(employees);
    });

    app.get("/employees/:id", async (req, res) => {
        const id = Number(req.params.id);
        if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(id)) {
            return res.status(400).json({ error: "Invalid employee ID" });
        }

        const employees = await readEmployees();
        const employee = employees.find(item => item.id === id);
        if (!employee) {
            return res.status(404).json({ error: "Employee not found" });
        }

        res.json(employee);
    });
};
