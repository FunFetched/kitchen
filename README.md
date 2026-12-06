# Living + Kitchen walkthrough

A first-person, browser-based walkthrough of **LIVING 00** in the main house (left wing, not the ADU), modelled from
`kitchen.pdf`: sheet **A2.1** (floor plan, 1/4" = 1'-0") and sheet **A7.1** (interior elevations 1, 2 and 4, 1/2" = 1'-0").

Every drawer, door, roll-out, pull-out, dishwasher rack, the oven and the fridge open and close. You can swap each
cabinet's layout in place and decide what lives in every drawer and shelf. Your design is saved in the browser automatically.

## Run it

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # static site in dist/ (open with any static server, e.g. `pnpm preview`)
```

## Controls

| Action | Right-handed | Left-handed | Controller |
|---|---|---|---|
| Move | `W A S D` | `I J K L`, arrows or numpad `8 4 5 6` | Left stick |
| Look | Mouse | Mouse | Right stick |
| Open / close | `E`, `Space`, left-click | `U`, `Enter`, left-click | `A` or `RT` |
| Customize the cabinet you're looking at | `F`, right-click | `H`, right-click | `X` |
| Previous / next layout (in place) | `Q` / `R` | `O` / `Y` | `LB` / `RB` |
| Crouch (to see into low drawers) | `C`, `L-Ctrl` | `M`, `R-Ctrl` | `B` |
| Sprint (hold) | `L-Shift` | `R-Shift`, `;` | `LT` or `L3` |
| Help | `?`, `F1` | `?`, `F1` | `View` or `Y` |
| Menu | `Esc`, `P` | `Esc`, `P` | `Start` |

The left-handed keys mirror the right-handed ones (`E`↔`U`, `F`↔`H`, `Q`/`R`↔`O`/`Y`, `C`↔`M`). By default both
sets are active. The menu lets you pick one. It also has **UI size** (default 200%), **your height** (eye level is derived from it; default 5'7" → eyes at ~62½″), field of view (default 60°), mouse/stick sensitivity, invert-Y, a **southpaw**
stick swap, toggle/hold crouch, **time of day**, **sconces**, **track lights**, **shelf LEDs** and **can lights** on/off, render quality, the Bellmont cabinet specification (door style, finish, hardware, drawer boxes), teleports, undo, reset, and export/import.

Inside the customize panel: `Tab` switches between Layout and Contents, `Ctrl+Z` undoes, and `Esc` closes. On a
controller, the D-pad or left stick moves focus, `A` selects, `LB`/`RB` switch tabs, `Y` undoes and `B` closes.

## What's modelled (plan inches; X north from the south wall, Y west from the east wall)

Directions in this README are real compass directions. The code's names are a quarter turn off: the wall the code
calls `south` is the house's east wall (see the note at the top of `src/plan.ts`).

| Run | From the drawings |
|---|---|
| West | 2" filler, **K5** 30" tall pantry (doors with roll-outs behind), 36" fridge niche with **K6** above (fridge: Fisher & Paykel RF178WRNJX1, see below), **K3**/**K4** 30" three-drawer bases, three 14" fir shelves in a drywall niche, soffit at 7'-6" |
| South | Blind corner (shared with K11), 2⅞" filler, **K1** 27", 30" induction range with hood, **K2** 27", two 12" shelves each side of the hood |
| East | Blind corner, **K11** 18" door, **K10** 36" sink base centered on window 0a, holding an Elkay Crosstown undermount double-bowl sink with Aqua Divide, 24" Fisher & Paykel double DishDrawer (stainless), **K9** 13" (2" narrower than drawn, to give the trash can room), 8" shelves; a simplehuman CW1830 step can stands past the end of the run |
| Island | Owner-furnished (OFOI) and open underneath: a prep table with a quartz top (same as the counters) on fir legs, no cabinets |
| Finishes | Tongue-and-groove fir ceiling (boards running the length of the room), fir door casing, fir baseboards, fir stools and aprons on the living-room windows, fir shelves and island base; pale pastel-sage subway tile; muted oak floorboards running north–south |
| Room | 28'-6" × 15'-3", shed ceiling ~12'-5" → ~10'-6", windows 0a/0c/0f/0i/0l (awning + fixed + clerestory stacks), door 001 (full lite), door 000, 36"×90" opening to the hall, Supreme Novo 18 wood stove on its log-storage podium on a flush hearth, heat-pump head, round ∅56″ dining table, sectional, armchair; outside, a white-tailed buck in the yard, in view of window 0a over the sink, with apple trees in fruit on the east side and conifers elsewhere |

**Assumptions to check against your intent:**

- The **island** is OFOI and open, so it's modelled as a prep table. You can add an optional slatted lower shelf.
- The **2'-0" bay** between K10 and K9 is a Fisher & Paykel double DishDrawer: two stainless drawers, each with its own basket. It can also be swapped to any cabinet layout that fits.
- There's **no baseboard in the stove alcove**, because that area is noncombustible.
- The **wood stove** is a Supreme Novo 18 on its podium (18NVPD-01), an open-fronted steel box stacked with split
  firewood. Sizes are from the owner's manual: 23⅝″ wide, 19⅞″ deep and 39⅛″ tall overall (the stove is 23⅛″ on a
  16″ podium), with a 6″ flue collar on top and 8″ double-wall black stovepipe to the ceiling. It is centred on the
  hearth's width, as drawn, with its back 6″ off the wall. That is the listed clearance to a combustible wall with a
  double-wall connector; single-wall pipe would need 11½″, and 18″ to the stub wall at its side, which is only 15 3/16″
  away. The manual asks for floor protection 16″ in front of the stove (USA), but the drawn hearth (4'-6″ × 2'-10″)
  leaves about 8″, so it would need to be about 3'-6″ deep.
- The south/east **corner** behind the south run is a 25" dead space. K11's standard layouts leave it sealed. The corner layouts below reach into it.
- **K11** is hinged on the corner side, as drawn on elevation 4, so it opens about 83° and stops short of K1's drawer pulls.
- The **ceiling slope** and soffit are read off elevations 1 and 2. They are accurate to about an inch.
- The **range** is fixed (contents only). The **fridge** opens but isn't configurable.
- The **fridge** is a Fisher & Paykel RF178WRNJX1 (18.2 cu ft Series 7, bottom freezer with ice maker). It has one
  flat stainless door, hinged on the left (toward K5) using the conversion kit that comes with it, over a pull-out
  freezer drawer, with recessed handles where they meet.
  It is 31⅛″ wide, 67 15/16″ tall to the top of its housing, and 27 13/16″ deep with the doors, set 1 3/16″ off the
  wall (installation guide 432958C). Centred in the 36″ niche, it leaves 2 7/16″ each side and about 4″ under K6.
  Its doors stand about 3″ in front of the counters.
- The **sink** is an Elkay Crosstown ECTRUAQ31169TWC: an 18-gauge stainless undermount workstation sink, 31½″ × 18½″
  × 9″, for a 36″ minimum base. It has two equal 14 5/16″ bowls with the low Aqua Divide between them, which is about 5″
  tall, so it sits 4″ below the rim. It also has a ½″ ledge along the front and back for its board, colander and
  drying rack (not modelled), and a 3½″ drain at the back of each bowl, joined below into one trap. Its 30″ × 17″
  opening is the counter cutout. K10 has rails instead of a solid top, so the basin shows.
- The **trash can** (simplehuman CW1830) is modelled at 19½″ wide × 10″ deep × 26″ tall, as measured. Retail listings
  give 12 13/16″ deep. Its back is against the end of the run, with the pedal facing along the wall toward window
  0c–0f. K9 is 2″ narrower than drawn, so the run ends at 116¾″ and the window opening is 12¼″ away. The can's 10″
  depth leaves 2″ clear in front of it. Its side is 2¼″ off the wall, to clear
  the window's stool (2″ proud of the wall at 18″).

## Sharing a design

Use **Menu → Copy share link**. The link holds your layouts, contents, set-aside items and cabinet specification (door style, finish, hardware, drawer boxes). It is
compressed into the part of the URL after `#`, which is never sent to a server. A fully stocked kitchen comes to
about 1,100 characters.

Opening the link loads that design, and you can undo it from the message that appears. Personal settings (height,
field of view, controls, UI size) aren't included. Your friend needs the app hosted somewhere they can reach:
`pnpm build` produces a static `dist/` folder that works on GitHub Pages, Netlify, or any static file host.
**Export / Import design** still works for sending a file instead.

## Cabinets: Bellmont 1600 Series

The cabinets are Bellmont's **1600 Series**: frameless, with full-overlay doors and drawer fronts, and soft-close,
full-extension drawers and roll-outs rated for 75 lb. Set the specification in **Menu → Cabinets · Bellmont 1600
Series**. It applies to every cabinet and is saved with your settings and in share links.

- **Door style:** all 30 styles in the 1600 catalog, grouped by profile and modelled with their real drawer front,
  either slab or 5-piece:
  - Slab: Metro, Madrid, Paris, Veer, Terra, Firma, Porta, Modena, Verona.
  - Shaker: Intro, Retro, Invoke, Evoke, Silas, Elias, Index, Griffin.
  - Slim shaker: Matisse, Icon, Tivoli.
  - Bevelled: Bevel, Axiom, Lineage, Studio.
  - Raised panel: Valley, Whitney, Colony, Mckinley, Society, Crest.
- **Finish:** every 1600 finish, in these families:
  - Paint (23 colours) and paint with glaze.
  - Solid colour stains (red oak only).
  - Alder, cherry, red oak, rift white oak and maple, each with and without glaze where offered.
  - High-gloss and super-matte laminates (Porta).
  - Textured laminates (Legno, Maestro Legno).
  - Soft-touch laminate (Velluto).

  Laminates only come on slab doors, so the menu won't pair them with framed styles. Glazes settle into the door
  profile. Swatch colours were sampled from the catalog images, so check real samples before ordering.
- **Hardware:** bar pulls, edge pulls, knobs, cup pulls with knobs, or push-to-open, in matte black, oil-rubbed
  bronze, brushed nickel, stainless or satin brass. Bellmont's catalog doesn't include pulls, so these are generic.
- **Drawer boxes:** wood, or metal-sided (LEGRA). This applies to drawers and roll-outs.

Rail widths aren't published, so they are typical values read off the door photos. The two 1600 accessories for wall
cabinets, the **Pull-Down Shelf** and the **Wall Corner Lazy Susan**, have nowhere to go in this plan. The only wall
cabinet is K6, which is 12″ tall over the fridge.

## Cabinet layouts

The layouts available depend on the cabinet type, its width and the plumbing. Layouts that use a Bellmont accessory
are tagged with it in the picker.

- **Base:**
  - 3 drawers, 4 drawers, 2 deep drawers.
  - Drawer + peg drawer (*Pegboard Dish Storage*, ≥18").
  - Drawer + door.
  - Drawer + door with roll-out drawers, or full-height door with roll-out drawers (*Roll-Out Drawers*).
  - Full-height door.
  - Drawer + wood tray dividers (*Base Cookie Sheet Organizer*, ≤24").
  - Drawer + waste & recycle pull-out, or full-height waste & recycle pull-out (*Waste & Recycle Pull-Out*, 15–24").
  - Base pull-out (*Base Pull-Out*, ≤15").
  - **Base Pop-Up Mixer** (≥15"): open the door(s), then press open on the platform. It swings out past the
    counter's edge and rises to counter height with the stand mixer on it.
  - Open shelving.
- **K11, beside the blind corner:** every base layout that fits 18", plus five corner layouts that use the dead space:
  - **Door + shelf:** the box runs into the corner.
  - **Corner susan** (*Base Square Corner Susan Organizer*): two rotating tiers. Press open/close on it to spin it a quarter turn.
  - **Magic corner** (*Base Magic Corner*): the front baskets ride out on the door and swing aside, then the corner baskets slide out of the dead space.
  - **Pivot trays** (*Blind Corner Pivot Trays*): two D-shaped trays on a pivot post swing out through the open door, then slide forward into the aisle.
  - **Rev-A-Shelf Blind Corner Optimizer:** behind the ordinary door, the front baskets pull out and pivot aside in front of K10, then the rear baskets glide over from the corner and part way out. This is an aftermarket insert and isn't in Bellmont's accessory list.
- **Sink base:** false front + doors, tip-out tray + doors, or tip-out + doors with an under-sink pull-out (*Lavido Pull-Out*).
- **Dishwasher bay:** the F&P double DishDrawer, or any base layout that fits 24".
- **Tall pantry:** doors with roll-out pantry (*Adjustable Roll-Out Pantry*), doors with shelves, upper doors + 3 drawers, full-height doors, an appliance pantry, or a **Tall Pull-Out**. In K5's 30" opening the Tall Pull-Out is two 15" units side by side, each with six railed shelves.
- **Over-fridge:** doors, lift-up door, or an open cubby.
- **Island:** open table, or open table + lower shelf.

When you change a layout, items are re-homed where they fit. Items that don't fit are **set aside**. They come back
automatically when you pick a layout with room, and the Contents tab shows them.

## Countertops

Aim at any stretch of counter (or the island top) and press **Customize** to set appliances and other things out
on it. Each counter knows its clear height: under the open shelves (bottom of the board at 4'-4½") that's 16½″, so a
17″ blender won't go back there; where nothing is overhead it's 30″.

| Counter | Where | Clear |
|---|---|---|
| CT-N | west run, over K3/K4 | 16½″ (14″ fir shelves) |
| CT-W1 | south-run corner, left of the range | 16½″ |
| CT-W2 | right of the range | 16½″ |
| CT-S1 | left of the sink, over K11 (up to the window jamb) | 30″ |
| CT-S2 | right of the sink, over the DishDrawer | 30″ |
| CT-S3 | end of the east run, over K9 | 16½″ (8″ shelves) |
| ISL | island tabletop | 30″ |

The 3–6″ strips each side of the sink, under window 0a's sill, are left out. Counters start clear, and
**Stock everything** leaves them that way, but **Fill typical** on a counter sets out a few everyday appliances.

## Contents

The catalog has about 100 items in 12 categories: pots & pans, bakeware & prep, knives & flatware, cooking tools,
spices & oils, dishes & glassware, food storage, pantry food, small appliances, cleaning & waste, linens, and books & décor.

Every storage space knows its **kind** (drawer, cabinet shelf, roll-out, under-sink, tip-out tray, waste pull-out,
pull-out rack, tray divider, open shelf, dishwasher rack, countertop) and its **clear width, depth and height**. The catalog shows
only items that belong in that kind of space, and explains why the rest can't go in. For example: *"Too tall — needs
14″, 10¼″ clear"* or *"No room left"*. Items are packed in real inches, so what you see is what would actually fit.
Use **Fill typical** to stock a space with sensible defaults.

## Code map

- `src/plan.ts` — every dimension taken from the drawings (walls, openings, cabinet bays, furniture footprints).
- `src/cabinets/configs.ts` — layout definitions. Add a new layout here and it appears wherever it fits.
- `src/cabinets/bay.ts` — builds carcasses, fronts, drawers, doors, roll-outs, pull-outs, the dishwasher and the range, plus their compartments.
- `src/items/catalog.ts` — item definitions (size, allowed spaces, low-poly model). Add items here.
- `src/items/pack.ts` — fit checks and packing.
- `src/world/room.ts` — architecture, fixtures, fridge and furniture.
- `src/world/lighting.ts` — sun, sky, shadows, the captured room environment, tone mapping and render-quality levels.
- `src/world/deer.ts` — the low-poly deer outside the kitchen window.
- `src/world/appleTree.ts` — the low-poly apple trees in the east yard.
- `src/world/post.ts` — the Ultra quality render pipeline (ambient occlusion).
- `src/world/batcher.ts` — draws the scene through one batch per material (see Lighting and performance).
- `src/state.ts` — the default stocked kitchen and save/load.

## Lighting and performance

The sun follows **Time of day** in the menu (default 9:30 am). Its path is worked out for a mid-northern latitude on
an equinox: it rises in the east at 6:00, is highest in the south at noon (45°), and sets in the west at 18:00. In the
morning it comes through the east windows and around midday through the south glass door. The west wall has no
windows, so afternoons have no direct sun. Low sun is warmer and the sky turns golden. After dusk the sky goes dark,
the sconces light the room, and the exposure opens up as your eyes would. The room's bounce light and reflections are
re-captured when the slider settles. A soft overhead light, also shadowed, darkens
the floor and counters under tables, shelves and the island. The room is captured from inside into an environment map,
which provides bounce light and reflections. It is also re-captured when you change the finish. The four kitchen sconces are Steel Lighting Co.
Bel Air bowl domes on the 11″ straight arm (ST11): a ∅10″ hemispherical dome whose far edge is 15½″ from the wall, hung
from a level arm on a ∅4.25″ round backplate. The arm's elbow tops out 7¼″ above the rim. Outside is matte black;
inside is white, and it glows from the bulb while the sconces are on. Sizes are from the 2025 spec sheet. The rim is at
86″, so the bulb's tip clears the top-shelf contents. Two recessed track rails run the length of the room, 91″ apart (46″ and 137″ from the east wall, stopping 24″
short of the end walls), each with five heads aiming 3000K floods straight down. **Track lights**
in the menu turns them on or off. With them on, the night exposure opens up less, because the room is well lit.
The sun, the soft overhead light, the four sconces and the two can lights cast real shadows. The sconces' shadows fall
from the shelves and their contents onto the backsplash and counter; the cans' fall across the fir shelves. WebGL caps
how many textures a shader can read at once (16 on many GPUs), and each shadowed light needs one, so the ten track heads
can't all have their own. They all aim straight down, so part of their light goes through the shadowed overhead light,
which gives them shadows under the table, the island and the chairs. Because that light also reaches outdoors, the yard
is darkened at night to match. The shelf LEDs are area lights, which three.js can't shadow.
LED task strips (3000K) run under the lowest shelf on the range wall, each side of the hood, on the sink wall, and at the
coffee bar under the fir shelves beside the fridge. Each
is set in a slim aluminium channel 2″ back from the shelf's front edge and washes the backsplash and counter below.
**Shelf LEDs** in the menu switches them. Two small recessed can lights (2700K) in the soffit over the fir shelves
beside the fridge sit at the quarter points of the shelf run, 2″ in front of the shelves. They light the shelf fronts
and the counter below. **Can lights** in the menu switches them.
Tone mapping is Khronos PBR Neutral, so finishes keep their true colours.

Everything is drawn through one batch per material, including doors, drawers and items that move. A frame is about 32
draw calls however much is open or stocked: about 22k triangles with everything closed, 40k with everything open. The
meshes built by the code stay in the scene as invisible stand-ins, so animation and picking work on them as before.
Shadows are re-rendered only while something moves or changes.

*Render quality* in the menu:

- **Ultra:** everything High has, plus real shadows from all ten track heads, where the GPU allows a shader at least 24
  textures (about 22 are needed; WebGL only guarantees 16). Elsewhere the overhead approximation stays. Also
  ground-truth ambient occlusion (GTAO), which darkens corners, joints and the gaps under things the way indirect
  light really falls, whichever light it comes from, and 1024 px fixture shadow maps. It renders the scene's normals
  once more for the occlusion, about 80 draw calls a frame instead of about 40. Meant for a strong GPU.
- **High:** 4096 px sun shadows, pixel ratio up to 2.
- **Medium** (default): 2048 px sun shadows, pixel ratio up to 1.5.
- **Low:** no shadows, sconce lights, track lights, shelf LED light or can lights, pixel ratio 0.75. With the track lights and
  shelf LEDs off, this is about 40% less shading work than Medium.

Every light is evaluated for every pixel, so the lights are the expensive part. Sconce and can-light shadows add about
half again to the shading work. Shadow maps re-render only while something moves: a frame then draws about 330 times
instead of about 36. The ten track lights add
about 40% more shading work while they're on. The four shelf LED strips, as area lights, add about a third on top.
Switch them off when you don't need them.
