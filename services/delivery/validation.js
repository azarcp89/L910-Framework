function isText(value) {
    return typeof value === "string" && value.trim().length > 0;
}

function isTextList(value) {
    return Array.isArray(value) && value.length > 0 && value.every(isText);
}

function isCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
}

function isDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTimestamp(value) {
    return typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/.test(value) &&
        isDate(value.slice(0, 10));
}

function parseCourier(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const { name, vehicle, isAvailable, hiredAt, completedDeliveries, districts } = body;
    if (!isText(name) || !isText(vehicle) || typeof isAvailable !== "boolean") return null;
    if (!isDate(hiredAt) || !isCount(completedDeliveries) || !isTextList(districts)) return null;
    return { name, vehicle, isAvailable, hiredAt, completedDeliveries, districts };
}

function parseOrder(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const { courierId, address, items, totalCents, tipCents, isDelivered, createdAt } = body;
    if (!isCount(courierId) || !courierId || !isText(address) || !isTextList(items)) return null;
    if (!isCount(totalCents) || !totalCents || !isCount(tipCents)) return null;
    if (typeof isDelivered !== "boolean" || !isTimestamp(createdAt)) return null;
    return { courierId, address, items, totalCents, tipCents, isDelivered, createdAt };
}

module.exports = { parseCourier, parseOrder };
