// Registers Taller Line's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object script.js exports, so the
// assistant and the page's own buttons share one set of rules. This module imports
// script.js by the same URL index.html loads it from, so both use the same page state.
import { App } from "./script.js";
import { Shop } from "./js/shop.js";

/**
 * Describes the print shop page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. Operations refuse bad input by
 * returning {ok: false, reason, field} and change nothing then.
 */
export class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.quoteJobAction());
    actions.register(SiteActions.addJobAction());
    actions.register(SiteActions.dropJobAction());
    actions.register(SiteActions.placeOrderAction());
    actions.register(SiteActions.trackOrderAction());
  }

  /**
   * The job fields every product may use. Fields a product does not use are ignored.
   *
   * :return: The schema properties of a job.
   */
  static jobProperties() {
    return {
      product: {
        type: "string",
        enum: Shop.productIds(),
        description: "Product id from website_get_shop_state.",
      },
      quantity: {
        type: "integer",
        minimum: 1,
        maximum: 100000,
        description: "Units, for business_cards, flyers and stickers.",
      },
      widthCm: {
        type: "integer",
        minimum: 1,
        maximum: 10000,
        description: "Width in whole centimeters, for banner and vinyl.",
      },
      heightCm: {
        type: "integer",
        minimum: 1,
        maximum: 10000,
        description: "Height in whole centimeters, for banner and vinyl.",
      },
      copies: {
        type: "integer",
        minimum: 1,
        maximum: 10000,
        description: "Copies of that size, for banner and vinyl. Default 1.",
      },
      minutes: {
        type: "integer",
        minimum: 1,
        maximum: 10000,
        description: "Machine minutes, for laser_cut.",
      },
    };
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_shop_state",
      description: "Read the catalog (ids, prices, what each job needs), the pricing rules, the services with their ready dates, today's date, the page's facts (location, opening hours, turnaround, files, payment, delivery), the visitor's order list with its version, and the latest order placed in this tab. Call it before answering about any of these, and again in each turn that needs it: the visitor can also use the page.",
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
   * Describe the read that prices a job without adding it.
   *
   * :return: The action definition.
   */
  static quoteJobAction() {
    return {
      name: "quote_job",
      description: "Price one job with the shop's own rules, without adding it to the order list. Returns the job's description, price, price with rush service and ready dates, or ok false with a reason. Call it for every price you give: never work out a price yourself.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["product"],
        properties: SiteActions.jobProperties(),
      },
      execute: SiteActions.quoteJob,
    };
  }

  /**
   * Price a job through the page's own function.
   *
   * :param args: The validated job.
   * :return: The priced job, or a refusal.
   */
  static quoteJob(args) {
    return App.page.quote(args);
  }

  /**
   * Describe the write that adds a job to the order list.
   *
   * :return: The action definition.
   */
  static addJobAction() {
    return {
      name: "add_job",
      description: "Call it only when the visitor asks to add a job. Adds one priced job to the visible order list and keeps the others. Returns the added job and the order list with its new version, or ok false with a reason. Does not send an order.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["product"],
        properties: SiteActions.jobProperties(),
      },
      execute: SiteActions.addJob,
    };
  }

  /**
   * Add a job through the page's own operation.
   *
   * :param args: The validated job.
   * :return: The updated order list, or a refusal.
   */
  static addJob(args) {
    return App.page.addJob(args);
  }

  /**
   * Describe the write that removes a job from the order list.
   *
   * :return: The action definition.
   */
  static dropJobAction() {
    return {
      name: "drop_job",
      description: "Call it only when the visitor asks to remove or change a job: to change one, remove it and add the new one. Removes one job from the visible order list. Returns the order list with its new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["jobId"],
        properties: {
          jobId: {
            type: "string",
            maxLength: 8,
            description: "The job's jobId from the order list, such as J2.",
          },
        },
      },
      execute: SiteActions.removeJob,
    };
  }

  /**
   * Remove a job through the page's own operation.
   *
   * :param args: The validated arguments with jobId.
   * :return: The updated order list, or a refusal.
   */
  static removeJob(args) {
    return App.page.removeJob(args.jobId);
  }

  /**
   * Describe the irreversible order request that the visitor must confirm.
   *
   * :return: The action definition.
   */
  static placeOrderAction() {
    return {
      name: "place_order_request",
      description: "Send the order request for the whole order list. First ask for the visitor's name, WhatsApp number, pickup or delivery (and the address in Coro for delivery) and standard or rush service; notes are optional. In the turn you call it, first call website_get_shop_state and wait for its result: this needs the order list's current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion. Returns the order code, total and ready date. No payment is taken.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["customerName", "phone", "fulfillment", "service", "expectedVersion"],
        properties: {
          customerName: {type: "string", maxLength: 120, description: "The name the visitor gave."},
          phone: {type: "string", maxLength: 40, description: "The WhatsApp number the visitor gave, as they gave it."},
          fulfillment: {type: "string", enum: ["pickup", "delivery"], description: "Pickup or delivery, as the visitor chose."},
          address: {type: "string", maxLength: 300, description: "The delivery address in Coro the visitor gave. Only for delivery."},
          service: {type: "string", enum: ["standard", "rush"], description: "Standard or rush, as the visitor chose."},
          notes: {type: "string", maxLength: 400, description: "Optional notes the visitor gave for the shop."},
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest order list version in this turn: from website_get_shop_state, or from a job change made after that read.",
          },
        },
      },
      execute: SiteActions.placeOrder,
    };
  }

  /**
   * Place the order through the same operation the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The order receipt, or {ok: false, reason} when the site refuses the order.
   */
  static placeOrder(args) {
    return App.page.placeOrder(args);
  }

  /**
   * Describe the read that tracks an order by code and last name.
   *
   * :return: The action definition.
   */
  static trackOrderAction() {
    return {
      name: "track_order",
      description: "Look up an order's status, jobs, total and ready date with its code and the customer's last name, both from the visitor. Changes nothing. Returns ok false when they do not match; never guess a code or a name.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["orderCode", "lastName"],
        properties: {
          orderCode: {type: "string", maxLength: 12, description: "The order code the visitor gave, such as TL-1041."},
          lastName: {type: "string", maxLength: 40, description: "The customer's last name, as the visitor gave it."},
        },
      },
      execute: SiteActions.trackOrder,
    };
  }

  /**
   * Track an order through the page's own look-up.
   *
   * :param args: The validated arguments with orderCode and lastName.
   * :return: The order's status, or a refusal.
   */
  static trackOrder(args) {
    return App.page.trackOrder(args.orderCode, args.lastName);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
