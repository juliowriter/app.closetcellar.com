# Closet Cellar Quote & Render App — Spec

Dec 9, 2026 · @Julio Rocha

## Overview

One visit, one app: photograph the client's closet, pick finishes, enter measurements, and get a priced quote plus renderings of that same closet as a wine cellar.

- **Close on the first visit.** The client sees their own closet transformed, not a stock photo.
- **Consistent quotes.** Every price comes from one admin-managed price table, not manual math.
- **One catalog.** Woods, racks, displays, doors and reference cellars live in one place, with sample images.

Used on a phone or tablet in the client's home; admin work happens on a computer.

## Users and roles

| Role | Who | Can do |
| --- | --- | --- |
| Admin | Julio | Everything a seller can, plus manage the catalog, prices, reference library, rendering settings and users |
| Seller / installer | Julio, future installers | Create projects, upload photos, choose options, enter measurements, generate quotes and renderings, send to clients; see prices only, cannot change prices or see cost and margin |
| Client (no login in v1) | Homeowner | Open the quote link, see renderings, change finishes, accept the quote |

## Field workflow

The seller goes from a blank project to a sent quote in eight steps, all on site.

1. **New project.** Client name, phone/WhatsApp, email, address, preferred language (English, Portuguese or Spanish), and where the closet is (hallway, pantry, under stairs, foyer, other).
2. **Photos.** Take or upload 2–6 photos, guided by a shot list:
   - Straight-on view of the closet door from the room (required; this is the base for renderings)
   - Inside, from the doorway
   - Each side wall and the ceiling
3. **Measurements.** Width, depth and height in inches; door opening width and height; for under-stairs closets, the low-side height. Notes: outlet nearby, shelving to remove, floor type.
4. **Package.** Display, Display Plus or Climate Cellar. The package pre-fills sensible defaults (Climate adds a cooling unit, insulation and an insulated door).
5. **Selections.** Wood for side walls, back wall and ceiling (the door wall is not clad), floor as an add-on (flat or elevated), rack type and finish, rack layout (both sides, or both sides plus back wall), temperature display, door, lighting, add-ons.
6. **Live quote.** Price and estimated bottle capacity update as each option changes.
7. **Renderings.** Choose how many images (1–5) and generate them from the door photo; regenerate, favorite or discard.
8. **Send.** Share the quote and chosen renderings by WhatsApp, email or link, or download a PDF.

Project statuses: Draft, Sent, Accepted, Deposit paid, Scheduled, Installed, Lost.

## Admin catalog

Every option the seller can pick comes from the admin catalog, and each item carries its price and a short render description.

| Catalog | Fields |
| --- | --- |
| Wood (laminate) | Name, color family, sample photo and close-up, installed price per sq ft (material and labor combined), supplier and SKU |
| Racks | Name, type (peg, wire, label-forward, back-wall shelf), finish, bottles per unit, unit width and height, depth from wall, price per unit |
| Temperature displays | Name, digit color (red or blue), shows humidity (yes/no), power (battery or plug), price |
| Doors | Name, type (glass, insulated glass, sealed), frame color, handle, standard sizes, climate-ready (yes/no), price |
| Lighting | Name, type (LED strip, puck, rechargeable motion), price |
| Cooling units | Model, max cubic feet, needs electrician (yes/no), price |
| Add-ons and services | Name, pricing basis (flat, per sq ft, per hour), price; e.g. floor (flat or elevated, per sq ft), shelf removal, electrician, trip fee |
| Packages | Display, Display Plus, Climate Cellar: included items, defaults, minimum price |

Every item also has:

- One or more images, shown to the seller and client
- Active or inactive, and a sort order
- A **render description**, e.g. "matte black wall-mounted peg racks", which the rendering step uses word for word

## Pricing engine

The quote is the sum of priced line items, plus markup, rounded, and never below the package minimum.

1. **Laminate.** Area = side walls (2 × depth × height) + back wall (width × height) + ceiling (width × depth); the door wall is not clad. Add the waste factor, then multiply by the wood's installed price per sq ft (material and labor combined). Sloped ceilings use the average height.
2. **Racks.** From each wall's usable length and height and the rack's unit size, work out how many units fit per wall. Price = units × unit price. Bottles = units × bottles per unit, shown on the quote.
3. **Fixed items.** Door, temperature display, lighting, each at its catalog price.
4. **Climate.** Closet volume (width × depth × height ÷ 1,728 = cubic feet) picks the smallest cooling unit rated for it. Insulation and vapor barrier priced per sq ft of wall and ceiling.
5. **Add-ons and services.** Each at its price basis. Floor = width × depth × the floor price per sq ft, with a higher price per sq ft for the elevated option.
6. **Totals.** Subtotal + markup %, then sales tax handling, then the rounding rule, then the package minimum (e.g. Display never below $2,999).

Admin settings: waste % (default 12%), markup %, package minimums, rounding rule, trip fee, deposit % (default 50%), maximum discount a seller can apply, quote validity in days.

Only the admin sees cost and margin; sellers, installers and clients see the price. Each sent quote saves a snapshot of the prices it used, so later price changes never alter it.

## Renderings

The app turns the client's real door photo into 1–5 images of that closet (the seller picks how many; the maximum per project is set in admin, default 5) as a finished cellar, using the options picked.

- **Inputs:** the required straight-on door photo, the render descriptions of every selected option, the rack layout, and optionally one image from the reference library as a style guide.
- **Prompt:** built automatically from a template the admin can edit. Fixed rules in the template:
  - Keep the room, walls, trim, floor and door opening exactly as photographed
  - The opening is one door wide: no glass side panels, sidelights or extra doors
  - Glass door with the chosen frame and handle; temperature display with the chosen digit color
  - Bottles with generic, unreadable labels
- **Variants:** door open or door closed; square or portrait (4:5) for WhatsApp and social posts.
- **Model:** gpt-image-2.6-sunburst on Replicate, Julio's pick from testing. Model name and settings live in admin so they can be swapped without a rebuild.
- **Controls:** regenerate, favorite, delete; optional "Concept rendering" label on the image.
- **Cost:** each generation is logged with its cost; admin sets a monthly cap.
- **Storage:** renderings stay with the project; a favorite can be saved to the reference library.

## Reference library

A gallery the seller browses with the client on site and uses as style input for renderings.

- **Sources:** photos of real installs, saved renderings, concept images uploaded by the admin.
- **Tags:** closet location (hallway, pantry, under stairs, foyer, dining, game room), wood, rack finish, package, and **real install** or **concept** (always shown on the image).
- **Actions:** filter by tag, open full screen, "use as style reference" in a project.
- **Client consent:** a rendering or install photo from a client's home enters the library only when the project has the client's permission ticked.

## Quote for the client

The client gets one link (and a PDF) in their language that shows the closet today, the closet after, and the price.

- Closet Cellar logo, client name, quote number and date
- Before photo next to the chosen renderings
- Package, each selection with its sample thumbnail, estimated bottle capacity
- Price, what's included, deposit (50% at signing), quote valid for 30 days, install time estimate
- A short note on Display vs. Climate Cellar, so the client knows what each protects
- **Change finishes:** the client can swap wood, rack finish, display and door from the active catalog; price and bottle capacity update live, and the seller is notified of each change
- **Accept** button, which moves the project to Accepted and notifies the seller
- English, Portuguese or Spanish, per the project's language setting

## Key data

| Record | Holds |
| --- | --- |
| Client | Name, contact, address, language |
| Project | Client, closet location, package, status, notes, library consent |
| Photo | Project, shot type, image |
| Measurements | Width, depth, height, door opening, low-side height |
| Selections | Chosen catalog items and layout per project |
| Quote | Line items, totals, price snapshot, version, sent and accepted dates |
| Rendering | Project, prompt used, model and settings, image, cost, favorite |
| Catalog item | Type, fields per catalog, images, render description, price |
| Settings | Markup, waste, minimums, rounding, deposit, render cap, prompt template |
| Reference image | Image, tags, real or concept, source project |
| User | Name, role |

## Not in v1

- **Cut list.** A laminate cut sheet and rack count from the measurements, for shop prep. Strong candidate for v2.
- **Public instant estimate.** The same pricing engine behind quote.closetcellar.com, so a homeowner gets a price range before the visit.
- Online deposit payment and e-signature
- Install scheduling and a job sheet for installers
- Inventory and supplier purchase orders
- CRM sync for leads and follow-ups
- 3D or augmented-reality preview

## Open questions

- [ ] Elevated floor: standard platform height, and its price per sq ft?
- [ ] When a client changes finishes on their link, does the new price apply at once, or after the seller approves?
- [ ] Do client-picked finishes trigger new renderings, and do those count toward the per-project maximum?
