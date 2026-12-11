/**
 * Rapportsjablonen v1.2 A3 / A17: records every outbound network connection of a Node process (DNS lookups, TCP and
 * TLS connects, which is also what fetch/undici uses) as JSON lines, so a test can prove that report generation, data
 * export, own text, preview, publication and scheduled generation reach no AI or external text service.
 *
 *   node --require ./scripts/net-audit.cjs …        (log: $NET_AUDIT_LOG or <tmp>/codeco-net-audit.jsonl)
 *
 * Child processes started with fork() inherit the flag through execArgv; NODE_OPTIONS is set as well for spawn().
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const dns = require("node:dns");

const logFile = process.env.NET_AUDIT_LOG || path.join(os.tmpdir(), "codeco-net-audit.jsonl");
process.env.NET_AUDIT_LOG = logFile;
if (!String(process.env.NODE_OPTIONS || "").includes("net-audit.cjs")) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ""} --require ${JSON.stringify(__filename)}`.trim();

function write(kind, target) {
  try { fs.appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), pid: process.pid, kind, target })}\n`); } catch { /* never break the app */ }
}

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function patchedConnect(...args) {
  // net.connect() passes its normalised arguments as one array: [options, callback].
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  let target = "";
  if (first && typeof first === "object") target = first.path ? `unix:${first.path}` : `${first.host || "localhost"}:${first.port}`;
  else if (typeof first === "number") target = `${typeof args[1] === "string" ? args[1] : "localhost"}:${first}`;
  else if (typeof first === "string") target = `pipe:${first}`;
  if (target && !target.startsWith("pipe:") && !target.startsWith("unix:")) write("connect", target);
  return connect.apply(this, args);
};

const lookup = dns.lookup;
dns.lookup = function patchedLookup(hostname, ...rest) {
  write("dns", String(hostname));
  return lookup.call(this, hostname, ...rest);
};
const promises = dns.promises;
if (promises && promises.lookup) {
  const lookupPromise = promises.lookup;
  promises.lookup = function patchedLookupPromise(hostname, ...rest) {
    write("dns", String(hostname));
    return lookupPromise.call(this, hostname, ...rest);
  };
}
write("start", process.argv.slice(1, 3).join(" "));
