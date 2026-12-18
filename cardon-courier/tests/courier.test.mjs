// Checks Cardón Courier's prices, its actions and its published files.
// Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { StubDocument } from "./stub_document.mjs";

const BASE = "http://localhost:8091";
globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
const { Courier } = await import("../js/courier.js");
const { registerActions } = await import("../site-actions.js");

/**
 * Run one registered action with approval and return its result.
 *
 * :param name: The action name.
 * :param args: The arguments.
 * :return: The action's result.
 */
async function run(name, args) {
  const registry = new ActionRegistry();
  const scope = {base: BASE, network: "cardon_courier"};
  await registerActions({register: registry.register.bind(registry, scope)});
  const ref = registry.catalog(scope).find((entry) => entry.name === name).ref;
  const plan = registry.prepare({kind: "action", action: ref, arguments: args});
  const receipts = await registry.execute(plan, async () => true, "test");
  return receipts[0].result;
}

test("prices follow the zone, the first kilogram and each extra kilogram or part", () => {
  // Center: $6.00 first kg, $1.50 each extra kg or part.
  assert.equal(Courier.quote({city: "caracas", weightKg: 1}).quote.total, "$6.00");
  assert.equal(Courier.quote({city: "caracas", weightKg: 1.1}).quote.total, "$7.50");
  assert.equal(Courier.quote({city: "caracas", weightKg: 2}).quote.total, "$7.50");
  assert.equal(Courier.quote({city: "caracas", weightKg: 2.5}).quote.total, "$9.00");
  assert.equal(Courier.quote({city: "caracas", weightKg: 0.2}).quote.total, "$6.00");
  // Packages multiply; door delivery adds $2.00 once.
  assert.equal(Courier.quote({city: "punto_fijo", weightKg: 3, packages: 4}).quote.total, "$24.00");
  assert.equal(Courier.quote({city: "punto_fijo", weightKg: 3, packages: 4, doorDelivery: true}).quote.total, "$26.00");
  // Island, at the limits: 30 kg and 10 packages.
  const island = Courier.quote({city: "porlamar", weightKg: 30, packages: 10}).quote;
  assert.equal(island.pricePerPackage, "$84.50");
  assert.equal(island.total, "$845.00");
  assert.equal(island.transit, "4 business days");
});

test("quotes refuse what the courier does not carry, with the field", () => {
  for (const [spec, field] of [
    [{city: "bogota", weightKg: 1}, "city"],
    [{city: "merida", weightKg: 0}, "weightKg"],
    [{city: "merida", weightKg: 30.1}, "weightKg"],
    [{city: "merida", weightKg: 1, packages: 11}, "packages"],
    [{city: "merida", weightKg: 1, packages: 1.5}, "packages"],
  ]) {
    const result = Courier.quote(spec);
    assert.equal(result.ok, false);
    assert.equal(result.field, field);
  }
});

test("the page's actions are local-only reads that give the same prices", async () => {
  const state = await run("get_courier_state", {});
  assert.equal(state.rates.zones.length, 5);
  assert.equal(state.rates.zones.flatMap((zone) => zone.cities).length, 20);
  const quote = await run("quote_shipment", {city: "valencia", weightKg: 1.4, packages: 2});
  assert.equal(quote.quote.total, "$15.00");
});

test("the network is valid and lists exactly the manifest's actions", async () => {
  const config = JSON.parse(await readFile(new URL("../cardon_courier.network.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  const network = new AgentNetwork(config, "cardon_courier");
  assert.deepEqual(validateNetwork(network).errors, []);
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
  const listed = config.tools.find((tool) => tool.name === "cardon_courier_assistant").tools;
  assert.deepEqual(listed, manifest.actions.agentTools.map((name) => `website_${name}`));
});
