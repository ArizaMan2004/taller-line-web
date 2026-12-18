// Taller Line's page: the catalog, the quote builder, the order list, the order form and
// order tracking. The page's own buttons and forms, and the assistant (site-actions.js
// and site.js), call the same methods on App.page, so both follow one set of rules. The
// rules themselves are in js/shop.js.
import { OrderBook, Shop } from "./js/shop.js";

/**
 * Runs the Taller Line page and keeps its order list in page memory.
 *
 * One instance, App.page, exists per page. Its operations refuse by returning
 * {ok: false, reason, field} and change nothing then. Focus moves and form resets stay in
 * the page's own handlers, so the assistant never moves focus or erases what the visitor
 * typed.
 */
export class App {
  /**
   * Facts that only the page's HTML holds, by topic, with the id of the element that
   * holds each one.
   */
  static FACTS = {
    demo: "demo-note",
    location: "location-note",
    openingHours: "opening-hours",
    turnaround: "turnaround-note",
    files: "files-note",
    payment: "payment-note",
    delivery: "delivery-note",
  };

  /**
   * The quote builder's fields for each way of measuring a job.
   */
  static MEASURE_FIELDS = {
    per_100: "qty-fields",
    per_m2: "size-fields",
    per_minute: "minutes-fields",
  };

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * A fixed clock for tests, as a date-time string such as "2026-12-18T10:00:00", or
   * null for the real clock.
   */
  static fixedNow = null;

  /**
   * Find the page's elements and start with an empty order list.
   */
  constructor() {
    this.jobs = [];
    this.nextJob = 1;
    // Goes up on every change to the order list, so an order never uses a list the
    // visitor did not see.
    this.version = 0;
    this.latestOrder = null;
    this.orders = new OrderBook(App.storage(), App.now);
    this.quoteForm = document.querySelector("#quote-form");
    this.product = document.querySelector("#job-product");
    this.quantity = document.querySelector("#job-quantity");
    this.width = document.querySelector("#job-width");
    this.height = document.querySelector("#job-height");
    this.copies = document.querySelector("#job-copies");
    this.minutes = document.querySelector("#job-minutes");
    this.quoteOutput = document.querySelector("#quote-output");
    this.jobList = document.querySelector("#job-items");
    this.orderForm = document.querySelector("#order-form");
    this.nameField = document.querySelector("#customer-name");
    this.phoneField = document.querySelector("#customer-phone");
    this.fulfillment = document.querySelector("#fulfillment");
    this.address = document.querySelector("#address");
    this.service = document.querySelector("#service");
    this.notes = document.querySelector("#notes");
    this.confirmation = document.querySelector("#confirmation");
    this.trackForm = document.querySelector("#track-form");
    this.trackCode = document.querySelector("#track-code");
    this.trackName = document.querySelector("#track-name");
    this.trackResult = document.querySelector("#track-result");
  }

  /**
   * Return the current time, or the fixed test clock when one is set.
   *
   * :return: The current date and time.
   */
  static now() {
    return App.fixedNow === null ? new Date() : new Date(App.fixedNow);
  }

  /**
   * Find the browser storage for placed orders. Without it, such as in a private window
   * that refuses storage, orders stay in page memory.
   *
   * :return: localStorage, or null.
   */
  static storage() {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch (error) {
      return null;
    }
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
   * Create an element with optional text and class. textContent keeps visitor input as data.
   *
   * :param tag: The tag name.
   * :param text: The text, or undefined for none.
   * :param className: The class, or undefined for none.
   * :return: The new element.
   */
  static element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Connect the forms and render the catalog and the empty order list.
   */
  start() {
    this.renderCatalog();
    this.quoteForm.addEventListener("input", this.updateQuote.bind(this));
    this.quoteForm.addEventListener("submit", this.onAddJob.bind(this));
    this.product.addEventListener("change", this.updateMeasure.bind(this));
    this.orderForm.addEventListener("input", this.onOrderInput.bind(this));
    this.fulfillment.addEventListener("change", this.updateFulfillment.bind(this));
    this.orderForm.addEventListener("submit", this.onSubmit.bind(this));
    this.trackForm.addEventListener("submit", this.onTrack.bind(this));
    this.renderJobs();
    this.updateMeasure();
    this.updateFulfillment();
  }

  /**
   * Render the catalog cards and the quote builder's product list.
   */
  renderCatalog() {
    const list = document.querySelector("#catalog-items");
    for (const item of Shop.CATALOG) {
      const article = App.element("article", undefined, `menu-item product-${item.id}`);
      const heading = App.element("div", undefined, "item-heading");
      heading.append(App.element("h3", item.name), App.element("strong", Shop.money(item.rateCents)));
      const actions = App.element("div", undefined, "item-actions");
      const start = App.element("button", "Quote this");
      start.type = "button";
      start.setAttribute("aria-label", `Quote ${item.name}`);
      start.addEventListener("click", this.startQuote.bind(this, item.id));
      actions.append(App.element("span", item.unit, "dietary"), start);
      article.append(heading, App.element("p", item.details), actions);
      list.append(article);
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.name} (${Shop.money(item.rateCents)} ${item.unit})`;
      this.product.append(option);
    }
  }

  /**
   * Handle a catalog card's button: pick that product in the quote builder.
   *
   * :param id: The product id.
   */
  startQuote(id) {
    this.product.value = id;
    this.updateMeasure();
    const item = Shop.product(id);
    const first = {per_100: this.quantity, per_m2: this.width, per_minute: this.minutes}[item.pricing];
    first.focus();
  }

  /**
   * Show only the quote builder's fields for the chosen product, then update its price.
   */
  updateMeasure() {
    const item = Shop.product(this.product.value) || Shop.CATALOG[0];
    for (const [pricing, id] of Object.entries(App.MEASURE_FIELDS)) {
      const shown = pricing === item.pricing;
      document.querySelector(`#${id}`).hidden = !shown;
    }
    this.quantity.disabled = item.pricing !== "per_100";
    this.width.disabled = item.pricing !== "per_m2";
    this.height.disabled = item.pricing !== "per_m2";
    this.copies.disabled = item.pricing !== "per_m2";
    this.minutes.disabled = item.pricing !== "per_minute";
    this.updateQuote();
  }

  /**
   * Read the quote builder's fields as a job spec.
   *
   * :return: The spec, with numbers where the visitor typed them.
   */
  formSpec() {
    const number = (field) => (field.value === "" ? undefined : Number(field.value));
    return {
      product: this.product.value,
      quantity: number(this.quantity),
      widthCm: number(this.width),
      heightCm: number(this.height),
      copies: number(this.copies),
      minutes: number(this.minutes),
    };
  }

  /**
   * Show the price of the job the quote builder describes, or what is missing.
   */
  updateQuote() {
    const result = Shop.priceJob(this.formSpec());
    this.quoteOutput.textContent = result.ok
      ? `${result.job.description}: ${result.job.price}` + (result.job.discountCents ? " (volume discount applied)" : "")
      : result.reason;
  }

  /**
   * Read the page's data and state for the assistant: today, the catalog and its rules,
   * the page-only facts, the order list with its version, and the latest order placed in
   * this tab.
   *
   * :return: The state as plain JSON, with copies rather than live objects.
   */
  getState() {
    const now = App.now();
    return {
      today: {...Shop.dateInfo(now), standardReadyBy: Shop.readyDate(now, "standard"), rushReadyBy: Shop.readyDate(now, "rush")},
      catalog: Shop.catalogState(),
      services: {...Shop.SERVICES},
      pageFacts: this.pageFacts(),
      orderList: this.orderListState(),
      latestOrder: this.latestOrder === null ? null : JSON.parse(JSON.stringify(this.latestOrder)),
    };
  }

  /**
   * Read the facts that only the page's HTML holds, with each link's address.
   *
   * :return: The facts by topic, each with its text and links.
   */
  pageFacts() {
    return App.factsIn(document);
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
   * Describe the order list: its version, each job and the total before rush and
   * delivery, as the page shows them.
   *
   * :return: The order list as plain JSON.
   */
  orderListState() {
    const totals = Shop.orderTotals(this.jobs, "standard", "pickup");
    return {
      version: this.version,
      jobs: this.jobs.map((job) => ({jobId: job.jobId, product: job.product, description: job.description, price: job.price})),
      jobsTotal: totals.jobs,
      note: "Rush service and delivery are added when the order is placed.",
    };
  }

  /**
   * Price a job without changing the page. The quote builder's price and the job a later
   * add creates are worked out by the same function.
   *
   * :param spec: The job spec, as Shop.priceJob() takes it.
   * :return: A refusal, or {ok: true, job} with its standard price and its price with rush.
   */
  quote(spec) {
    const result = Shop.priceJob(spec);
    if (!result.ok) {
      return result;
    }
    const rush = Shop.orderTotals([result.job], "rush", "pickup");
    return {
      ok: true,
      job: {...result.job, priceWithRush: rush.total},
      readyBy: {standard: Shop.readyDate(App.now(), "standard"), rush: Shop.readyDate(App.now(), "rush")},
    };
  }

  /**
   * Add a priced job to the order list.
   *
   * :param spec: The job spec, as Shop.priceJob() takes it.
   * :return: {ok: true, added, orderList} with the new version, or a refusal.
   */
  addJob(spec) {
    if (this.jobs.length >= Shop.RULES.maxJobs) {
      return Shop.refusal(`An order can hold at most ${Shop.RULES.maxJobs} jobs.`, "jobs");
    }
    const result = Shop.priceJob(spec);
    if (!result.ok) {
      return result;
    }
    const job = {jobId: `J${this.nextJob}`, ...result.job};
    this.nextJob += 1;
    this.jobs.push(job);
    this.version += 1;
    this.renderJobs();
    document.querySelector("#jobs-status").textContent = `Added ${job.description} (${job.price}).`;
    return {ok: true, added: {jobId: job.jobId, description: job.description, price: job.price}, orderList: this.orderListState()};
  }

  /**
   * Remove one job from the order list.
   *
   * :param jobId: The job's id, such as "J2".
   * :return: {ok: true, orderList} with the new version, or a refusal.
   */
  removeJob(jobId) {
    const index = this.jobs.findIndex((job) => job.jobId === jobId);
    if (index < 0) {
      return Shop.refusal(`The order list has no job "${jobId}".`, "jobId");
    }
    const [removed] = this.jobs.splice(index, 1);
    this.version += 1;
    this.renderJobs();
    document.querySelector("#jobs-status").textContent = `Removed ${removed.description}.`;
    return {ok: true, orderList: this.orderListState()};
  }

  /**
   * Rebuild the order list, its total and the order button. It moves no focus.
   */
  renderJobs() {
    const rows = [];
    for (const job of this.jobs) {
      const row = App.element("li");
      const line = App.element("div", undefined, "cart-line");
      line.append(App.element("strong", job.description), App.element("span", job.price));
      const controls = App.element("div", undefined, "quantity-controls");
      const remove = App.element("button", "Remove", "remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${job.description}`);
      remove.addEventListener("click", this.removeFromButton.bind(this, job.jobId));
      controls.append(remove);
      row.append(line, controls);
      rows.push(row);
    }
    this.jobList.replaceChildren(...rows);
    document.querySelector("#empty-jobs").hidden = this.jobs.length > 0;
    document.querySelector("#place-order").disabled = this.jobs.length === 0;
    this.updateTotals();
  }

  /**
   * Show the order's total for the service and fulfillment the form has chosen.
   */
  updateTotals() {
    const totals = Shop.orderTotals(this.jobs, this.service.value || "standard", this.fulfillment.value || "pickup");
    document.querySelector("#jobs-total").textContent = totals.total;
    const parts = [`Jobs ${totals.jobs}`];
    if (totals.rushCents) {
      parts.push(`rush ${totals.rush}`);
    }
    if (totals.deliveryCents) {
      parts.push(`delivery ${totals.delivery}`);
    }
    document.querySelector("#totals-breakdown").textContent = parts.join(" + ");
  }

  /**
   * Handle a job's Remove button. Focus goes to the next Remove button, or to the quote
   * builder when the list is empty.
   *
   * :param jobId: The job's id.
   */
  removeFromButton(jobId) {
    this.removeJob(jobId);
    const next = this.jobList.querySelector("button");
    (next || this.product).focus();
  }

  /**
   * Show the address field only for delivery, require it then, and update the total.
   */
  updateFulfillment() {
    const delivery = this.fulfillment.value === "delivery";
    document.querySelector("#delivery-fields").hidden = !delivery;
    this.address.disabled = !delivery;
    this.address.required = delivery;
    this.updateTotals();
  }

  /**
   * Check an order against the current order list without placing it. The confirmation
   * dialog calls this too, so it shows exactly what would be ordered.
   *
   * :param details: customerName, phone, fulfillment, address, service, notes and
   *   expectedVersion.
   * :return: A refusal, or the check from Shop.checkOrder().
   */
  checkOrder(details) {
    if (this.jobs.length && details.expectedVersion !== this.version) {
      return Shop.refusal("The order list has changed since it was read. Read it again and check it with the visitor before ordering.", "expectedVersion");
    }
    return Shop.checkOrder(this.jobs, details, App.now());
  }

  /**
   * Place the order request for the whole order list, show its confirmation and empty the
   * list. No payment is taken. It leaves the page's forms and focus alone.
   *
   * :param details: The same details as checkOrder().
   * :return: {ok: true, order, orderList}, or a refusal from checkOrder().
   */
  placeOrder(details) {
    const check = this.checkOrder(details);
    if (!check.ok) {
      return check;
    }
    const order = this.orders.add(check);
    this.latestOrder = {
      orderCode: order.orderCode,
      status: order.statusText,
      service: check.serviceName,
      destination: check.destination,
      jobs: order.jobs.map((job) => `${job.description}: ${job.price}`),
      total: order.totals.total,
      readyBy: order.ready,
    };
    document.querySelector("#order-summary").textContent =
      `${check.name}, your order ${order.orderCode} is received. ${check.destination}, ${check.serviceName}.`;
    const items = order.jobs.map((job) => App.element("li", `${job.description}: ${job.price}`));
    document.querySelector("#order-items").replaceChildren(...items);
    document.querySelector("#order-total").textContent = `Total: ${order.totals.total}`;
    document.querySelector("#order-ready").textContent = `Ready by ${order.ready.day}. Track it with code ${order.orderCode} and your last name.`;
    this.jobs = [];
    this.version += 1;
    this.renderJobs();
    // An old refusal on the page's form must not sit next to the new confirmation.
    for (const field of [this.nameField, this.phoneField, this.address, this.notes]) {
      field.setCustomValidity("");
    }
    this.confirmation.hidden = false;
    return {ok: true, order: JSON.parse(JSON.stringify(this.latestOrder)), orderList: this.orderListState()};
  }

  /**
   * Look up an order's status by its code and the customer's last name. Changes nothing.
   *
   * :param orderCode: The code, such as "TL-1041".
   * :param lastName: The customer's last name.
   * :return: The order's status, or a refusal.
   */
  trackOrder(orderCode, lastName) {
    return this.orders.track(orderCode, lastName);
  }

  /**
   * Handle the quote builder's "Add to order" button.
   *
   * :param event: The submit event.
   */
  onAddJob(event) {
    event.preventDefault();
    const result = this.addJob(this.formSpec());
    if (!result.ok) {
      this.quoteOutput.textContent = result.reason;
      return;
    }
    this.quoteOutput.textContent = `Added: ${result.added.description} (${result.added.price}).`;
  }

  /**
   * Clear a field's message as soon as the visitor edits it, and update the total.
   *
   * :param event: The input event.
   */
  onOrderInput(event) {
    event.target.setCustomValidity("");
    this.updateTotals();
  }

  /**
   * Find the order form field a refusal is about.
   *
   * :param field: The refusal's field name.
   * :return: The form field, or null when the refusal is not about one.
   */
  formField(field) {
    return {
      customerName: this.nameField,
      phone: this.phoneField,
      address: this.address,
      notes: this.notes,
    }[field] || null;
  }

  /**
   * Handle the order form: place the order with the list the visitor sees, or show the
   * site's message on the field it is about. Then reset the form and focus the
   * confirmation.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const result = this.placeOrder({
      customerName: this.nameField.value,
      phone: this.phoneField.value,
      fulfillment: this.fulfillment.value,
      address: this.address.value,
      service: this.service.value,
      notes: this.notes.value,
      expectedVersion: this.version,
    });
    if (!result.ok) {
      const field = this.formField(result.field);
      if (field !== null) {
        field.setCustomValidity(result.reason);
        this.orderForm.reportValidity();
      } else {
        document.querySelector("#jobs-status").textContent = result.reason;
      }
      return;
    }
    this.orderForm.reset();
    this.updateFulfillment();
    this.confirmation.focus();
  }

  /**
   * Handle the tracking form: show the order's status, or why none matched.
   *
   * :param event: The submit event.
   */
  onTrack(event) {
    event.preventDefault();
    const result = this.trackOrder(this.trackCode.value, this.trackName.value);
    if (!result.ok) {
      this.trackResult.textContent = result.reason;
      return;
    }
    const order = result.order;
    this.trackResult.textContent = `${order.orderCode}: ${order.statusText}. ${order.service}, ready by ${order.readyBy.day}. Total ${order.total}.`;
  }
}

// Start only on the site's page. The action bridge (bridge/bridge-actions.js) imports this
// file for the facts reader, in a frame that has none of the page's elements.
if (typeof document !== "undefined" && document.querySelector("#catalog-items")) {
  App.page = new App();
  App.page.start();
}
