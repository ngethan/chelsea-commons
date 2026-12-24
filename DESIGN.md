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
open space do the arranging. The photographs supply the colour.

**What makes it look like us**

- White and black, with a few neutral greys. No cream, no tint. The one exception
  is the printed blue band on home.
- One typeface, Neue Montreal, almost always at regular weight.
- Photographs in groups, never one big picture.
- "Chelsea Commons" as plain, upright, regular-weight text. There is no logo mark.
- One band at most on a page, to change the pace: printed blue on home, black
  elsewhere.

## 2. The two rules that come first

**Regular weight everywhere.** Only the main headline of a page may be heavier
(500, through `PageTitle` or the home headline). The name in the top left, nav,
section headings, stats, buttons and labels are all 400. Make hierarchy with
size, space and grey, not with bold. Bold an author applies inside a post stays.

**The subject is all of us together.** Never use one large photo as the focus of
a page or a section. Show several photos at moderate, similar sizes: the ring on
home, the drifting strip on Who we are, the prints under "Past events". Photos keep
their natural color, and contrast comes from size and crop. If only
one photo is available, leave it out. Event galleries inside the event drawer
are the exception, because somebody has asked to see that event.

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
  button while it is touched, and "young, ambitious" in the home intro, whose
  other words are blue only while they arrive. Nowhere else.
- `destructive` is for errors. No other saturated colour appears in the
  interface, apart from the painted footer.
- `.dark` in the same file overrides all of this for the admin and sign-in.
  Changing a `:root` colour must not change those screens.

## 4. Type

Neue Montreal sets everything. Geist Mono is for code and small technical
fragments. Playfair Display is only for the admin shell and sign-in, and must
not come back to public pages.

- **Page title** (`src/components/PageTitle.tsx`): 500, very large, line height
  .94, tracking -.045em. One per page. The Events page shows none: its title is
  there for screen readers only.
- **Statement:** regular, `clamp(1.75rem, 3.6vw, 4.25rem)`, tracking -.03em, at
  most 27em wide. Says what the page is about in a sentence or two.
- **Home intro** (`src/components/Intro.tsx`): the same kind of sentence at up to
  9.4vw (14.4vw on phones), in staggered lines. Small place labels sit beside the
  city names.
- **Section heading:** regular, `text-4xl md:text-6xl`, tracking -.045em. On the
  Events page, where they lead, `text-5xl md:text-7xl`.
- **Body:** regular, 16 to 18px. Keep long text to about 65 to 75 characters.

Tighten tracking as type gets larger. Use sentence case. The small label above
the logo row is the only uppercase text.

When a class overrides the size of `PageTitle`, set its line height again:
Tailwind's merge drops `leading-*` when a later `text-[...]` is added.

## 5. Layout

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
  wherever a button says RSVP.
- **Past events** (`src/components/PastEvents.tsx`): white-bordered prints on flat
  blue paper, with two big abstract ink shapes torn off by the edges, one on a
  phone. Text and links always sit on clear blue, never on the ink. Prefer close,
  candid, mid-moment photos over posed groups. `scripts/print-band.py` draws the
  paper, the ink and the crops.
- **Other buttons:** black pills with white text. Text links are underlined.
- **PhotoOrbit** (home): photos circle the headline and open into a filmstrip on
  scroll. They are not clickable. It has a pause button.
  The photos glide in on one curve and settle into a slow drift. The ring has
  weight: moving the pointer pushes air at it. A slow move tilts it, a flick
  spins and opens it, and after a sudden stop the photos swing past and settle,
  the front ones most. A swipe or scroll does the same on a phone. Photos only
  ever move outward or along the ring, so none can cover the headline.
- **Home intro** (`src/components/Intro.tsx`): two photos open between its words,
  one a letterbox no taller than the type and one much larger. They show real
  people or New York, cropped tight, with straight edges. No objects, tilts or
  jokes. `scripts/intro-photos.py` cuts them and only makes their whites neutral.
- **PhotoStrip** (`src/components/PhotoStrip.tsx`): small, slightly tilted prints
  in a slow row. Used on Who we are and the 404 page.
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

**One scroll feel on home.** Everything tied to the page uses `glide` in
`src/lib/glide.ts`: it follows closely (0.11 seconds), has a top speed and never
passes its goal. We measured this on unveil.fr, where one eased number moves the
whole screen.

- With a mouse or trackpad, `usePageGlide` moves the page itself that way. Slow
  scrolling is one to one. The page tops out at 2,200 pixels a second and stops
  within half a second of the hand. It changes the real scroll position and only
  answers the wheel, so keys, links, find in page and the scroll bar are native.
- Phones and reduced motion keep native scrolling.
- The intro's lines, the logos and the rows of prints also travel sideways with
  the page, and back when it goes back.

**Steps are for type and ink.** Ten a second, each one a held pose, with nothing
sliding in between. The ring, the prints and the answer to a touch stay smooth:
stepped photos read as lag there.

- **Intro words:** each cuts in from the right in four positions, blue until the
  last. Straight along the line: no turning, scaling or bouncing.
- **Intro photos:** open in the same four steps, then cut to the next photo as the
  page scrolls, and hold when it stops.
- **Ink:** four drawings in a loop. The ones on the band stop after 4.4 seconds.

## 8. Don't

- Don't use one large photo as a focus, or bold anything but the page headline.
- Don't bring back cream, page grain, halftone photos or serif type on public pages.
- Don't italicise "Chelsea Commons".
- Don't name or show past residents. Describe them as groups of at least two
  people, with the stats.
- Don't use startup-landing or hacker-house looks: gradients, feature grids,
  neon on dark, monospace as decoration.
- Don't publish a photo with its location data. Strip the metadata first.
