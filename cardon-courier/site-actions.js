// Registers Cardón Courier's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./script.js";
import { Courier } from "./js/courier.js";

/**
 * Describes the courier page's two reads as actions the agents can call. Both change
 * nothing: shipments are booked at a branch, not online.
 */
export class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.quoteAction());
  }

  /**
   * Describe the read action that returns the rate table and the page's facts.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_courier_state",
      description: "Read the cities served from Coro by zone, each zone's prices and transit days, the shipping rules, and the page's facts with links: branch, opening hours, packing and how to book. Changes nothing. Call it before answering about any of these.",
      effect: "read",
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }

  /**
   * Describe the read that prices a shipment.
   *
   * :return: The action definition.
   */
  static quoteAction() {
    return {
      name: "quote_shipment",
      description: "Price a shipment from Coro to one city with the courier's own rules, without booking it. Returns the price per package, the total and the transit days, or ok false with a reason. Call it for every price you give.",
      effect: "read",
      inputSchema: SiteActions.quoteSchema(),
      execute: SiteActions.quote,
    };
  }

  /**
   * The quote's arguments, shared with the action bridge.
   *
   * :return: The input schema.
   */
  static quoteSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["city", "weightKg"],
      properties: {
        city: {type: "string", enum: Courier.cityIds(), description: "Destination city id from website_get_courier_state."},
        weightKg: {type: "number", minimum: 0.1, maximum: 1000, description: "Weight of each package in kilograms, such as 1.4."},
        packages: {type: "integer", minimum: 1, maximum: 100, description: "Number of packages of that weight. Default 1."},
        doorDelivery: {type: "boolean", description: "True for delivery to the door instead of pickup at the branch. Default false."},
      },
    };
  }

  /**
   * Price a shipment through the page's own function.
   *
   * :param args: The validated arguments.
   * :return: The quote, or a refusal.
   */
  static quote(args) {
    return App.page.quoteShipment(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
