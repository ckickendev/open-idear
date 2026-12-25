/**
 * Runs the Content Studio flow against the real AI and a temporary database.
 * See ../SKILL.md. Commands: setup, serve, ready, ideas, brief, outline, write, check, cover, html, clean
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const DB = "openidear_image_test";
/** Not 5001, where the normal backend runs with live data */
const PORT = process.env.FLOW_PORT || "5055";
const API = `http://localhost:${PORT}`;
const WEB = path.resolve(import.meta.dirname, "../../../..");
const BACKEND = process.env.OPENIDEAR_BACKEND || path.resolve(WEB, "../open-idear-be");
const DIR = path.join(os.tmpdir(), "openidear-write-article");
const MODEL = process.env.FLOW_MODEL || "gemini-helium";
const EMAIL = "flowtester@example.com";

const file = (name) => path.join(DIR, name);
const load = () => (fs.existsSync(file("state.json")) ? JSON.parse(fs.readFileSync(file("state.json"), "utf8")) : {});
const save = (changes) => fs.writeFileSync(file("state.json"), JSON.stringify({ ...load(), ...changes }, null, 1));
const need = (value, message) => {
  if (value === undefined || value === null || value === "") throw new Error(message);
  return value;
};
const pick = (list, number, what) => need(list?.[Number(number) - 1], `Choose a ${what} from 1 to ${list?.length ?? 0}`);

/** Loads the backend's settings, but can only ever connect to the temporary database. */
function backend() {
  const req = createRequire(path.join(BACKEND, "index.js"));
  req("dotenv").config({ path: path.join(BACKEND, ".env"), quiet: true });
  const url = new URL(need(process.env.MONGO_URL, "MONGO_URL is missing"));
  url.pathname = `/${DB}`;
  const off = [
    "PASSWORD", "ADMIN_EMAIL_ADDRESS", "WEBHOOK_SECRET", "PAYOS_CLIENT_ID", "PAYOS_API_KEY", "PAYOS_CHECKSUM_KEY",
    "BUNNY_STREAM_LIBRARY_ID", "BUNNY_STREAM_API_KEY", "BUNNY_STREAM_TOKEN_KEY",
  ];
  Object.assign(process.env, Object.fromEntries(off.map((name) => [name, ""])), {
    MONGO_URL: url.toString(),
    NODE_ENV: "development",
    INSTANCE_ROLE: "backup",
    ENABLE_BACKGROUND_WORKERS: "false",
    ROOT_FRONTEND: "http://localhost:3000",
    BACKEND_URL: API,
    CORS_ALLOW_ORIGINS: "http://localhost:3000",
    PORT,
  });
  const mongoose = req("mongoose");
  const connect = mongoose.connect.bind(mongoose);
  mongoose.connect = (target, options = {}) => {
    if (new URL(target).pathname !== `/${DB}`) throw new Error("Refused: not the temporary database");
    return connect(target, { ...options, dbName: DB });
  };
  return { req, mongoose };
}

async function withDb(run) {
  const { req, mongoose } = backend();
  await mongoose.connect(process.env.MONGO_URL, { autoIndex: false, autoCreate: false });
  try {
    const db = mongoose.connection.db;
    if (db.databaseName !== DB) throw new Error("Refused: not the temporary database");
    await run(db, req, mongoose);
  } finally {
    await mongoose.disconnect();
  }
}

/** Checked before every request: another backend could be using live data. */
async function assertTestServer() {
  const health = await fetch(`${API}/health/ready`).then((r) => r.json()).catch(() => null);
  if (health?.database?.name !== DB) throw new Error("The test server is not ready. Run `serve` first.");
}

async function call(route, body) {
  await assertTestServer();
  const started = Date.now();
  const res = await fetch(API + route, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${load().token || ""}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${route} answered ${res.status}: ${json.error || json.message || ""}`);
  console.log(`${route}: ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  return json;
}

const commands = {
  async setup() {
    await withDb(async (db, req, mongoose) => {
      const existing = await db.listCollections().toArray();
      if (existing.length) throw new Error(`"${DB}" already has data. Run \`clean\`, or look at what is in it.`);
      const user = new mongoose.Types.ObjectId();
      const password = `${crypto.randomBytes(12).toString("hex")}aA1!`;
      const now = new Date();
      const common = { del_flag: 0, createdAt: now, updatedAt: now };
      fs.rmSync(DIR, { recursive: true, force: true });
      fs.mkdirSync(DIR, { recursive: true });
      save({ user: String(user), password });
      await db.collection("users").insertOne({
        _id: user, username: "flowtester", name: "Flow Tester", email: EMAIL,
        password: await req("bcrypt").hash(password, 10), role: 0, activate: true,
        followers: [], cart: [], enrolledCourses: [], purchasedCourses: [], ...common,
      });
      console.log(`Ready. Files go to ${DIR}`);
    });
  },

  serve() {
    const { req } = backend();
    process.chdir(BACKEND);
    req("./index.js");
  },

  async ready() {
    for (let i = 0; i < 60; i++) {
      if (await assertTestServer().then(() => true, () => false)) {
        const res = await call("/auth/login", { email: EMAIL, account: EMAIL, password: load().password });
        save({ token: res.data.access_token });
        return console.log("Signed in to the test server.");
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    await assertTestServer();
  },

  async ideas(topic, language = "vi") {
    need(topic, 'Usage: ideas "<topic>" [vi|en]');
    const { ideas } = await call("/ai/v1/content-studio/ideas", {
      topic, language, contentGoal: "educational", numberOfIdeas: 5,
    });
    save({ topic, language, ideas });
    ideas.forEach((idea, i) => console.log(`${i + 1}. ${idea.title} [${idea.contentType}, ${idea.difficulty}]\n   ${idea.hook}`));
  },

  async brief(number) {
    const { ideas, language } = load();
    const idea = pick(ideas, number, "idea");
    const { brief } = await call("/ai/v1/content-studio/brief", { idea, language });
    save({ idea, brief });
    console.log(JSON.stringify(brief, null, 2));
  },

  async outline() {
    const { idea, brief, language } = load();
    const finalBrief = { ...need(brief, "Run `brief` first") };
    delete finalBrief.inputStarters;
    // Lines with blanks were not filled in, so the AI must not see them
    const authorInput = (fs.existsSync(file("input.txt")) ? fs.readFileSync(file("input.txt"), "utf8") : "")
      .split(/\r?\n/).filter((line) => !/_{2,}/.test(line)).join("\n").trim();
    if (authorInput) finalBrief.authorInput = authorInput;
    console.log(authorInput ? `Author input: ${authorInput.length} characters` : "No author input");
    const { outline } = await call("/ai/v1/content-studio/outline", { idea, contentBrief: finalBrief, language });
    save({ finalBrief, outline });
    console.log(JSON.stringify(outline, null, 2));
  },

  async write(titleNumber, openingNumber) {
    const { idea, finalBrief, outline: planned, language, token } = load();
    need(planned, "Run `outline` first");
    const outline = {
      ...planned,
      title: pick(planned.titleOptions, titleNumber, "title"),
      opening: pick(planned.openingOptions, openingNumber, "opening"),
    };
    await assertTestServer();
    const label = language === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const res = await fetch(`${API}/ai/v1/writer/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        outline, brief: finalBrief, language, model: MODEL, enableEditorPass: true,
        additionalInstructions: `Search Intent: ${idea.searchIntent}\nIdea Summary: ${idea.hook}\nTarget Language: ${label} (Write 100% of the article strictly in ${label}. Do NOT mix languages).`,
      }),
    });
    if (!res.ok) throw new Error(`Writing failed (${res.status}): ${await res.text()}`);

    const decoder = new TextDecoder();
    let buffer = "";
    let markdown = "";
    let finished = false;
    for await (const part of res.body) {
      buffer += decoder.decode(part, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop();
      for (const event of events) {
        if (!event.startsWith("data:")) continue;
        const data = event.slice(5).trim();
        if (data === "[DONE]") {
          finished = true;
          continue;
        }
        const message = JSON.parse(data);
        if (message.error) throw new Error(`Writing stopped: ${message.error}`);
        if (message.chunk) markdown += message.chunk;
        if (message.modelFallback) console.log(`The chosen model is not available, written by: ${message.modelFallback}`);
        if (message.edit) {
          const { markdown: edited, ...summary } = message.edit;
          console.log("Edit:", JSON.stringify(summary));
          if (summary.applied && edited) markdown = edited;
        }
      }
    }
    if (!finished || markdown.trim().length < 50) throw new Error("The article is incomplete. Run `write` again.");
    fs.writeFileSync(file("article.md"), `# ${outline.title}\n\n${markdown.trim()}\n`);
    console.log(`${markdown.split(/\s+/).length} words: ${file("article.md")}`);
  },

  check() {
    const { finalBrief } = load();
    const article = fs.readFileSync(file("article.md"), "utf8");
    const numbers = (text) => new Set(text.match(/\d+(?:[.,]\d+)*/g) || []);
    const known = numbers(finalBrief?.authorInput || "");
    const prose = article.replace(/```[\s\S]*?```/g, "");
    const print = (title, test) => {
      const lines = prose.split("\n").filter((line) => line.trim() && test(line));
      console.log(`\n${title}: ${lines.length} lines`);
      lines.forEach((line) => console.log(`- ${line.trim().slice(0, 220)}`));
    };
    print("Numbers that are not in the author input", (line) =>
      [...numbers(line.replace(/^\s*\d+\.\s/, ""))].some((n) => !known.has(n)));
    print("Absolute claims", (line) =>
      /(?:^|[^\p{L}])(?:luôn|mọi|chắc chắn|tuyệt đối|không bao giờ|always|never|every|guaranteed)(?![\p{L}])/iu.test(line));
    print("First person", (line) => /(?:^|[^\p{L}])(?:mình|tôi|I|my|we|our)(?![\p{L}])/iu.test(line));
    if ((article.match(/^```/gm) || []).length % 2) console.log("\nA code block is not closed.");
  },

  async cover(keywords) {
    const query = keywords || load().outline?.coverQuery;
    need(query, 'Usage: cover "<English keywords>"');
    const { data } = await call("/ai/v1/images/search", { query, limit: 6, orientation: "landscape" });
    if (!data?.length) console.log("No pictures found. Try other keywords.");
    data?.forEach((p, i) =>
      console.log(`${i + 1}. ${p.title || p.alt} (${p.width}x${p.height})\n   ${p.author || "unknown author"}, ${p.license || p.provider}\n   ${p.attributionUrl || ""}\n   ${p.url}`));
  },

  html() {
    // The app's own converter, loaded with the resolver that the frontend tests use
    const converter = pathToFileURL(path.join(WEB, "src/features/ai/utils/contentTransformer.ts")).href;
    const code = `import fs from "node:fs";const { toEditorHtml } = await import(${JSON.stringify(converter)});
const [input, output] = process.argv.slice(-2);
fs.writeFileSync(output, toEditorHtml(fs.readFileSync(input, "utf8").replace(/^# .*\\n+/, "")));`;
    const hook = pathToFileURL(path.join(WEB, "scripts/test-resolve.mjs")).href;
    const run = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "--no-warnings", "--import", hook, "--input-type=module", "-e", code, "--", file("article.md"), file("article.html")],
      { cwd: WEB, encoding: "utf8" },
    );
    if (run.status !== 0) throw new Error(run.stderr);
    console.log(`Without the title, which has its own field: ${file("article.html")}`);
  },

  async clean() {
    const { user } = load();
    await withDb(async (db) => {
      const users = await db.collection("users").find().toArray();
      if (users.some((u) => String(u._id) !== user)) throw new Error(`Refused: "${DB}" has an account this flow did not create.`);
      await db.dropDatabase();
    });
    fs.rmSync(file("state.json"), { force: true });
    console.log(`Temporary database deleted. The article files stay in ${DIR}`);
  },
};

const [name, ...args] = process.argv.slice(2);
if (!Object.hasOwn(commands, name ?? "")) {
  console.error(`Commands: ${Object.keys(commands).join(", ")}`);
  process.exitCode = 1;
} else {
  Promise.resolve()
    .then(() => commands[name](...args))
    .catch((error) => {
      console.error(String(error.message).replace(/mongodb\S+/g, "[database url]"));
      process.exitCode = 1;
    });
}
