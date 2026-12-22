const url = require("url");
const querystring = require("querystring");

class Request {
    constructor(req) {
        this.originalRequest = req;
        this.method = req.method;
        this.url = req.url;
        this.headers = req.headers;

        const parsedUrl = url.parse(req.url, true);
        this.path = parsedUrl.pathname;
        this.query = parsedUrl.query;

        this.body = {};
        this.rawBody = "";
    }

    async parseBody() {
        return new Promise((resolve, reject) => {
            let data = "";

            this.originalRequest.on("data", chunk => {
                data += chunk.toString();
            });

            this.originalRequest.on("end", () => {
                this.rawBody = data;

                if (this.headers["content-type"]?.includes("application/json")) {
                    try {
                        this.body = JSON.parse(data);
                    }
                    catch (error) {
                        this.body = {};
                    }
                }
                else if (this.headers["content-type"]?.includes("application/x-www-form-urlencoded")) {
                    this.body = querystring.parse(data);
                }
                else {
                    this.body = data;
                }

                resolve(this.body);
            });

            this.originalRequest.on("error", reject);
        });
    }

    getHeader(name) {
        return this.headers[name.toLowerCase()];
    }

    isMethod(method) {
        return this.method === method.toUpperCase();
    }

    getQuery(key) {
        return this.query[key];
    }

    getBody(key) {
        if (typeof this.body === "object" && this.body !== null) {
            return this.body[key];
        }

        return undefined;
    }
}

module.exports = Request;