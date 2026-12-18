// The actions this site shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no courier
// page. So it reads the rate table from the rules module, and fetches the page's HTML for
// its facts. The reads have the names the page's own actions have (site-actions.js).
import { App } from "../script.js";
import { Courier } from "../js/courier.js";
// Parsing a page needs the runtime's Trusted Types policy where the site turns them on.
import { trustedHtml } from "../runtime/trusted-types.js";
import { SiteActions } from "../site-actions.js";

/**
 * Shares the rate table and the shipping quote with every agent site: both show only
 * the public prices on this page, so any site may call them.
 */
class BridgeActions {
  /**
   * The sites allowed to call these actions: every site.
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
    const read = SiteActions.readStateAction();
    actions.register({...read, availability: "bridge", callerOrigins: BridgeActions.CALLERS, execute: BridgeActions.readState});
    const quote = SiteActions.quoteAction();
    actions.register({...quote, availability: "bridge", callerOrigins: BridgeActions.CALLERS, execute: BridgeActions.quote});
  }

  /**
   * Read the rate table, and the facts from the page's HTML.
   *
   * :return: A promise of the rates, the facts and the page's address.
   */
  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    return {rates: Courier.ratesState(), pageFacts: App.factsIn(page), page: BridgeActions.PAGE};
  }

  /**
   * Price a shipment with the courier's rules.
   *
   * :param args: The validated arguments.
   * :return: The quote with the page's address, or a refusal.
   */
  static quote(args) {
    const result = Courier.quote(args);
    return result.ok ? {...result, page: BridgeActions.PAGE} : result;
  }

  /**
   * Fetch one of the site's pages and parse it, so its facts can be read as on the page.
   *
   * :param url: The page's address.
   * :return: A promise of the parsed document, with links resolved against the page.
   * :raises Error: When there is no DOMParser, or the page cannot be read.
   */
  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
