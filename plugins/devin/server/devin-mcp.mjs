#!/usr/bin/env node
// Minimal, dependency-free MCP server (stdio, newline-delimited JSON-RPC 2.0)
// that wraps the Devin REST API. Requires Node 18+ (global fetch).
// Auth: DEVIN_API_KEY env var. Never hard-code the key in this file.

import { createInterface } from "node:readline";

const API_BASE = (process.env.DEVIN_API_BASE || "https://api.devin.ai/v1").replace(/\/+$/, "");
const API_KEY = process.env.DEVIN_API_KEY || "";
const PROTOCOL_VERSION = "2025-06-18";
const SERVER_INFO = { name: "devin", version: "0.1.0" };

// ---------- Devin API ----------

async function devin(method, path, body) {
  if (!API_KEY) {
    throw new Error(
      "DEVIN_API_KEY is not set. Export it in the shell that launches Claude Code " +
        "(e.g. `export DEVIN_API_KEY=...` in ~/.zshrc), then restart Claude Code."
    );
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const detail = typeof data?.detail === "string" ? data.detail : text.slice(0, 500);
    throw new Error(`Devin API ${method} ${path} failed: HTTP ${res.status} ${detail}`);
  }
  return data;
}

const sessionUrl = (id) => `https://app.devin.ai/sessions/${String(id).replace(/^devin-/, "")}`;

function summarizeSession(s, { messages = 0 } = {}) {
  const out = {
    session_id: s.session_id,
    url: sessionUrl(s.session_id),
    title: s.title,
    status: s.status_enum || s.status,
    created_at: s.created_at,
    updated_at: s.updated_at,
    tags: s.tags,
    pull_request: s.pull_request || null,
    structured_output: s.structured_output ?? null,
  };
  if (messages && Array.isArray(s.messages)) {
    out.message_count = s.messages.length;
    out.recent_messages = s.messages.slice(-messages).map((m) => ({
      type: m.type,
      origin: m.origin,
      timestamp: m.timestamp,
      message: m.message,
    }));
  }
  return out;
}

// ---------- Tools ----------

const tools = [
  {
    name: "devin_create_session",
    description:
      "Start a new Devin session with a task prompt. Devin works asynchronously in its own cloud VM; " +
      "returns the session id and a URL to watch it. Write a self-contained prompt: repo, goal, " +
      "acceptance criteria, and whether to open a PR.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "The full task for Devin." },
        title: { type: "string", description: "Optional session title." },
        tags: { type: "array", items: { type: "string" }, description: "Optional tags." },
        playbook_id: { type: "string", description: "Optional Devin playbook id." },
        snapshot_id: { type: "string", description: "Optional machine snapshot id." },
        max_acu_limit: { type: "integer", description: "Optional cap on ACUs this session may spend." },
        idempotent: {
          type: "boolean",
          description: "If true, an identical prompt reuses an existing session instead of creating a new one.",
        },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
    handler: async (a) => {
      const body = { prompt: a.prompt };
      for (const k of ["title", "tags", "playbook_id", "snapshot_id", "max_acu_limit", "idempotent"]) {
        if (a[k] !== undefined) body[k] = a[k];
      }
      const r = await devin("POST", "/sessions", body);
      return { session_id: r.session_id, url: r.url || sessionUrl(r.session_id), is_new_session: r.is_new_session };
    },
  },
  {
    name: "devin_get_session",
    description:
      "Get a Devin session's status (working / blocked / finished / expired …), PR link, structured output, " +
      "and its most recent messages.",
    inputSchema: {
      type: "object",
      properties: {
        session_id: { type: "string" },
        recent_messages: { type: "integer", description: "How many recent messages to include (default 5, 0 for none).", default: 5 },
      },
      required: ["session_id"],
      additionalProperties: false,
    },
    handler: async (a) => {
      const s = await devin("GET", `/session/${encodeURIComponent(a.session_id)}`);
      return summarizeSession(s, { messages: a.recent_messages ?? 5 });
    },
  },
  {
    name: "devin_list_sessions",
    description: "List recent Devin sessions (newest first).",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", default: 10, description: "Max sessions to return (1-100)." },
        offset: { type: "integer", default: 0 },
        tags: { type: "array", items: { type: "string" }, description: "Only sessions with these tags." },
      },
      additionalProperties: false,
    },
    handler: async (a) => {
      const q = new URLSearchParams();
      q.set("limit", String(Math.min(Math.max(a.limit ?? 10, 1), 100)));
      q.set("offset", String(a.offset ?? 0));
      for (const t of a.tags || []) q.append("tags", t);
      const r = await devin("GET", `/sessions?${q}`);
      return (r.sessions || []).map((s) => summarizeSession(s));
    },
  },
  {
    name: "devin_send_message",
    description:
      "Send a message to a running Devin session — answer its question when it is blocked, add context, or redirect it.",
    inputSchema: {
      type: "object",
      properties: {
        session_id: { type: "string" },
        message: { type: "string" },
      },
      required: ["session_id", "message"],
      additionalProperties: false,
    },
    handler: async (a) => {
      await devin("POST", `/session/${encodeURIComponent(a.session_id)}/message`, { message: a.message });
      return { ok: true, session_id: a.session_id, url: sessionUrl(a.session_id) };
    },
  },
];

const toolByName = Object.fromEntries(tools.map((t) => [t.name, t]));

// ---------- JSON-RPC / MCP plumbing ----------

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handle(req) {
  const { id, method, params } = req;
  const isNotification = id === undefined || id === null;
  try {
    let result;
    switch (method) {
      case "initialize":
        result = {
          protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
          instructions:
            "Tools for delegating work to Devin, Cognition's autonomous software engineer. " +
            "Devin sessions are asynchronous and spend the user's ACUs: create one only when the user asks to hand work to Devin.",
        };
        break;
      case "ping":
        result = {};
        break;
      case "tools/list":
        result = { tools: tools.map(({ handler, ...t }) => t) };
        break;
      case "tools/call": {
        const tool = toolByName[params?.name];
        if (!tool) throw Object.assign(new Error(`Unknown tool: ${params?.name}`), { code: -32602 });
        try {
          const out = await tool.handler(params.arguments || {});
          result = { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
        } catch (e) {
          result = { content: [{ type: "text", text: String(e.message || e) }], isError: true };
        }
        break;
      }
      default:
        if (isNotification) return; // e.g. notifications/initialized
        throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
    }
    if (!isNotification) send({ jsonrpc: "2.0", id, result });
  } catch (e) {
    if (!isNotification) send({ jsonrpc: "2.0", id, error: { code: e.code || -32603, message: String(e.message || e) } });
  }
}

const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  }
  handle(msg);
});
