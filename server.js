const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { MongoClient } = require("mongodb");
const { defaults } = require("./data");

const port = Number(process.env.PORT || 3000);
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "magicmen";
const isProduction = process.env.NODE_ENV === "production";
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const cookieName = "magicmen_admin";
const sessions = new Map();
const loginAttempts = new Map();
const publicFiles = {
  "/": "index.html",
  "/index.html": "index.html",
  "/styles.css": "styles.css",
  "/app.js": "app.js",
  "/data.js": "data.js",
  "/admin.css": "admin.css",
  "/admin.js": "admin.js",
  "/login.css": "login.css",
  "/login.js": "login.js",
};
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};
const siteFields = ["settings", "performers", "packages", "events", "testimonials"];
const settingFields = ["brand", "eyebrow", "headline", "intro", "phone", "email", "heroImage", "announcement"];
const itemFields = {
  performers: ["name", "label", "city", "rating", "image"],
  packages: ["name", "description", "price", "detail", "icon", "featured"],
  events: ["date", "city", "venue", "tickets"],
  testimonials: ["name", "city", "text"],
};

if (!adminEmail || !adminPassword || !mongoUri) {
  console.error("Set ADMIN_EMAIL, ADMIN_PASSWORD, and MONGODB_URI environment variables before starting the server.");
  process.exit(1);
}

function clientAddress(request) {
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    const addresses = forwarded.split(",").map((address) => address.trim()).filter(Boolean);
    if (addresses.length) return addresses[addresses.length - 1];
  }
  return request.socket.remoteAddress || "unknown";
}

const mongoClient = new MongoClient(mongoUri);
let siteCollection;
let bookingCollection;

function securityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data:; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
  );
}

function send(response, status, body, headers = {}) {
  securityHeaders(response);
  response.writeHead(status, headers);
  response.end(body);
}

function sendJson(response, status, value, headers = {}) {
  send(response, status, JSON.stringify(value), {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
}

function sendFile(response, filename, options = {}) {
  const filePath = path.join(__dirname, filename);
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      console.error(`Could not read ${filename}:`, error);
      send(response, 500, "Internal server error");
      return;
    }
    send(response, 200, contents, {
      "Content-Type": contentTypes[path.extname(filename)] || "application/octet-stream",
      ...(options.noStore ? { "Cache-Control": "no-store" } : {}),
    });
  });
}

function readCookie(request, name) {
  const cookie = (request.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1) : "";
}

function hasSession(request) {
  const token = readCookie(request, cookieName);
  const expiresAt = sessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function cookieOptions(maxAge, request) {
  const secure = isProduction || request?.headers["x-forwarded-proto"]?.split(",")[0] === "https";
  return [
    `${cookieName}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

function safeEqual(left, right) {
  const leftHash = crypto.createHash("sha256").update(left).digest();
  const rightHash = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function validRequestOrigin(request) {
  const origin = request.headers.origin;
  if (typeof origin !== "string") return false;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function readBody(request, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > limit) {
        tooLarge = true;
        const error = new Error("Request body is too large.");
        error.status = 413;
        reject(error);
      }
    });
    request.on("end", () => {
      if (tooLarge) return;
      resolve(body);
    });
    request.on("error", reject);
  });
}

async function readJson(request) {
  if (!(request.headers["content-type"] || "").startsWith("application/json")) {
    const error = new Error("Content-Type must be application/json.");
    error.status = 415;
    throw error;
  }
  const text = await readBody(request);
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.status = 400;
    throw error;
  }
}

function rateLimitFor(address) {
  const now = Date.now();
  const current = loginAttempts.get(address);
  if (!current || current.resetAt <= now) {
    loginAttempts.set(address, { count: 0, resetAt: now + 15 * 60 * 1000 });
    return loginAttempts.get(address);
  }
  return current;
}

function validateText(value, field, maxLength, required = true) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    const error = new Error(`${field} must be text.`);
    error.status = 400;
    throw error;
  }
  const result = value.trim();
  if (required && !result) {
    const error = new Error(`${field} is required.`);
    error.status = 400;
    throw error;
  }
  if (result.length > maxLength) {
    const error = new Error(`${field} is too long.`);
    error.status = 400;
    throw error;
  }
  return result;
}

function validateSiteData(input) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      !input.settings || typeof input.settings !== "object" || Array.isArray(input.settings)) {
    const error = new Error("Site content must include a settings object.");
    error.status = 400;
    throw error;
  }
  const settings = {};
  for (const field of settingFields) {
    settings[field] = validateText(input.settings[field], `settings.${field}`, field === "intro" ? 3000 : 500);
  }

  const content = { settings };
  for (const [collection, fields] of Object.entries(itemFields)) {
    if (!Array.isArray(input[collection]) || input[collection].length > 500) {
      const error = new Error(`${collection} must be a list of no more than 500 items.`);
      error.status = 400;
      throw error;
    }
    content[collection] = input[collection].map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        const error = new Error(`Each ${collection} item must be an object.`);
        error.status = 400;
        throw error;
      }
      const clean = {
        id: validateText(item.id || crypto.randomUUID(), `${collection}.id`, 100),
      };
      for (const field of fields) {
        if (field === "featured") {
          clean[field] = item[field] === true;
        } else {
          clean[field] = validateText(item[field] ?? "", `${collection}.${field}`, field === "description" || field === "text" ? 3000 : 1000, field !== "icon" && field !== "tickets");
        }
      }
      return clean;
    });
  }
  return content;
}

function validateBooking(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    const error = new Error("Booking must be an object.");
    error.status = 400;
    throw error;
  }
  const booking = {
    id: `booking-${crypto.randomUUID()}`,
    name: validateText(input.name, "Name", 120),
    email: validateText(input.email, "Email", 254).toLowerCase(),
    occasion: validateText(input.occasion, "Occasion", 100),
    city: validateText(input.city, "City", 120),
    message: validateText(input.message ?? "", "Message", 2000, false),
    status: "New",
    createdAt: new Date().toISOString(),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email)) {
    const error = new Error("Please provide a valid email address.");
    error.status = 400;
    throw error;
  }
  return booking;
}

function validateBackupBookings(input) {
  if (!Array.isArray(input) || input.length > 10000) {
    const error = new Error("Backup enquiries must be a list of no more than 10,000 items.");
    error.status = 400;
    throw error;
  }
  return input.map((item) => {
    const booking = validateBooking(item);
    booking.id = validateText(item.id || booking.id, "Booking id", 100);
    booking.status = ["New", "Contacted", "Booked"].includes(item.status) ? item.status : "New";
    const date = new Date(item.createdAt);
    booking.createdAt = Number.isNaN(date.getTime()) ? booking.createdAt : date.toISOString();
    return booking;
  });
}

async function getSiteData() {
  const document = await siteCollection.findOne({ _id: "main" });
  return Object.fromEntries(siteFields.map((field) => [field, document[field]]));
}

async function getAdminData() {
  const siteData = await getSiteData();
  const bookings = await bookingCollection.find({}, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
  return { ...siteData, bookings };
}

async function saveSiteData(input) {
  const content = validateSiteData(input);
  await siteCollection.updateOne(
    { _id: "main" },
    { $set: { ...content, updatedAt: new Date() } },
    { upsert: true },
  );
}

async function restoreBackup(input) {
  const content = validateSiteData(input);
  const bookings = validateBackupBookings(input.bookings);
  await siteCollection.updateOne(
    { _id: "main" },
    { $set: { ...content, updatedAt: new Date() } },
    { upsert: true },
  );
  await bookingCollection.deleteMany({});
  if (bookings.length) await bookingCollection.insertMany(bookings);
}

async function seedDatabase() {
  const initialContent = Object.fromEntries(siteFields.map((field) => [field, defaults[field]]));
  await siteCollection.updateOne(
    { _id: "main" },
    { $setOnInsert: { ...initialContent, createdAt: new Date() } },
    { upsert: true },
  );
  await bookingCollection.createIndex({ id: 1 }, { unique: true });
  await bookingCollection.createIndex({ createdAt: -1 });
}

async function handleLogin(request, response) {
  if (!validRequestOrigin(request)) {
    send(response, 403, "Forbidden");
    return;
  }

  const address = clientAddress(request);
  const attempts = rateLimitFor(address);
  for (const [token, expiresAt] of sessions) {
    if (expiresAt <= Date.now()) sessions.delete(token);
  }
  if (attempts.count >= 5) {
    send(response, 429, "Too many sign-in attempts. Try again in 15 minutes.", {
      "Retry-After": String(Math.ceil((attempts.resetAt - Date.now()) / 1000)),
      "Cache-Control": "no-store",
    });
    return;
  }
  if (!(request.headers["content-type"] || "").startsWith("application/x-www-form-urlencoded")) {
    send(response, 415, "Unsupported content type");
    return;
  }

  let form;
  try {
    form = new URLSearchParams(await readBody(request, 4096));
  } catch {
    send(response, 413, "Request body is too large.");
    return;
  }

  const submittedEmail = (form.get("email") || "").trim().toLowerCase();
  const submittedPassword = form.get("password") || "";
  const emailMatches = safeEqual(submittedEmail, adminEmail.trim().toLowerCase());
  const passwordMatches = safeEqual(submittedPassword, adminPassword);
  if (!emailMatches || !passwordMatches) {
    attempts.count += 1;
    send(response, 303, "", {
      Location: "/admin/login?error=invalid",
      "Cache-Control": "no-store",
    });
    return;
  }

  loginAttempts.delete(address);
  const token = crypto.randomBytes(32).toString("base64url");
  sessions.set(token, Date.now() + sessionLifetimeMs);
  send(response, 303, "", {
    Location: "/admin",
    "Set-Cookie": cookieOptions(Math.floor(sessionLifetimeMs / 1000), request)
      .replace(`${cookieName}=`, `${cookieName}=${token}`),
    "Cache-Control": "no-store",
  });
}

function requireAdmin(request, response) {
  if (hasSession(request)) return true;
  sendJson(response, 401, { error: "Your admin session has expired. Please sign in again." });
  return false;
}

async function handleAdminApi(request, response, url) {
  if (!requireAdmin(request, response)) return;
  if (url.pathname === "/api/admin/data" && request.method === "GET") {
    sendJson(response, 200, await getAdminData());
    return;
  }
  if (url.pathname === "/api/admin/data" && request.method === "PUT") {
    await saveSiteData(await readJson(request));
    sendJson(response, 200, await getAdminData());
    return;
  }
  if (url.pathname === "/api/admin/reset" && request.method === "POST") {
    const initialContent = Object.fromEntries(siteFields.map((field) => [field, defaults[field]]));
    await saveSiteData(initialContent);
    await bookingCollection.deleteMany({});
    sendJson(response, 200, await getAdminData());
    return;
  }
  if (url.pathname === "/api/admin/restore" && request.method === "POST") {
    await restoreBackup(await readJson(request));
    sendJson(response, 200, await getAdminData());
    return;
  }

  const bookingMatch = url.pathname.match(/^\/api\/admin\/bookings\/([a-zA-Z0-9-]+)$/);
  if (bookingMatch && request.method === "PATCH") {
    const body = await readJson(request);
    if (!["New", "Contacted", "Booked"].includes(body.status)) {
      sendJson(response, 400, { error: "Invalid enquiry status." });
      return;
    }
    const result = await bookingCollection.findOneAndUpdate(
      { id: bookingMatch[1] },
      { $set: { status: body.status } },
      { returnDocument: "after", projection: { _id: 0 } },
    );
    if (!result) {
      sendJson(response, 404, { error: "Enquiry not found." });
      return;
    }
    sendJson(response, 200, result);
    return;
  }
  if (bookingMatch && request.method === "DELETE") {
    const result = await bookingCollection.deleteOne({ id: bookingMatch[1] });
    if (!result.deletedCount) {
      sendJson(response, 404, { error: "Enquiry not found." });
      return;
    }
    sendJson(response, 200, { deleted: true });
    return;
  }
  sendJson(response, 404, { error: "Admin API route not found." });
}

async function handleRequest(request, response) {
  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  } catch {
    send(response, 400, "Bad request");
    return;
  }

  if (url.pathname === "/admin/login" && request.method === "GET") {
    sendFile(response, "login.html", { noStore: true });
    return;
  }
  if (url.pathname === "/admin/login" && request.method === "POST") {
    await handleLogin(request, response);
    return;
  }
  if (url.pathname === "/admin/logout" && request.method === "POST") {
    if (!validRequestOrigin(request)) {
      send(response, 403, "Forbidden");
      return;
    }
    sessions.delete(readCookie(request, cookieName));
    send(response, 303, "", {
      Location: "/admin/login",
      "Set-Cookie": cookieOptions(0, request),
      "Cache-Control": "no-store",
    });
    return;
  }
  if (url.pathname === "/admin" || url.pathname === "/admin.html") {
    if (request.method !== "GET") {
      send(response, 405, "Method not allowed", { Allow: "GET" });
      return;
    }
    if (!hasSession(request)) {
      send(response, 303, "", { Location: "/admin/login", "Cache-Control": "no-store" });
      return;
    }
    sendFile(response, "admin.html", { noStore: true });
    return;
  }
  if (url.pathname === "/api/site" && request.method === "GET") {
    sendJson(response, 200, await getSiteData());
    return;
  }
  if (url.pathname === "/api/bookings" && request.method === "POST") {
    const booking = validateBooking(await readJson(request));
    await bookingCollection.insertOne(booking);
    sendJson(response, 201, { received: true });
    return;
  }
  if (url.pathname.startsWith("/api/admin/")) {
    await handleAdminApi(request, response, url);
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    send(response, 405, "Method not allowed", { Allow: "GET, HEAD" });
    return;
  }
  const filename = publicFiles[url.pathname];
  if (!filename) {
    send(response, 404, "Not found");
    return;
  }
  sendFile(response, filename);
}

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (error.status) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    console.error("Request failed:", error);
    if (!response.headersSent) sendJson(response, 500, { error: "The request could not be completed. Please try again." });
  });
});

async function start() {
  await mongoClient.connect();
  const database = mongoClient.db(databaseName);
  siteCollection = database.collection("site_content");
  bookingCollection = database.collection("booking_enquiries");
  await seedDatabase();
  server.listen(port, "0.0.0.0", () => {
    console.log(`Magic Men web server listening on port ${port}; MongoDB is connected.`);
  });
}

server.on("error", (error) => {
  console.error("Web server failed:", error);
  process.exitCode = 1;
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(async () => {
      try {
        await mongoClient.close();
      } catch (error) {
        console.error("Could not close the MongoDB connection cleanly.", error);
        process.exitCode = 1;
      }
    });
  });
}

start().catch(async (error) => {
  console.error("Could not connect to MongoDB or initialize the application.", error);
  try {
    await mongoClient.close();
  } catch (closeError) {
    console.error("Could not close the MongoDB client after startup failure.", closeError);
  }
  process.exit(1);
});
