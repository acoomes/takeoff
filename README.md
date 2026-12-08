# Takeoff

Takeoff is a scenario model of the AI development race. You run a frontier AI lab from 2012 onward: hire researchers, add compute, and split research between capability and alignment while rival labs and a state program advance. The question is not only who arrives first. Measured alignment is not always the true alignment, and once control is lost, alignment alone decides how things go.

Play it: https://ai-race-prototype.vercel.app

## Run locally

This is a static, no-build site. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Files

- `index.html`: the page, layout and styles.
- `sim.js`: the simulation model.
- `game.js`: the interface, controls and endings.
- Icons and `og.jpg`: favicons, touch icon and social preview image.
- `NOTES.md`: a version-by-version log of design and audit changes.
- `CRITIQUE.md`: notes from an earlier playtest pass.
