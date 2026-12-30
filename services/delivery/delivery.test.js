const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const App = require("../../framework/app");

const courier = {
    name: "Ирина Мирная", vehicle: "car", isAvailable: true,
    hiredAt: "2024-02-29", completedDeliveries: 0, districts: ["Советский"]
};

const order = {
    courierId: 1, address: "ул. Немига, 12", items: ["Пицца", "Морс"],
    totalCents: 2140, tipCents: 50, isDelivered: false, createdAt: "2026-12-22T11:30:00.000Z"
};

let dir, server, base;

beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "delivery-"));
    for (const file of ["delivery.routes.js", "validation.js"]) {
        await fs.copyFile(path.join(__dirname, file), path.join(dir, file));
    }
    for (const file of ["couriers.json", "orders.json"]) {
        await fs.writeFile(path.join(dir, file), "[]");
    }

    const app = new App();
    require(path.join(dir, "delivery.routes.js"))(app);
    server = await new Promise(resolve => {
        app.listen(0, function () { resolve(this); });
    });
    base = "http://127.0.0.1:" + server.address().port;
});

afterEach(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
});

async function request(method, url, status, body) {
    const response = await fetch(base + url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    const text = await response.text();
    assert.equal(response.status, status, method + " " + url + " " + text);
    if (status === 204) return assert.equal(text, "");
    const data = JSON.parse(text);
    if (status >= 400) assert.ok(data.error);
    return data;
}

test("courier creation, replacement, availability and deletion", async () => {
    const created = await request("POST", "/couriers", 201, { ...courier, id: 99 });
    assert.deepEqual(created, { id: 1, ...courier });
    assert.deepEqual(await request("GET", "/couriers", 200), [created]);
    const updated = { ...created, vehicle: "scooter" };
    await request("PUT", "/couriers/1", 200, { ...updated, id: 99 });
    for (const isAvailable of [false, true]) {
        await request("PATCH", "/couriers/1", 200, { toggleAvailability: true });
        assert.deepEqual(await request("GET", "/couriers/1", 200), { ...updated, isAvailable });
    }
    await request("DELETE", "/couriers/1", 204);
    await request("GET", "/couriers/1", 404);
});

test("bad ids and invalid changes leave the courier unchanged", async () => {
    const created = await request("POST", "/couriers", 201, courier);
    for (const id of ["0", "-1", "2.5", "01", "xyz", "9007199254740992"]) {
        await request("GET", "/couriers/" + id, 400);
    }
    for (const changes of [{ name: " " }, { hiredAt: "2025-02-29" }, { districts: [42] },
        { completedDeliveries: -1 }, { isAvailable: "false" }]) {
        await request("PUT", "/couriers/1", 400, { ...courier, ...changes });
    }
    await request("PUT", "/couriers/1", 400, { name: "Иван" });
    await request("PATCH", "/couriers/1", 400, { toggleAvailability: false });
    assert.deepEqual(await request("GET", "/couriers/1", 200), created);
});

test("orders require an existing courier and block its deletion until unlinked", async () => {
    await request("POST", "/orders", 400, order);
    await request("POST", "/couriers", 201, courier);
    const created = await request("POST", "/orders", 201, order);
    assert.deepEqual(created, { id: 1, ...order });
    assert.deepEqual(await request("GET", "/orders", 200), [created]);
    await request("DELETE", "/couriers/1", 409);
    await request("PUT", "/orders/1", 400, { ...order, courierId: 2 });

    const updated = { ...created, isDelivered: true };
    await request("PUT", "/orders/1", 200, { ...updated, id: 123 });
    for (const tipCents of [75, 100]) {
        await request("PATCH", "/orders/1", 200, { addTipCents: 25 });
        assert.deepEqual(await request("GET", "/orders/1", 200), { ...updated, tipCents });
    }
    await request("DELETE", "/orders/1", 204);
    await request("GET", "/orders/1", 404);
    await request("DELETE", "/couriers/1", 204);
});

test("bad order data and invalid tip increments do not change the file", async () => {
    await request("POST", "/couriers", 201, courier);
    const created = await request("POST", "/orders", 201, order);
    for (const changes of [{ address: "" }, { items: [] }, { totalCents: 1.5 },
        { tipCents: -1 }, { createdAt: "2026-02-30T12:00:00Z" }, { isDelivered: 0 }]) {
        await request("POST", "/orders", 400, { ...order, ...changes });
    }
    for (const addTipCents of [0, -1, 0.5, "25", Number.MAX_SAFE_INTEGER]) {
        await request("PATCH", "/orders/1", 400, { addTipCents });
    }
    assert.deepEqual(await request("GET", "/orders", 200), [created]);
});

test("parallel requests keep unique ids and persist every tip increment", async () => {
    const couriers = await Promise.all(Array.from({ length: 5 }, () =>
        request("POST", "/couriers", 201, courier)
    ));
    assert.equal(new Set(couriers.map(item => item.id)).size, 5);
    assert.equal((await request("GET", "/couriers", 200)).length, 5);

    await request("POST", "/orders", 201, order);
    await Promise.all([10, 20, 30].map(addTipCents =>
        request("PATCH", "/orders/1", 200, { addTipCents })
    ));
    const saved = JSON.parse(await fs.readFile(path.join(dir, "orders.json"), "utf8"));
    assert.deepEqual(saved, [{ ...order, id: 1, tipCents: 110 }]);
});

test("invalid files are not overwritten and the write queue recovers", async () => {
    const file = path.join(dir, "couriers.json");
    const record = { id: 1, ...courier };
    const duplicateIds = JSON.stringify([record, record]);
    await fs.writeFile(file, duplicateIds);
    await request("POST", "/couriers", 500, courier);
    assert.equal(await fs.readFile(file, "utf8"), duplicateIds);

    await fs.writeFile(file, "[]");
    await request("POST", "/couriers", 201, courier);
    assert.deepEqual(await request("GET", "/couriers", 200), [record]);
});
