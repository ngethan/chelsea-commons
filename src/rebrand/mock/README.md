# Dark mode mockup

The home page at night, at `/rebrand/mock/dark`. It is parked: don't merge this
branch as it is. The mockup uses copies of the live components, so the live
pages don't change. Build the real version into the components themselves.

## Still to do

- A darker blue in dark mode. The Past events section and the button's hover
  still use the light page's `#0652de`.
- Night versions of the Who we are city (`street`) and the Events city (`harbor`).
- The opening on dark. Its cover and the corners of its photos are white
  (`rebrand.css`, `opening/cycle.ts`).
- How people get it, still undecided: follow the device's setting plus a
  Light / Dark switch, or a switch only. Following the device means anyone whose
  device is dark sees the night page first. Neither may flash white on load.
- A check on real phones and in browsers other than Chrome.

## What to keep

- The page is `#161616`, and so is the paintings' bare paper, to the pixel.
- The city still goes up in the live site's blue, with the same timing.
- Dark photos in the ring are not edited. They get a hairline of light.
- Logos are inverted, except Google and Menlo Ventures, which are plain white.

## The paintings

`public/mock-dark` holds the night city and footer. They are our own daytime
paintings, repainted by an image model. `scripts/dark-mode` has the prompts
(`paint.sh`) and the steps that line the results up with the daytime paintings and
cut them out (`city.py`, `footer.py`; they need Pillow and NumPy). Each file says
what order to run them in. They work in `.context/dark-mode`, which isn't committed,
and painting again gives a different picture.
