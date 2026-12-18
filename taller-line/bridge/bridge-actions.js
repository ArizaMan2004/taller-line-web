// The actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no shop
// page. So it reads the catalog and the clock, and fetches the page's HTML for its facts.
// The reads have the names the page's own actions have (site-actions.js), so the
// network's instructions fit both. Ordering and tracking stay on this site's own page.
import { App } from "../script.js";
import { Shop } from "../js/shop.js";
// Parsing a page needs the runtime's Trusted Types policy where the site turns them on.
import { trustedHtml } from "../runtime/trusted-types.js";
import { SiteActions } from "../site-actions.js";

/**
 * Shares two reads with every agent site that calls this site's network: the catalog
 * with the page's public facts, and a quote for one job. Both return only what the
 * public page shows, so any site may call them.
 *
 * A partner's agent calls them from the partner's page. The reads run here, in a hidden
 * frame on this site's origin. A partner has no order list, so the page's job and order
 * actions are left out: its visitor sends the order request on this site's page.
 */
class BridgeActions {
  /**
   * The sites allowed to call these actions: every site, since they show only public
   * prices and facts.
   */
  static CALLERS = ["*"];

  /**
   * The site's page, next to this folder.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared reads with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.quoteJobAction());
  }

  /**
   * Describe the shared read of the catalog, the clock and the page's facts.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_shop_state",
      description: "Read the catalog (ids, prices, what each job needs), the pricing rules, the services with their ready dates, today's date and the page's facts with links: location, opening hours, turnaround, files, payment and delivery. Changes nothing. Call it before answering about any of these.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {type: "object", properties: {}, additionalProperties: false},
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the catalog and the clock, and the facts from the page's HTML.
   *
   * :return: A promise of today, the catalog, the services and the page's facts.
   */
  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const now = App.now();
    return {
      today: {...Shop.dateInfo(now), standardReadyBy: Shop.readyDate(now, "standard"), rushReadyBy: Shop.readyDate(now, "rush")},
      catalog: Shop.catalogState(),
      services: {...Shop.SERVICES},
      pageFacts: App.factsIn(page),
      orderPage: BridgeActions.PAGE,
    };
  }

  /**
   * Describe the shared quote, with the same schema as the page's own quote_job.
   *
   * :return: The action definition.
   */
  static quoteJobAction() {
    const own = SiteActions.quoteJobAction();
    return {
      name: own.name,
      description: own.description,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: own.inputSchema,
      execute: BridgeActions.quoteJob,
    };
  }

  /**
   * Price one job with the shop's rules. The bridge has no page, so it calls the rules
   * module directly, as the page's quote does.
   *
   * :param args: The validated job.
   * :return: The priced job with its price with rush and the ready dates, or a refusal.
   */
  static quoteJob(args) {
    const result = Shop.priceJob(args);
    if (!result.ok) {
      return result;
    }
    const now = App.now();
    return {
      ok: true,
      job: {...result.job, priceWithRush: Shop.orderTotals([result.job], "rush", "pickup").total},
      readyBy: {standard: Shop.readyDate(now, "standard"), rush: Shop.readyDate(now, "rush")},
      orderPage: BridgeActions.PAGE,
    };
  }

  /**
   * Fetch one of the site's pages and parse it, so its facts can be read as on the page.
   *
   * :param url: The page's address.
   * :return: A promise of the parsed document, with links resolved against the page.
   * :raises Error: When there is no DOMParser, or the page cannot be read.
   */
  static async readPage(url) {
    // Check first: Node has fetch but no DOMParser, so a test never sends a real request.
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    // A parsed page resolves links against this frame's address. A base element makes
    // them resolve against the page's own address, as they do on the page.
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
