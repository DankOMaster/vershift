#!/usr/bin/env node
import { createInterface } from "node:readline";
import { handleMcpRequest, type JsonRpcRequest } from "@vershift/core";

const rl = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      })}\n`,
    );
    return;
  }

  const response = handleMcpRequest(req);
  if (response !== null) {
    process.stdout.write(`${JSON.stringify(response)}\n`);
  }
});
