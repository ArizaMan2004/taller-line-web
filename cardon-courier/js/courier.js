// Cardón Courier's rules: the cities it ships to from Coro, its zone rates and transit
// days. The page (script.js), the assistant's actions (site-actions.js), the action
// bridge (bridge/bridge-actions.js) and the tests all use these rules. Amounts are integer
// cents. A refused quote returns {ok: false, reason, field} and changes nothing.

/**
 * The courier's zones, cities and prices.
 */
export class Courier {
  /**
   * Zones by id: the price for the first kilogram of each package, the price for each
   * further kilogram or part of one, and the transit days from Coro.
   */
  static ZONES = {
    falcon: {name: "Falcón state", firstKgCents: 400, extraKgCents: 100, days: "1 business day"},
    center: {name: "Center and west", firstKgCents: 600, extraKgCents: 150, days: "2 business days"},
    andes: {name: "Andes and plains", firstKgCents: 800, extraKgCents: 200, days: "3 business days"},
    east: {name: "East and south", firstKgCents: 900, extraKgCents: 200, days: "3 to 4 business days"},
    island: {name: "Margarita Island", firstKgCents: 1200, extraKgCents: 250, days: "4 business days"},
  };

  /**
   * The cities with a Cardón branch, by id, with their zone.
   */
  static CITIES = [
    {id: "punto_fijo", name: "Punto Fijo", zone: "falcon"},
    {id: "tucacas", name: "Tucacas", zone: "falcon"},
    {id: "churuguara", name: "Churuguara", zone: "falcon"},
    {id: "caracas", name: "Caracas", zone: "center"},
    {id: "valencia", name: "Valencia", zone: "center"},
    {id: "maracay", name: "Maracay", zone: "center"},
    {id: "barquisimeto", name: "Barquisimeto", zone: "center"},
    {id: "maracaibo", name: "Maracaibo", zone: "center"},
    {id: "puerto_cabello", name: "Puerto Cabello", zone: "center"},
    {id: "merida", name: "Mérida", zone: "andes"},
    {id: "san_cristobal", name: "San Cristóbal", zone: "andes"},
    {id: "barinas", name: "Barinas", zone: "andes"},
    {id: "valera", name: "Valera", zone: "andes"},
    {id: "barcelona", name: "Barcelona", zone: "east"},
    {id: "puerto_la_cruz", name: "Puerto La Cruz", zone: "east"},
    {id: "cumana", name: "Cumaná", zone: "east"},
    {id: "maturin", name: "Maturín", zone: "east"},
    {id: "ciudad_bolivar", name: "Ciudad Bolívar", zone: "east"},
    {id: "puerto_ordaz", name: "Puerto Ordaz", zone: "east"},
    {id: "porlamar", name: "Porlamar", zone: "island"},
  ];

  /**
   * Limits and extras.
   */
  static RULES = {
    maxKgPerPackage: 30,
    maxPackages: 10,
    doorDeliveryCents: 200,
  };

  /**
   * Format integer cents as the page shows them, such as "$6.00".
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
   * Find a city by id.
   *
   * :param id: The city id.
   * :return: The city, or null when there is no branch with that id.
   */
  static city(id) {
    return Courier.CITIES.find((city) => city.id === id) || null;
  }

  /**
   * List the city ids, for action schemas and the page's select.
   *
   * :return: The ids in list order.
   */
  static cityIds() {
    return Courier.CITIES.map((city) => city.id);
  }

  /**
   * Describe the zones and cities as the page shows them.
   *
   * :return: The rate table as plain JSON, with prices as text.
   */
  static ratesState() {
    const zones = [];
    for (const [id, zone] of Object.entries(Courier.ZONES)) {
      zones.push({
        id: id,
        name: zone.name,
        firstKg: Courier.money(zone.firstKgCents),
        eachExtraKg: Courier.money(zone.extraKgCents),
        transit: zone.days,
        cities: Courier.CITIES.filter((city) => city.zone === id).map((city) => ({id: city.id, name: city.name})),
      });
    }
    return {
      origin: "Coro, Falcón",
      zones: zones,
      rules: [
        "Each package is priced on its own: the first kilogram, then each further kilogram or part of one.",
        `Up to ${Courier.RULES.maxKgPerPackage} kg per package and ${Courier.RULES.maxPackages} packages per shipment.`,
        `Pickup at the destination branch is included; door delivery adds ${Courier.money(Courier.RULES.doorDeliveryCents)} per shipment.`,
      ],
    };
  }

  /**
   * Price a shipment from Coro without booking it.
   *
   * :param spec: city (an id), weightKg (per package, up to one decimal), packages
   *   (default 1) and doorDelivery (default false).
   * :return: A refusal, or {ok: true, quote} with the price and transit days.
   */
  static quote(spec) {
    const city = Courier.city(spec.city);
    if (city === null) {
      return Courier.refusal(`We have no branch with the id "${spec.city}". Pick a city from the list.`, "city");
    }
    const weight = Number(spec.weightKg);
    if (!Number.isFinite(weight) || weight <= 0 || weight > Courier.RULES.maxKgPerPackage) {
      return Courier.refusal(`Give the weight of each package in kilograms, more than 0 and up to ${Courier.RULES.maxKgPerPackage}.`, "weightKg");
    }
    const packages = spec.packages === undefined ? 1 : spec.packages;
    if (!Number.isInteger(packages) || packages < 1 || packages > Courier.RULES.maxPackages) {
      return Courier.refusal(`Give the number of packages as a whole number from 1 to ${Courier.RULES.maxPackages}.`, "packages");
    }
    const zone = Courier.ZONES[city.zone];
    // Kilograms after the first, rounded up; tenths keep 1.1 kg from becoming 2 extra.
    const extraKg = Math.max(0, Math.ceil(Math.round(weight * 10) / 10 - 1));
    const perPackage = zone.firstKgCents + extraKg * zone.extraKgCents;
    const door = spec.doorDelivery === true ? Courier.RULES.doorDeliveryCents : 0;
    const total = perPackage * packages + door;
    return {
      ok: true,
      quote: {
        from: "Coro",
        to: city.name,
        zone: zone.name,
        packages: packages,
        weightKgPerPackage: weight,
        pricePerPackage: Courier.money(perPackage),
        doorDelivery: door ? Courier.money(door) : "not included (pickup at the branch)",
        total: Courier.money(total),
        totalCents: total,
        transit: zone.days,
      },
    };
  }
}
