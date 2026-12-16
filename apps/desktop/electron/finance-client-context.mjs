import path from "node:path";
import { app } from "electron";
import { createClientRegistry, mergeClientEnv } from "./finance-clients.mjs";

let registry = null;
function instance() {
  registry ??= createClientRegistry(path.join(app.getPath("userData"), "finance"));
  return registry;
}

export function financeClientRegistry() {
  return instance();
}

export async function financeClientList() {
  return instance().list();
}

export async function financeClientCreate(input) {
  return instance().create(input);
}

export async function financeClientSetActive(id) {
  return instance().setActive(id);
}

export async function financeClientEnv(clientId) {
  const scoped = await instance().env(clientId);
  if (clientId) return scoped;
  return mergeClientEnv(scoped, process.env, path.join(app.getPath("userData"), "finance"));
}
