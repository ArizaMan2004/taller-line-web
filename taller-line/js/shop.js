// Taller Line's business rules: the catalog, prices, turnaround dates and order records.
// This module has no page code, so the page (script.js), the assistant's actions
// (site-actions.js), the action bridge (bridge/bridge-actions.js) and the tests all use
// the same rules. Amounts are integer cents. Operations refuse by returning
// {ok: false, reason, field} and change nothing then.

/**
 * The print shop's rules and its order book.
 */
export class Shop {
  /**
   * The catalog. "pricing" says how a job is measured:
   * - "per_100": quantity in units, billed in packs of 100;
   * - "per_m2": width and height in centimeters, times copies, with a minimum area;
   * - "per_minute": laser machine minutes, with a minimum.
   */
  static CATALOG = [
    {
      id: "business_cards",
      name: "Business cards",
      details: "9 × 5.5 cm, 350 g matte card, full color on both sides.",
      pricing: "per_100",
      rateCents: 1200,
      unit: "per 100 cards",
      maxQuantity: 20000,
      kgPer100: 0.18,
    },
    {
      id: "flyers",
      name: "Flyers",
      details: "Half letter (14 × 21.6 cm), 115 g gloss paper, full color on one side.",
      pricing: "per_100",
      rateCents: 900,
      unit: "per 100 flyers",
      maxQuantity: 20000,
      kgPer100: 0.35,
    },
    {
      id: "stickers",
      name: "Die-cut stickers",
      details: "Up to 5 × 5 cm each, printed glossy vinyl, cut to any shape.",
      pricing: "per_100",
      rateCents: 700,
      unit: "per 100 stickers",
      maxQuantity: 20000,
      kgPer100: 0.06,
    },
    {
      id: "banner",
      name: "Vinyl banner",
      details: "13 oz banner vinyl with hemmed edges and metal eyelets, for indoor or outdoor use.",
      pricing: "per_m2",
      rateCents: 1400,
      unit: "per m²",
      maxWidthCm: 320,
      maxHeightCm: 1500,
      kgPerM2: 0.45,
    },
    {
      id: "vinyl",
      name: "Adhesive vinyl",
      details: "Printed or cut adhesive vinyl for windows, walls and vehicles.",
      pricing: "per_m2",
      rateCents: 1100,
      unit: "per m²",
      maxWidthCm: 150,
      maxHeightCm: 1500,
      kgPerM2: 0.25,
    },
    {
      id: "laser_cut",
      name: "Laser cutting and engraving",
      details: "On MDF up to 6 mm or acrylic up to 5 mm, from your vector file.",
      pricing: "per_minute",
      rateCents: 90,
      unit: "per machine minute",
      maxMinutes: 600,
    },
  ];

  /**
   * Prices and limits that apply to every job.
   */
  static RULES = {
    packSize: 100,
    minAreaM2: 0.5,
    minMinutes: 10,
    maxCopies: 500,
    volumeUnits: 1000,
    volumeDiscountPercent: 10,
    rushPercent: 30,
    standardBusinessDays: 3,
    rushBusinessDays: 1,
    deliveryFeeCents: 300,
    maxJobs: 12,
  };

  /**
   * The services an order can use, by id.
   */
  static SERVICES = {
    standard: "Standard (3 business days)",
    rush: "Rush (next business day, +30%)",
  };

  /**
   * Order statuses, by id, with the words the page shows.
   */
  static STATUSES = {
    received: "Received: we are checking your files",
    in_production: "In production",
    ready: "Ready for pickup or delivery",
    delivered: "Delivered",
  };

  /**
   * A phone number as the visitor may type it: digits, spaces, "+", "-", "(" and ")".
   */
  static PHONE = /^\+?[\d\s()-]+$/;

  /**
   * Format integer cents as the page shows them, such as "$12.00".
   *
   * :param cents: The amount in cents.
   * :return: The amount in US dollars.
   */
  static money(cents) {
    return new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"}).format(cents / 100);
  }

  /**
   * Build a refusal: nothing changed, and the reason says what to fix.
   *
   * :param reason: The message for the visitor.
   * :param field: The input the message is about.
   * :return: The refusal.
   */
  static refusal(reason, field) {
    return {ok: false, reason: reason, field: field};
  }

  /**
   * Find a product by id.
   *
   * :param id: The product id.
   * :return: The product, or null when no product has that id.
   */
  static product(id) {
    for (const item of Shop.CATALOG) {
      if (item.id === id) {
        return item;
      }
    }
    return null;
  }

  /**
   * List the product ids, for action schemas and the page's select.
   *
   * :return: The ids in catalog order.
   */
  static productIds() {
    return Shop.CATALOG.map((item) => item.id);
  }

  /**
   * Describe the catalog and the shared rules as the page shows them.
   *
   * :return: The catalog as plain JSON, with prices as text.
   */
  static catalogState() {
    const products = [];
    for (const item of Shop.CATALOG) {
      const entry = {
        id: item.id,
        name: item.name,
        details: item.details,
        price: `${Shop.money(item.rateCents)} ${item.unit}`,
        measuredBy: Shop.measuredBy(item),
      };
      products.push(entry);
    }
    const rules = Shop.RULES;
    return {
      products: products,
      rules: [
        `Cards, flyers and stickers are billed in packs of ${rules.packSize}; a quantity is rounded up to the next pack.`,
        `${rules.volumeDiscountPercent}% off cards, flyers or stickers from ${rules.volumeUnits} units in one job.`,
        `Banners and vinyl are billed by area (width × height × copies), at least ${rules.minAreaM2} m² per job.`,
        `Laser jobs are billed by machine minute, at least ${rules.minMinutes} minutes per job.`,
        `Rush service adds ${rules.rushPercent}% to the whole order and makes it ready the next business day.`,
        `Delivery in Coro costs ${Shop.money(rules.deliveryFeeCents)} per order; pickup at the shop is free.`,
      ],
    };
  }

  /**
   * Say which fields a product's job needs.
   *
   * :param item: The product.
   * :return: A short description of the job's fields and limits.
   */
  static measuredBy(item) {
    if (item.pricing === "per_100") {
      return `quantity (1 to ${item.maxQuantity})`;
    }
    if (item.pricing === "per_m2") {
      return `widthCm (up to ${item.maxWidthCm}), heightCm (up to ${item.maxHeightCm}) and copies (1 to ${Shop.RULES.maxCopies})`;
    }
    return `minutes of machine time (1 to ${item.maxMinutes})`;
  }

  /**
   * Check a whole number within bounds.
   *
   * :param value: The value to check.
   * :param min: The smallest allowed value.
   * :param max: The largest allowed value.
   * :return: True when value is an integer from min to max.
   */
  static wholeBetween(value, min, max) {
    return Number.isInteger(value) && value >= min && value <= max;
  }

  /**
   * Price one job without changing anything. The page's quote builder, the assistant's
   * quote and the job list all use this, so a quote is always what the job costs.
   *
   * :param spec: product, and quantity (per_100), widthCm, heightCm and copies (per_m2),
   *   or minutes (per_minute). Fields the product does not use are ignored.
   * :return: A refusal, or {ok: true, job} with the measured job, its description and
   *   its price in cents and as text.
   */
  static priceJob(spec) {
    const item = Shop.product(spec.product);
    if (item === null) {
      return Shop.refusal(`We have no product with the id "${spec.product}".`, "product");
    }
    const rules = Shop.RULES;
    const job = {product: item.id, name: item.name};
    let subtotal = 0;
    let discount = 0;
    if (item.pricing === "per_100") {
      if (!Shop.wholeBetween(spec.quantity, 1, item.maxQuantity)) {
        return Shop.refusal(`Give the quantity as a whole number from 1 to ${item.maxQuantity}.`, "quantity");
      }
      const billed = Math.ceil(spec.quantity / rules.packSize) * rules.packSize;
      subtotal = (billed / rules.packSize) * item.rateCents;
      if (billed >= rules.volumeUnits) {
        discount = Math.round(subtotal * rules.volumeDiscountPercent / 100);
      }
      job.quantity = spec.quantity;
      job.billedQuantity = billed;
      job.description = billed === spec.quantity
        ? `${billed} ${item.name.toLowerCase()}`
        : `${spec.quantity} ${item.name.toLowerCase()}, billed as ${billed}`;
    } else if (item.pricing === "per_m2") {
      const copies = spec.copies === undefined ? 1 : spec.copies;
      if (!Shop.wholeBetween(spec.widthCm, 1, item.maxWidthCm)) {
        return Shop.refusal(`Give the width in whole centimeters, from 1 to ${item.maxWidthCm}.`, "widthCm");
      }
      if (!Shop.wholeBetween(spec.heightCm, 1, item.maxHeightCm)) {
        return Shop.refusal(`Give the height in whole centimeters, from 1 to ${item.maxHeightCm}.`, "heightCm");
      }
      if (!Shop.wholeBetween(copies, 1, rules.maxCopies)) {
        return Shop.refusal(`Give the copies as a whole number from 1 to ${rules.maxCopies}.`, "copies");
      }
      // Square centimeters keep the area exact; 10,000 cm² make one m².
      const areaCm2 = spec.widthCm * spec.heightCm * copies;
      const billedCm2 = Math.max(areaCm2, rules.minAreaM2 * 10000);
      subtotal = Math.round(billedCm2 * item.rateCents / 10000);
      job.widthCm = spec.widthCm;
      job.heightCm = spec.heightCm;
      job.copies = copies;
      job.areaM2 = areaCm2 / 10000;
      job.billedAreaM2 = billedCm2 / 10000;
      job.description = `${copies} × ${spec.widthCm} × ${spec.heightCm} cm ${item.name.toLowerCase()}`
        + (billedCm2 > areaCm2 ? `, billed as the ${rules.minAreaM2} m² minimum` : ` (${job.areaM2} m²)`);
    } else {
      if (!Shop.wholeBetween(spec.minutes, 1, item.maxMinutes)) {
        return Shop.refusal(`Give the machine time in whole minutes, from 1 to ${item.maxMinutes}.`, "minutes");
      }
      const billed = Math.max(spec.minutes, rules.minMinutes);
      subtotal = billed * item.rateCents;
      job.minutes = spec.minutes;
      job.billedMinutes = billed;
      job.description = billed === spec.minutes
        ? `${billed} minutes of laser time`
        : `${spec.minutes} minutes of laser time, billed as the ${rules.minMinutes}-minute minimum`;
    }
    job.shippingWeightKg = Shop.shippingWeight(item, job);
    job.subtotalCents = subtotal;
    job.discountCents = discount;
    job.priceCents = subtotal - discount;
    job.price = Shop.money(job.priceCents);
    return {ok: true, job: job};
  }

  /**
   * Estimate a job's packed weight for shipping, rounded up to the next 0.1 kg, with
   * 0.2 kg of packing. Laser jobs depend on the material, so they have no estimate.
   *
   * :param item: The product.
   * :param job: The measured job.
   * :return: The weight in kilograms, or null when the shop must weigh it.
   */
  static shippingWeight(item, job) {
    let kg = null;
    if (item.pricing === "per_100") {
      kg = job.quantity / 100 * item.kgPer100;
    } else if (item.pricing === "per_m2") {
      kg = job.areaM2 * item.kgPerM2;
    }
    return kg === null ? null : Math.ceil((kg + 0.2) * 10 - 1e-9) / 10;
  }

  /**
   * Price a whole order: its jobs, the rush surcharge and the delivery fee.
   *
   * :param jobs: Priced jobs, as priceJob() returns them.
   * :param service: "standard" or "rush".
   * :param fulfillment: "pickup" or "delivery".
   * :return: The amounts in cents and as text.
   */
  static orderTotals(jobs, service, fulfillment) {
    let jobsCents = 0;
    for (const job of jobs) {
      jobsCents += job.priceCents;
    }
    const rushCents = service === "rush" ? Math.round(jobsCents * Shop.RULES.rushPercent / 100) : 0;
    const deliveryCents = fulfillment === "delivery" ? Shop.RULES.deliveryFeeCents : 0;
    const totalCents = jobsCents + rushCents + deliveryCents;
    return {
      jobsCents: jobsCents,
      rushCents: rushCents,
      deliveryCents: deliveryCents,
      totalCents: totalCents,
      jobs: Shop.money(jobsCents),
      rush: Shop.money(rushCents),
      delivery: Shop.money(deliveryCents),
      total: Shop.money(totalCents),
    };
  }

  /**
   * Give a date as YYYY-MM-DD and with its weekday, so the model works out neither.
   *
   * :param date: The date.
   * :return: The date in both forms.
   */
  static dateInfo(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return {
      date: `${date.getFullYear()}-${month}-${day}`,
      day: new Intl.DateTimeFormat("en-US", {weekday: "long", month: "short", day: "numeric", year: "numeric"}).format(date),
    };
  }

  /**
   * Work out the day an order is ready: a number of business days after today. The shop
   * works Monday to Saturday, so Sundays are skipped.
   *
   * :param now: Today.
   * :param service: "standard" or "rush".
   * :return: The ready date, as dateInfo() gives it.
   */
  static readyDate(now, service) {
    let days = service === "rush" ? Shop.RULES.rushBusinessDays : Shop.RULES.standardBusinessDays;
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    while (days > 0) {
      date.setDate(date.getDate() + 1);
      if (date.getDay() !== 0) {
        days -= 1;
      }
    }
    return Shop.dateInfo(date);
  }

  /**
   * Check an order's details without placing it. The page's form, the assistant's order
   * and its confirmation dialog all call this first.
   *
   * :param jobs: The priced jobs in the order list.
   * :param details: customerName, phone, fulfillment, address, service and notes.
   * :param now: Today.
   * :return: A refusal, or {ok: true} with the cleaned details, the jobs, the totals and
   *   the ready date.
   */
  static checkOrder(jobs, details, now) {
    if (!jobs.length) {
      return Shop.refusal("Your order list is empty. Add a job first.", "jobs");
    }
    const name = String(details.customerName || "").trim().replace(/\s+/g, " ");
    if (!name) {
      return Shop.refusal("Please enter your name.", "customerName");
    }
    if (name.length > 80) {
      return Shop.refusal("Please keep your name to 80 characters.", "customerName");
    }
    const phone = String(details.phone || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (!Shop.PHONE.test(phone) || digits.length < 7 || digits.length > 15) {
      return Shop.refusal("Please enter a WhatsApp number with 7 to 15 digits, such as +58 412 1234567.", "phone");
    }
    if (details.fulfillment !== "pickup" && details.fulfillment !== "delivery") {
      return Shop.refusal("Please choose pickup or delivery.", "fulfillment");
    }
    const delivery = details.fulfillment === "delivery";
    const address = delivery ? String(details.address || "").trim() : "";
    if (delivery && !address) {
      return Shop.refusal("Please enter a delivery address in Coro.", "address");
    }
    if (address.length > 200) {
      return Shop.refusal("Please keep the address to 200 characters.", "address");
    }
    const service = details.service === undefined ? "standard" : details.service;
    if (!Object.hasOwn(Shop.SERVICES, service)) {
      return Shop.refusal("Please choose standard or rush service.", "service");
    }
    const notes = String(details.notes || "").trim();
    if (notes.length > 300) {
      return Shop.refusal("Please keep the notes to 300 characters.", "notes");
    }
    return {
      ok: true,
      name: name,
      phone: phone,
      fulfillment: details.fulfillment,
      address: address,
      destination: delivery ? `Delivery to ${address}` : "Pickup at the shop",
      service: service,
      serviceName: Shop.SERVICES[service],
      notes: notes,
      jobs: jobs.map((job) => ({...job})),
      totals: Shop.orderTotals(jobs, service, details.fulfillment),
      ready: Shop.readyDate(now, service),
    };
  }

  /**
   * Compare a last name with the name on an order: the visitor must give the order's
   * last word in full, in any case and with or without accents.
   *
   * :param fullName: The name on the order.
   * :param lastName: The last name the visitor gave.
   * :return: True when they match.
   */
  static lastNameMatches(fullName, lastName) {
    const plain = (text) => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    const words = plain(fullName).split(/\s+/);
    return plain(lastName) !== "" && words[words.length - 1] === plain(lastName);
  }
}

/**
 * The order book: demo orders that exist from the start, and orders placed in this
 * browser, which it keeps in the storage it is given (localStorage on the page).
 */
export class OrderBook {
  /**
   * The storage key for orders placed in this browser.
   */
  static KEY = "taller-line-orders";

  /**
   * Create the order book.
   *
   * :param storage: An object with getItem and setItem, or null to keep orders in memory.
   * :param now: A function that returns today's date.
   */
  constructor(storage, now) {
    this.storage = storage;
    this.now = now;
    this.memory = [];
  }

  /**
   * The demo orders, dated from today, so their status reads naturally on any day.
   *
   * :return: Two orders from other customers.
   */
  seeded() {
    const today = this.now();
    const order = (code, name, status, service, job) => {
      const priced = Shop.priceJob(job).job;
      return {
        orderCode: code,
        name: name,
        status: status,
        statusText: Shop.STATUSES[status],
        service: service,
        fulfillment: "pickup",
        jobs: [priced],
        totals: Shop.orderTotals([priced], service, "pickup"),
        // An order that is already ready was ready today; the other is still on its way.
        ready: status === "ready" ? Shop.dateInfo(today) : Shop.readyDate(today, service),
        demo: true,
      };
    };
    return [
      order("TL-1041", "María González", "in_production", "standard", {product: "flyers", quantity: 500}),
      order("TL-1042", "Luis Pérez", "ready", "rush", {product: "banner", widthCm: 200, heightCm: 100, copies: 1}),
    ];
  }

  /**
   * Read the orders placed in this browser.
   *
   * :return: The stored orders, newest last.
   */
  placed() {
    if (this.storage === null) {
      return this.memory;
    }
    try {
      const saved = JSON.parse(this.storage.getItem(OrderBook.KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      // A damaged entry must not break the page; start again from an empty list.
      return [];
    }
  }

  /**
   * Work out the next order code from the codes already used.
   *
   * :return: A code such as "TL-1043".
   */
  nextCode() {
    let highest = 1042;
    for (const order of this.placed()) {
      const number = Number(String(order.orderCode).slice(3));
      if (Number.isInteger(number) && number > highest) {
        highest = number;
      }
    }
    return `TL-${highest + 1}`;
  }

  /**
   * Store a new order from a check that passed.
   *
   * :param check: The result of Shop.checkOrder() when it passed.
   * :return: The stored order.
   */
  add(check) {
    const order = {
      orderCode: this.nextCode(),
      name: check.name,
      phone: check.phone,
      status: "received",
      statusText: Shop.STATUSES.received,
      service: check.service,
      fulfillment: check.fulfillment,
      address: check.address,
      notes: check.notes,
      jobs: check.jobs,
      totals: check.totals,
      ready: check.ready,
      placedOn: Shop.dateInfo(this.now()).date,
    };
    const orders = this.placed();
    orders.push(order);
    if (this.storage === null) {
      this.memory = orders;
    } else {
      this.storage.setItem(OrderBook.KEY, JSON.stringify(orders));
    }
    return order;
  }

  /**
   * Find an order by its code and the customer's last name, and return only what the
   * customer needs: never the phone, address or notes.
   *
   * :param orderCode: The code, such as "TL-1041".
   * :param lastName: The customer's last name.
   * :return: The order's status, jobs, totals and ready date, or a refusal that does not
   *   say which of the two did not match.
   */
  track(orderCode, lastName) {
    const code = String(orderCode || "").trim().toUpperCase();
    for (const order of [...this.seeded(), ...this.placed()]) {
      if (order.orderCode === code && Shop.lastNameMatches(order.name, lastName)) {
        return {
          ok: true,
          order: {
            orderCode: order.orderCode,
            status: order.status,
            statusText: order.statusText,
            service: Shop.SERVICES[order.service],
            fulfillment: order.fulfillment,
            jobs: order.jobs.map((job) => `${job.description}: ${job.price}`),
            total: order.totals.total,
            readyBy: order.ready,
          },
        };
      }
    }
    return Shop.refusal("No order matches that code and last name. Check both and try again.", "orderCode");
  }
}
