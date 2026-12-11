# Design Notes: BBQ Food Truck (Demo Template)

**Source:** https://websitedemos.net/bbq-food-truck-04/?customize=template
**Platform:** WordPress + Elementor (page builder demo/template)
**Captured via:** Firecrawl scrape

## Overview
This is a single-page demo template for a BBQ food truck business, built on the
Elementor page builder and distributed through the ZipWP / WebsiteDemos
template customizer. All copy is Lorem Ipsum placeholder text, and all prices,
names and contact details are sample data meant to be replaced by a buyer.

## Page Sections (in order)
1. **Hero** — Headline "just grill it" with a short tagline and a large truck
   illustration/photo. Sets the tone: bold, casual, food-truck energy.
2. **Daily Specials** — A 3-item highlight strip, each with a product image,
   name and price (e.g. Grilled Pork Ribs – $35.50). Used to showcase hero
   menu items above the full menu.
3. **Menu** — A 6-item grid of dishes and drinks, each with image, name,
   short description and price. Mix of mains (steaks, ribs, burgers) and one
   beverage item for variety.
4. **Location & Schedule** — A repeating card list of tour stops (date range +
   borough + address + hours), covering roughly late October through early
   December. Communicates "we're mobile, here's where to find us."
5. **About** — A founder/owner bio block ("Hello, I'm John Oliver") with a
   portrait-style heading and supporting paragraph text.
6. **Contact** — Phone number, email, and a contact form (name/email/message
   fields) for booking or inquiries.
7. **Template Customizer Overlay** — Not part of the live site itself; this is
   the WebsiteDemos tooling layer offering:
   - 9 font-pairing presets (e.g. Fjalla One / Open Sans, Playfair Display /
     Source Sans Pro, Poppins / Lato, Montserrat / Lato, Rubik / Karla,
     Roboto Condensed / Roboto, Merriweather / Inter, Vollkorn / Open Sans,
     Open Sans / Work Sans)
   - "Try Other Colors" palette switcher
   - Buy Now / Try Now calls to action

## Visual & UX Patterns
- **Single-page scroll layout**, typical of Elementor food/restaurant templates:
  hero → offerings → menu → logistics → trust (about) → conversion (contact).
- **Image-led product cards**: every special and menu item pairs a photo with
  a name and price, no long descriptions — optimized for quick scanning.
- **Repeating card component** for the schedule section, reused across 9 tour
  stops — a good candidate for a CMS/dynamic data source in a real build.
- **Default typography options favor pairing a display/headline font (Fjalla
  One, Playfair Display, Poppins, Montserrat, Rubik, Merriweather, Vollkorn)
  with a clean sans body font (Open Sans, Source Sans Pro, Lato, Karla,
  Roboto, Inter, Work Sans)** — a classic heading/body contrast pattern.
- **Primary conversion actions**: "Buy Now" (template purchase) and a contact
  form (customer booking) — the latter is the actual end-user CTA once
  deployed as a live site.

## Content Inventory
| Section | Items |
|---|---|
| Daily Specials | 3 (Grilled Pork Ribs, Toast Burger & Fries, Porterhouse Steak) |
| Menu | 6 (Grilled Toast Burger, Porterhouse Steak, Baby Back Ribs, Grilled Spicy Chicken, New York Strip Steak, Refreshing Beverages) |
| Schedule stops | 9 (Oct 20 – Dec 7, across Brooklyn, The Bronx, Manhattan, Staten Island, Queens) |
| Contact channels | Phone, email, contact form |

## Notes for Reuse
- All text is placeholder; a real build would need actual copy, pricing,
  photography and a live schedule feed.
- The schedule section repeats identical address/hours ("20 Cooper Square,
  NY 10003", "09:00–18:00") for every stop — in the demo this is just
  filler, so real data would need distinct addresses/times per stop.
- Font pairing and color choices are configurable at build time via the
  template customizer, not hardcoded into the design.
