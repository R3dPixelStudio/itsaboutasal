# Architecture portfolio

A scroll-driven portfolio for an architect. React Three Fiber coordinates the camera, SVG drawing and HTML content so visitors can move through the work in one continuous scene.

## Inside the scene

- [App.jsx](src/App.jsx) coordinates the loading screen, responsive sizing and entry into the portfolio.
- [Home.jsx](src/utils/Home.jsx) combines Drei scroll controls, a camera rig and an HTML layer. The mobile branch skips the desktop MyWorksFinal component.
- [SvgDraw.jsx](src/utils/section1/SvgDraw.jsx) handles the drawing sequence. [CameraRig.jsx](src/utils/CameraRig.jsx) handles the viewpoint.

## What to try

Scroll forward through the opening drawing and back again. Compare desktop and phone layouts at the same point in the sequence. Check how the HTML stays aligned as the camera moves.

## Run locally

From the repository root with Node.js and npm installed, run

```sh
npm install
npm run dev
```

Open the URL Vite prints. Run `npm run build` for the production bundle.
