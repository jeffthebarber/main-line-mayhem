// Runs the whole game on one port: pages, match server and live matches.
// Run from /server after "bun run build:client": bun host.ts   (PORT defaults to 3000)
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { gzipSync, type ServerWebSocket } from "bun";

process.chdir(import.meta.dir);

// First run: make a private config.json with random admin passwords.
// ADMIN_PASSWORD, if set, becomes the password for the one admin role.
const CONFIG = "config.json";
if (!existsSync(CONFIG)) {
    const config = JSON.parse(readFileSync("config.example.json", "utf8"));
    config.hostname = "127.0.0.1";
    config.ipHeader = "x-player-ip";
    config.roles = { administratr: { password: process.env.ADMIN_PASSWORD || randomBytes(16).toString("hex"), isDev: true } };
    writeFileSync(CONFIG, JSON.stringify(config, null, 4));
}
const config = JSON.parse(readFileSync(CONFIG, "utf8"));
for (const [role, { password }] of Object.entries<{ password: string }>(config.roles ?? {})) {
    if (password === role) throw new Error(`The "${role}" admin password in server/config.json is still the default. Change it, or delete config.json to get new ones.`);
}

const DIST = join(import.meta.dir, "../client/dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the game first: bun run build:client");

const matchServer = Bun.spawn(["bun", "src/server.ts"], { stdout: "inherit", stderr: "inherit", onExit: () => process.exit(1) });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { matchServer.kill(); process.exit(0); });

interface Pipe { url: string, ip: string, upstream?: WebSocket, queue: Array<string | Buffer> }
const zipped = new Map<string, Uint8Array<ArrayBuffer>>();
const ZIP = /\.(html|js|css|svg|json|txt|webmanifest)$/;

async function page(pathname: string, acceptsGzip: boolean): Promise<Response> {
    let path: string;
    try { path = normalize(decodeURIComponent(pathname)); } catch { return new Response("Bad request", { status: 400 }); }
    if (path.includes("\0")) return new Response("Bad request", { status: 400 });
    let file = join(DIST, path);
    if (!file.startsWith(DIST)) return new Response("Not found", { status: 404 });
    if (path.endsWith("/")) file = join(file, "index.html");
    else if (!(await Bun.file(file).exists()) && existsSync(join(file, "index.html"))) return new Response(null, { status: 301, headers: { Location: `${pathname}/` } });
    const body = Bun.file(file);
    if (!(await body.exists())) return new Response("Not found", { status: 404 });

    const headers: Record<string, string> = {
        "Content-Type": body.type,
        // these folders have a fingerprint in every file name, so phones can keep them
        "Cache-Control": /^\/(scripts|styles|fonts|assets|img\/atlases|audio\/atlases)\//.test(path) ? "public, max-age=31536000, immutable" : "public, max-age=300"
    };
    if (acceptsGzip && ZIP.test(file)) {
        let data = zipped.get(file);
        if (!data) zipped.set(file, data = gzipSync(new Uint8Array(await body.arrayBuffer())));
        return new Response(data, { headers: { ...headers, "Content-Encoding": "gzip", Vary: "Accept-Encoding" } });
    }
    return new Response(body, { headers });
}

const server = Bun.serve<Pipe, never>({
    hostname: "0.0.0.0",
    port: Number(process.env.PORT ?? 3000),
    async fetch(req, server) {
        const { pathname, search } = new URL(req.url);
        const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || server.requestIP(req)?.address || "";

        const match = /^\/game\/(\d{1,3})\/play$/.exec(pathname);
        const isTeam = pathname === "/team";
        if (match || isTeam) {
            const id = match ? Number(match[1]) : -1;
            if (id >= config.maxGames) return new Response("Not found", { status: 404 });
            const url = `ws://127.0.0.1:${config.port + id + 1}${match ? "/play" : "/team"}${search}`;
            return server.upgrade(req, { data: { url, ip, queue: [] } }) ? undefined : new Response("Expected a game connection", { status: 426 });
        }
        if (pathname === "/api/serverInfo" || pathname === "/api/getGame") {
            try {
                return await fetch(`http://127.0.0.1:${config.port}${pathname}${search}`, { headers: { "x-player-ip": ip } });
            } catch {
                return new Response("Match server is starting", { status: 503 });
            }
        }
        return page(pathname, req.headers.get("accept-encoding")?.includes("gzip") ?? false);
    },
    websocket: {
        idleTimeout: 960,
        open(socket: ServerWebSocket<Pipe>) {
            const { data } = socket;
            const upstream = data.upstream = new WebSocket(data.url, { headers: { "x-player-ip": data.ip } } as never);
            upstream.binaryType = "arraybuffer";
            upstream.onopen = () => {
                for (const message of data.queue) upstream.send(message);
                data.queue.length = 0;
            };
            upstream.onmessage = ({ data: message }) => { socket.send(message as string | ArrayBuffer); };
            upstream.onclose = ({ code, reason }) => { socket.close(code === 1000 || code >= 3000 ? code : 1011, reason); };
            upstream.onerror = () => { socket.close(1011); };
        },
        message({ data }, message) {
            if (data.upstream?.readyState === WebSocket.OPEN) data.upstream.send(message);
            else if (data.queue.length < 64) data.queue.push(message);
        },
        close({ data }) { data.upstream?.close(); }
    }
});
console.log(`Main Line Mayhem is open at http://localhost:${server.port}`);
