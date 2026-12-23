const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const App = require("../../framework/app");

const employee = {
    name: "Иван Орлов", position: "Токарь", workshop: "Цех 1",
    isOnShift: false, hiredAt: "2024-02-29", skills: ["Точение"]
};
const machine = {
    name: "Станок", inventoryNumber: "A-10", workshop: "Цех 1",
    isOperational: true, installedAt: "2023-05-01", operatingHours: 10,
    operations: ["Сверление"]
};

let dir, app;

beforeEach(async () => {
    // Маршруты читают JSON из своего каталога. Рабочие данные оставляем нетронутыми.
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "factory-"));
    const routes = path.join(dir, "factory.routes.js");
    await fs.copyFile(path.join(__dirname, "factory.routes.js"), routes);
    await fs.writeFile(path.join(dir, "employees.json"), "[]");
    await fs.writeFile(path.join(dir, "equipment.json"), "[]");
    app = new App();
    require(routes)(app);
});

afterEach(() => fs.rm(dir, { recursive: true, force: true }));

async function request(method, url, status, body) {
    const { handler, params } = app.router.match(method, url);
    const res = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(data) { this.body = data; },
        end() { this.body = null; }
    };
    await handler({ params, body }, res);
    assert.equal(res.statusCode, status, method + " " + url);
    if (status >= 400) assert.ok(res.body.error);
    return res.body;
}

test("employee updates keep the ID and each PATCH toggles the shift", async () => {
    const created = await request("POST", "/employees", 201, employee);
    const url = "/employees/" + created.id;
    assert.deepEqual(await request("GET", "/employees", 200), [created]);
    const updated = { ...employee, position: "Мастер", id: 99 };
    await request("PUT", url, 200, updated);
    for (const isOnShift of [true, false]) {
        await request("PATCH", url, 200, { toggleShift: true });
        assert.deepEqual(await request("GET", url, 200), { ...updated, id: created.id, isOnShift });
    }
    await request("DELETE", url, 204);
    await request("GET", url, 404);
});

test("equipment keeps all hours from concurrent updates", async () => {
    const created = await request("POST", "/equipment", 201, machine);
    const url = "/equipment/" + created.id;
    await request("PUT", url, 200, { ...machine, operatingHours: 0 });
    await Promise.all([2, 3, 6].map(addHours => request("PATCH", url, 200, { addHours })));
    assert.equal((await request("GET", url, 200)).operatingHours, 11);
    await request("DELETE", url, 204);
    assert.deepEqual(await request("GET", "/equipment", 200), []);
});

test("invalid requests and duplicate inventory numbers leave data intact", async () => {
    await request("POST", "/employees", 400, { ...employee, hiredAt: "2023-02-29" });
    await request("GET", "/employees/1.5", 400);
    const item = await request("POST", "/equipment", 201, machine);
    await request("POST", "/equipment", 409, { ...machine, inventoryNumber: " a-10 " });
    await request("PATCH", "/equipment/" + item.id, 400, { addHours: -1 });
    await request("DELETE", "/equipment/999", 404);
    assert.deepEqual(await request("GET", "/equipment", 200), [item]);
});

test("invalid storage is not overwritten and the queue recovers after repair", async () => {
    const file = path.join(dir, "employees.json");
    const record = { id: 1, ...employee };
    for (const data of [{}, [null], [record, record], [{ id: 2 }]]) {
        const original = JSON.stringify(data);
        await fs.writeFile(file, original);
        await assert.rejects(request("POST", "/employees", 201, employee), /Invalid records/);
        assert.equal(await fs.readFile(file, "utf8"), original);
    }
    await fs.writeFile(file, "[]");
    await request("POST", "/employees", 201, employee);
});
