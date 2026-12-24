---
name: Chelsea Commons
description: White, black and colour photographs for a New York and San Francisco builders' community
colors:
  background: "#ffffff"
  foreground: "#000000"
  surface: "#f3f3f3"
  hairline: "#dedede"
  muted-text: "#555555"
  ring: "#767676"
typography:
  display:
    fontFamily: "Neue Montreal, Helvetica Neue, sans-serif"
    fontWeight: 500
    fontSize: "clamp(3.25rem, 9.5vw, 9.5rem)"
    lineHeight: 0.94
    letterSpacing: "-0.045em"
  statement:
    fontFamily: "Neue Montreal, Helvetica Neue, sans-serif"
    fontWeight: 400
    fontSize: "clamp(1.75rem, 3.6vw, 4.25rem)"
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Neue Montreal, Helvetica Neue, sans-serif"
    fontWeight: 400
    fontSize: "2.25rem"
    letterSpacing: "-0.045em"
  body:
    fontFamily: "Neue Montreal, Helvetica Neue, sans-serif"
    fontWeight: 400
    fontSize: "1rem"
  mono:
    fontFamily: "Geist Mono, Menlo, monospace"
    fontWeight: 400
    fontSize: "0.875rem"
rounded:
  photo: "5px"
  pill: "9999px"
spacing:
  gutter-mobile: "16px"
  gutter-desktop: "40px"
components:
  button-primary:
    backgroundColor: "{colors.foreground}"
    textColor: "{colors.background}"
    rounded: "{rounded.pill}"
    typography: "{typography.body}"
---

# Design System: Chelsea Commons

This covers the public site. The admin and sign-in are a separate, dark system
described in `DESIGN-ADMIN.md`.

## 1. Overview

The landing page sets the style and every other public page follows it: a white
page, black type, and colour photographs of the community. Large, tight type and
open space do the arranging. The photographs supply the colour, and so does one
painted city.

**What makes it look like us**

- White and black, with a few neutral greys. No cream, no tint. The one exception
  is the printed blue band on home.
- One typeface, Neue Montreal, almost always at regular weight.
- Photographs in groups, never one big picture.
- A painted city whose rough brushed edge gives way to white paper and plain text.
- "Chelsea Commons" as plain, upright, regular-weight text. There is no logo mark.
- One band at most on a page, to change the pace: printed blue on home, black
  elsewhere.

## 2. The two rules that come first

**Regular weight everywhere.** Only the main headline of a page may be heavier
(500, through `PageTitle` or the home headline). The name in the top left, nav,
section headings, stats, buttons and labels are all 400. Make hierarchy with
size, space and grey, not with bold. Bold an author applies inside a post stays.

**The subject is all of us together.** Never use one large photo as the focus of
a page or a section. Show several photos at moderate sizes: the ring on home,
where sizes vary but none leads, the drifting strip on Who we are, the prints
beside "Past events". If only one photo is available, leave it out. Event
galleries inside the event drawer are the exception, because somebody has asked
to see that event.

## 3. Colour

The tokens live in `:root` in `src/styles.css`. Use the token classes, not hex
values.

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#ffffff` | Every page |
| `foreground` | `#000000` | Text, the RSVP button, black bands |
| `muted`, `secondary`, `accent` | `#f3f3f3` | Quiet fills and hover |
| `border`, `input` | `#dedede` | Hairlines and field strokes |
| `muted-foreground` | `#555555` | Supporting text |
| `ring` | `#767676` | Focus rings |

- The second half of a large statement may drop to `text-neutral-500`. That grey
  is for large text only.
- `#0652de` is printed ink: the band behind "Past events" on home, the RSVP
  button while it is touched, and the stamp that answers it. Nowhere else.
- `destructive` is for errors. No other saturated colour appears in the
  interface, apart from the paintings.
- `.dark` in the same file overrides all of this for the admin and sign-in.
  Changing a `:root` colour must not change those screens.

## 4. Type

Neue Montreal sets everything. Geist Mono is for code and small technical
fragments. Playfair Display is only for the admin shell and sign-in, and must
not come back to public pages.

- **Page title** (`src/components/PageTitle.tsx`): 500, very large, line height
  .94, tracking -.045em. One per page. The Events page shows none: its title is
  there for screen readers only.
- **Home headline** (`src/components/Headline.tsx`): 500, 64px on desktop and 46px
  on phones, smaller on short screens, with one line under it. It stays small so
  the photos lead. No effects on the words.
- **Statement:** regular, `clamp(1.75rem, 3.6vw, 4.25rem)`, tracking -.03em, at
  most 27em wide. Says what the page is about in a sentence or two.
- **Section heading:** regular, `text-4xl md:text-6xl`, tracking -.045em. On the
  Events page, where they lead, `text-5xl md:text-7xl`.
- **Body:** regular, 16 to 18px. Keep long text to about 65 to 75 characters.

Tighten tracking as type gets larger. Use sentence case. The small label above
the logo row is the only uppercase text.

When a class overrides the size of `PageTitle`, set its line height again:
Tailwind's merge drops `leading-*` when a later `text-[...]` is added.

## 5. Layout

Home runs: the ring with the headline, the larger community text, the painted
city directly under it, the logos, then Past events.

**One idea runs through the site:** Chelsea Commons is the events it has hosted.
Event lists put upcoming events first, soonest first, then past ones, most recent
first. The ring runs from the oldest event round to the latest. Photos carry no
dates: a date belongs to an event, in its text. Never show how many events there
have been. Some were in the daytime, so don't call them all nights.

- Page gutters are 16px on phones and 40px on desktop (`px-4 md:px-10`).
- Sections have a lot of vertical space, and are separated by it, a hairline
  (`border-t border-border`) or the band.
- Text aligns left. Only the home headline is centred, inside the ring.
- Nothing may scroll sideways at 320px.
- No shadows on page content. They are for things that float, such as the drawer.

## 6. Components

- **Navbar** (`src/components/Navbar.tsx`): the name on the left; "Who we are",
  "Events" and the RSVP button on the right. On phones the links move into a
  menu, a white sheet with large regular-weight links, behind a plain two-line
  control. Buttons stay in the bar: add them to `Actions`. The current page is
  underlined. Page titles match these labels.
- **RSVP** (`src/components/RsvpButton.tsx`): a rough block of black ink with the
  word centred in it, level with the other links. It turns blue the instant it is
  touched and fades back slowly. Hover and focus make the outline redraw itself for
  1.2 seconds; a press stamps it down and throws out a few small drops. Use it
  wherever a button says RSVP. On the blue band it turns
  white instead of blue.
- **Stamp** (`src/lib/stamp.ts`): RSVP answers a press by reading "You're next" in
  its own block of ink for a moment, blue, or white on the blue band. After the
  interest form link the same small block stands beside the words. It never covers
  a photo or other text. The form opens in its own tab straight away, and the ink
  waits for the visitor to come back. The link does the opening, so nothing here can
  hold it up.
- **Sound** (`src/lib/stamp-sound.ts`): one short, quiet knock, made in code. It
  answers RSVP, the interest form link and opening an event. Never on load, scroll
  or hover. The speaker in the nav, or in the phone menu, turns it off and is
  remembered.
- **Past events** (`src/components/PastEvents.tsx`): the latest four events in large
  type beside three photos, about one screen tall. On a phone it is three events,
  then one row of smaller photos. Each event has its date, who it was with, and what
  and where it was, using only what the Events page shows. "See all" leads there.
  When something is on the calendar, "Upcoming events" comes first, up to three with
  their RSVP, and only two past events follow, so the section stays short. When
  nothing is, that part isn't there. The visitor's own date decides. White-bordered
  prints on flat blue paper, with one abstract ink shape torn off by the top edge on
  a phone. Text and links always sit on clear blue, never on the ink. Prefer close,
  candid, mid-moment photos over posed groups, and don't let a description tie a
  photo to a listed event it isn't from. `PHOTOS` in the component says which are up.
  `scripts/print-band.py` draws the paper, the ink and the crops.
- **Other buttons:** black pills with white text. Text links are underlined.
- **PhotoOrbit** (home): photos circle the headline and open into a filmstrip on
  scroll. They are not clickable. It has a pause button.
  Photos keep their natural color; the contrast comes from size and crop. There are
  twelve, about one from each event, going round from the oldest to the latest,
  which starts in front. Fewer photos can be larger and closer to the words. Sizes
  and crops are in `heroPhotos.ts`. Those, the ring's width and height and the
  spacing were worked out together so that no photo touches another or the words at
  any point of the turn, so check a full turn after changing one.
  The photos glide in on one curve and settle into a slow drift. The ring
  moves as one solid object: no photo ever moves or sways on its own, and nothing
  springs back past where it rests. It ignores small and slow cursor movements,
  so crossing it on the way to RSVP doesn't disturb it. A fast sweep turns, leans
  and opens it a little, then fades out. A swipe or scroll is just as calm.
- **Opening** (`src/components/opening/`): just under 3 seconds, once per visit, on
  whichever of Home, Who we are or Events somebody lands on. Eleven photos switch
  around one fixed point, fast at first and slower with every cut, like a wheel
  coming to rest. Tall, wide and square take turns and grow toward the last one,
  which opens into the whole ring, and the page is seen through it. Cuts are
  hard, never fades, and every photo is drawn before the first cut. Any scroll,
  tap or key skips it. It never waits more than 1.1 seconds for photos: it uses
  the ones it has, or goes straight to the page with fewer than five. So do
  reduced motion and no JavaScript. A reload doesn't
  replay it. Open the address with `?intro` to see it again.
  The photos run from the oldest event to the latest. All their
  outlines together stay under the flashing-area limit for photosensitive
  people (21,824 square pixels) on every screen. A test checks it, so don't make
  them larger.
  `cycle.ts` holds the photos and pace, and `ring.ts` the part that opens, so
  another hero can take over from the last photo.
- **PhotoStrip** (`src/components/PhotoStrip.tsx`): small prints in a
  slow row, oldest event first. Used on Who we are.
- **Painting** (`src/components/Painting.tsx`): one city seen from many places.
  Midtown over the rooftops on home, a street of walk-ups on Who we are, the
  harbor on Events, San Francisco on the 404 page. The sky is always bare white
  paper, so a painting has no top edge, and its lower edge breaks off in dry brush.
  White space follows, then the page's text in plain type.
  On home the words sit in the painting's sky, so its skyline is low where they are
  and never comes near them.
  One to a page at most, besides the footer. Paintings and photos never overlap.
  New York leads. No people, large water towers or real homes, and nothing that
  looks like a storybook. New ones match the light and brushwork of these.
  `scripts/paintings.py` cuts them, with a separate crop for phones.
- **Logo row** (`src/components/LogoMarquee.tsx`, which holds the partner list):
  logos in greyscale at one height and 70% opacity, full colour on hover. Use the
  company's official file without changing its shapes.
- **Who the people were** (Who we are): one very large, regular-weight sentence
  naming groups in the first cohort, then a smaller one naming schools and
  companies, above the stats on the same black band. Three or four names each, all
  from the cohort's own profiles, and never one person's school beside their
  company.
- **Stats:** three to five large, regular-weight numbers on the black band, each
  with a plain label. Every number must be countable from our own data, and a
  comment in the code says how. No "10,000+" style counters.
- **Event tiles:** the cover image, then the name, date and place. Two columns on
  phones, three on desktop. A section with no events is not shown at all, and
  nothing says that it is empty.
- **Footer** (`src/components/TwoCoastsFooter.tsx`): shared by every public page.
  Its sky starts pure white, so the footer always sits on white.
- **Posts** (`src/styles/post-prose.css`): regular-weight headings. A private
  letter has no nav or footer.

`/build` keeps its own artwork, drawn in black and white, with the shared type
and nav.

## 7. Motion

Slow and continuous for photos and logos, brief for the interface. Everything
stands still under `prefers-reduced-motion`.

Movement tied to the page follows the scroll closely, has a top speed, and settles
in under a second. It never takes over scrolling. The photos beside
"Past events" don't move with it: they stay put, and on a phone people swipe the row.

Only drawn things step: the printed ink at ten a second, the paintings at twelve.
Photos, scrolling, text and the answer to a touch stay smooth: stepped photos read
as lag.

- **Paintings:** each goes up once in blue brush strokes when it is first reached,
  and turns to full colour as it scrolls into view. Then it is still. It never
  reacts to the pointer.
- **Ink:** four drawings in a loop. The one on the band stops after 4.4 seconds.

## 8. Don't

- Don't use one large photo as a focus, or bold anything but the page headline.
- Don't bring back cream, page grain, halftone photos or serif type on public pages.
- Don't italicise "Chelsea Commons".
- Don't name or show past residents. Describe them as groups of at least two
  people, with the stats.
- Don't use startup-landing or hacker-house looks: gradients, feature grids,
  neon on dark, monospace as decoration.
- Don't publish a photo with its location data. Strip the metadata first.
- Don't add a film look or contrast to a photo that is already film. The rooftop
  mixer, TQ Ventures and Builders Cup photos are instant-film scans and are only
  resized and cropped. Phone photos get one light pass of `scripts/film-look.py`.
