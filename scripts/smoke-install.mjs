/* global AbortSignal, URL, console, fetch, process */
/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * smoke-install.mjs: Checks an installed mTuner the way a user meets it: the mtuner command starts, serves its page, and captures a page that plays a video. On a
 * machine that cannot run dedicated tuners it also checks that their setting is greyed out. CI runs it on Windows after installing the npm package globally.
 *
 * It takes a data folder of its own and port 3999, so it never touches an mTuner already on the machine.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const PORT = 3999;
const base = "http://127.0.0.1:" + String(PORT);
const work = mkdtempSync(path.join(os.tmpdir(), "mtuner-smoke-"));
const windows = process.platform === "win32";

// Reads an address until it answers and the check accepts the answer, or the time runs out.
async function until(what, address, accept, seconds) {

  let last = "no answer";

  for(const end = Date.now() + (seconds * 1000); Date.now() < end;) {

    try {

      const response = await fetch(address, { signal: AbortSignal.timeout(20000) });
      const text = await response.text();

      last = String(response.status) + " " + text.slice(0, 300);

      if(response.ok && accept(text)) {

        console.log("ok: " + what);

        return { response, text };
      }
    } catch(error) {

      last = String(error);
    }

    await delay(1000);
  }

  throw new Error(what + " did not happen within " + String(seconds) + " seconds. Last answer: " + last);
}

// A page that plays a clip with sound, made with the FFmpeg the install brought.
const root = execFileSync("npm root -g", { encoding: "utf8", shell: true }).trim();
const ffmpegDir = path.join(root, "mtuner", "node_modules", "ffmpeg-for-homebridge");
const ffmpegName = readdirSync(ffmpegDir).find((name) => /^ffmpeg(\.exe)?$/.test(name));

assert.ok(ffmpegName, "the install downloaded FFmpeg");

const clip = path.join(work, "clip.mp4");

execFileSync(path.join(ffmpegDir, ffmpegName), [ "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30", "-f", "lavfi", "-i",
  "sine=frequency=440", "-t", "60", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", clip ]);

const site = createServer((request, response) => {

  if(request.url !== "/clip.mp4") {

    response.setHeader("content-type", "text/html");
    response.end("<!doctype html><title>Clip</title><body style=\"margin:0\"><video src=\"/clip.mp4\" autoplay loop style=\"width:100vw;height:100vh\"></video>");

    return;
  }

  const data = readFileSync(clip);
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Number(range[2]) : data.length - 1;

  response.writeHead(range ? 206 : 200, { "accept-ranges": "bytes", "content-length": String(end - start + 1),
    ...(range ? { "content-range": "bytes " + String(start) + "-" + String(end) + "/" + String(data.length) } : {}), "content-type": "video/mp4" });
  response.end(data.subarray(start, end + 1));
});

await new Promise((resolve) => { site.listen(0, "127.0.0.1", resolve); });

const env = { ...process.env, HDHR_ENABLED: "false", PRISMCAST_DATA_DIR: path.join(work, "data") };

// npm's command on Windows is a batch file, which only a shell runs.
const child = spawn("mtuner", [ "--console", "--port", String(PORT) ], { env, shell: windows, stdio: [ "ignore", "pipe", "inherit" ] });
let log = "";

child.stdout.on("data", (chunk) => {

  log += String(chunk);
  process.stdout.write(chunk);
});

try {

  await until("mTuner answers", base + "/health", () => true, 90);

  const { text: page } = await until("the page renders", base + "/", (text) => text.includes("Dedicated Tuners"), 30);
  const tuners = /<input[^>]*name="streaming\.tuners"[^>]*>/.exec(page)?.[0] ?? "";

  assert.notEqual(tuners, "", "the Dedicated Tuners field renders");

  if(process.platform !== "linux") {

    assert.match(tuners, /\bdisabled\b/, "Dedicated Tuners is greyed out");
    assert.match(page, /Dedicated tuners aren(?:'|&#39;|&#x27;|&apos;)t available on/, "and says why");
    console.log("ok: dedicated tuners are greyed out");
  }

  const source = "http://127.0.0.1:" + String(site.address().port) + "/";
  const { response, text: playlist } = await until("a captured page serves a playlist", base + "/play?url=" + encodeURIComponent(source),
    (text) => text.includes("#EXTINF"), 90);
  const segment = playlist.split(/\r?\n/).find((line) => (line !== "") && !line.startsWith("#"));
  const media = await fetch(new URL(segment, response.url));
  const bytes = (await media.arrayBuffer()).byteLength;

  assert.ok(media.ok && (bytes > 1000), "a segment holds media: " + String(bytes) + " bytes");
  console.log("ok: a segment of " + String(bytes) + " bytes");

  // The first segments can be the preroll shown while a tune starts, so the log says whether the capture itself started.
  await until("the capture started", base + "/streams", () => /Capture \[.*Tuned in/.test(log), 60);
} finally {

  // On Windows the batch file and its shell stand between, so the whole tree goes.
  if(windows) {

    execFileSync("taskkill", [ "/pid", String(child.pid), "/t", "/f" ], { stdio: "ignore" });
  } else {

    child.kill("SIGTERM");
  }

  site.close();
}

console.log("mTuner installs, starts and captures here.");
process.exit(0);
