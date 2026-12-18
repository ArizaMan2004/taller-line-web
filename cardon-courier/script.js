// Cardón Courier's page: the rate table, the shipping quote form and the page's facts.
// The page's own form and the assistant (site-actions.js) call the same methods on
// App.page, so both follow one set of rules. The rules are in js/courier.js.
import { Courier } from "./js/courier.js";

/**
 * Runs the Cardón Courier page.
 */
export class App {
  /**
   * Facts that only the page's HTML holds, by topic, with the id of the element that
   * holds each one.
   */
  static FACTS = {
    demo: "demo-note",
    branch: "branch-note",
    openingHours: "opening-hours",
    packing: "packing-note",
    booking: "booking-note",
  };

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * Find the page's elements.
   */
  constructor() {
    this.form = document.querySelector("#quote-form");
    this.city = document.querySelector("#ship-city");
    this.weight = document.querySelector("#ship-weight");
    this.packages = document.querySelector("#ship-packages");
    this.door = document.querySelector("#ship-door");
    this.result = document.querySelector("#quote-result");
  }

  /**
   * Collapse the white space in page text, as a reader sees it.
   *
   * :param text: The text.
   * :return: The text on one line, trimmed.
   */
  static plain(text) {
    return String(text).replace(/\s+/g, " ").trim();
  }

  /**
   * Render the rate table and the city list, and connect the form.
   */
  start() {
    const body = document.querySelector("#rates-body");
    for (const zone of Courier.ratesState().zones) {
      const row = document.createElement("tr");
      for (const text of [zone.name, zone.cities.map((city) => city.name).join(", "), zone.firstKg, zone.eachExtraKg, zone.transit]) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      body.append(row);
    }
    for (const city of Courier.CITIES) {
      const option = document.createElement("option");
      option.value = city.id;
      option.textContent = city.name;
      this.city.append(option);
    }
    this.form.addEventListener("submit", this.onQuote.bind(this));
  }

  /**
   * Read the page's data for the assistant: the rate table and the page-only facts.
   *
   * :return: The state as plain JSON.
   */
  getState() {
    return {rates: Courier.ratesState(), pageFacts: App.factsIn(document)};
  }

  /**
   * Read the page's facts from a document of the page: the page itself, or the copy the
   * action bridge fetches (bridge/bridge-actions.js).
   *
   * :param doc: The page's document.
   * :return: The facts by topic, each with its text and links.
   */
  static factsIn(doc) {
    const facts = {};
    for (const [topic, id] of Object.entries(App.FACTS)) {
      const element = doc.querySelector(`#${id}`);
      const links = [];
      for (const link of element.querySelectorAll("a")) {
        links.push({text: App.plain(link.textContent), href: link.href});
      }
      facts[topic] = {text: App.plain(element.textContent), links: links};
    }
    return facts;
  }

  /**
   * Price a shipment from Coro. Changes nothing.
   *
   * :param spec: The shipment, as Courier.quote() takes it.
   * :return: The quote, or a refusal.
   */
  quoteShipment(spec) {
    return Courier.quote(spec);
  }

  /**
   * Handle the quote form: show the price, or why it was refused.
   *
   * :param event: The submit event.
   */
  onQuote(event) {
    event.preventDefault();
    const result = this.quoteShipment({
      city: this.city.value,
      weightKg: Number(this.weight.value),
      packages: Number(this.packages.value),
      doorDelivery: this.door.checked === true,
    });
    if (!result.ok) {
      this.result.textContent = result.reason;
      return;
    }
    const quote = result.quote;
    this.result.textContent = `${quote.packages} × ${quote.weightKgPerPackage} kg from Coro to ${quote.to}: ${quote.total}, ${quote.transit}.`;
  }
}

// Start only on the site's page. The action bridge imports this file for the facts
// reader, in a frame that has none of the page's elements.
if (typeof document !== "undefined" && document.querySelector("#rates-body")) {
  App.page = new App();
  App.page.start();
}
