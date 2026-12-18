# Taller Line: a print shop on the open agentic web

**Live:** [taller-line.vercel.app](https://taller-line.vercel.app/) · partner site [cardon-courier.vercel.app](https://cardon-courier.vercel.app/)
**Network URLs:** `https://taller-line.vercel.app/taller_line` · `https://cardon-courier.vercel.app/cardon_courier`

In Venezuela, most small print shops quote by hand, one WhatsApp message at a time. A
customer who wants 500 business cards and a banner waits hours for a price. A shop that
receives a request from a school or an event planner retypes the price list every time.
None of it can be reached by the AI assistants that customers already use.

Taller Line is a print and laser shop in Coro, Venezuela (a demo shop with real-world
rules), turned into an **open agentic website**: its price list, quote engine, order
request and order tracking are site actions that any agent can use. These are the
visitor's own agent in the browser, or another agentic website's agent after the
visitor agrees.
It follows the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md),
and both sites **pass the challenge's Stage 1 conformance check** (`check_site.mjs`).

## What it does

Ask in English or Spanish:

- "How much are 500 business cards, and when would they be ready?"
- "¿Cuánto cuesta un pendón de 2 metros por 1 metro con entrega urgente?"
- "Add 300 flyers and 200 stickers to my order."
- "Send my order for pickup, standard service. I'm Ana Rivas, WhatsApp +58 414 5550101."
- "What is the status of order TL-1041? My last name is González."
- "How much would it cost to ship 1,000 flyers to Mérida?" The shop's agent asks the
  **Cardón Courier** site's agent, on another origin, after a consent card.

Every price comes from the shop's own code, never from the model. The quote engine
handles packs of 100, a 10% volume discount, minimum areas and minutes, rush
surcharges, delivery fees and ready dates that skip Sundays. The model only picks the
arguments and explains the result.

## Architecture

```mermaid
flowchart LR
  V[Visitor's browser] -->|own key| R[LLM router: Otari, OpenRouter, Groq...]
  subgraph TL[taller-line.vercel.app]
    F[taller_line_assistant<br/>front agent] --> OD[order_desk<br/>specialist agent]
    F --> A1[website_get_shop_state<br/>website_quote_job<br/>website_add_job<br/>website_drop_job]
    OD --> A2[website_place_order_request<br/>irreversible: confirm dialog<br/>website_track_order]
    B1[bridge: get_shop_state, quote_job<br/>shared with every site]
  end
  subgraph CC[cardon-courier.vercel.app]
    C[cardon_courier_assistant] --> A3[website_get_courier_state<br/>website_quote_shipment]
    B2[bridge: both reads, shared with every site]
  end
  F -->|consent card, then runs the partner network in this browser| C
  C -. reads through its bridge .-> B2
  X[Any other agentic website] -->|runs taller_line with the bridge reads| B1
```

| Site | Agents | Site actions (effect) |
| --- | --- | --- |
| Taller Line | `taller_line_assistant` (front), `order_desk` (specialist for the one irreversible action and tracking) | `get_shop_state` (read), `quote_job` (read), `add_job` (write), `drop_job` (write), `place_order_request` (**irreversible**, its own confirmation dialog with jobs, totals, ready date and contact details), `track_order` (read, needs the code and the last name) |
| Cardón Courier | `cardon_courier_assistant` | `get_courier_state` (read), `quote_shipment` (read) |

### Spec §6 interoperability, point by point

| §6 check | Where |
| --- | --- |
| Two-agent HOCON network and a manifest on an ordinary HTTPS host | `taller-line/taller_line.hocon` → `taller_line.network.json`, `agent-manifest.json`, on Vercel with `Access-Control-Allow-Origin: *` on the agent files and a locked-down CSP on `runtime/sandbox-worker.js` (`vercel.json`) |
| Runs with the published default router and model, plus a BYOK path | Default router Otari (`alibaba/qwen3.8-flash`); ⚙ AI model settings take any OpenAI-compatible provider that allows CORS |
| Calls an internal agent and a grounded capability | `taller_line_assistant` → `order_desk` → `website_place_order_request` |
| Loads an exact named network from a second origin after approval | `https://cardon-courier.vercel.app/cardon_courier`, behind the runtime's consent card; `allowed_peers` is closed to that origin |
| The second site never gets the key or changes the router | The partner network runs in the caller's browser on the caller's router; the requests carry only a city, a weight and a package count |
| Private context stays absent at the peer | No `sly_data` allow rules: deny by default |

## Run it locally

Needs Node.js 22 or newer. From the repository root:

```shell
node --test "taller-line/tests/*.test.mjs"      # 21 tests: pricing, tracking, dialogs, refusals, network
node --test "cardon-courier/tests/*.test.mjs"   # 4 tests: rates, refusals, actions, network
```

To serve both, with the CORS headers, use `serve_site.mjs` from the
[agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website):

```shell
node <skill>/scripts/serve_site.mjs taller-line --port 8090 --host 127.0.0.1
node <skill>/scripts/serve_site.mjs cardon-courier --port 8091 --host localhost
```

The live partner URL is in `taller_line.hocon` (`tools`, `link_labels`) and in
`agent-manifest.json` (`allowed_peers`). Rebuild after any change:

```shell
node <skill>/scripts/build_network.mjs taller-line/taller_line.hocon --manifest taller-line/agent-manifest.json
```

## Safety choices

- Only `place_order_request` can't be undone, so it is `irreversible`. It lives on the
  specialist agent, runs the site's own read-only check first, and opens a dialog with
  every detail: the jobs, rush and delivery amounts, the total, the ready date, the
  name, the WhatsApp number and the notes. A stale order-list version is refused.
- Tracking needs the full order code and the last name. It never returns a phone
  number, an address or notes.
- The bridge shares only public reads (`callerOrigins: ["*"]`). Orders stay on the
  shop's own page.
- The partner request is short and carries no personal data: a city, a weight and a
  package count.
- No payment, no file uploads, no keys in the code. The visitor brings their own key.

## Limits

- A demo shop: order requests are kept in the visitor's browser (`localStorage`), and
  nothing is printed or charged.
- `write` actions (add or drop a job) run without a dialog, as the skill's patched
  runtime does; they change only the visible order list, which the visitor can undo.
- The LLM provider must allow browser (CORS) requests.

## Credits

- `runtime/` and the test stand-ins come from
  [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
  (Apache License 2.0), unchanged, as its skill asks. The fonts are under the SIL Open
  Font License (see `fonts/`).
- Everything else, including the shop, the courier, the quote engine, the networks, the
  icons and the tests, is by Jesús Ariza, under the Apache License 2.0.
