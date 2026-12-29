# Animesh D. Kulkarni | Engineering portfolio

This is a buildless, multi-page GitHub Pages site. The desktop page uses the uploaded `Inspection_Quadcopter_Full_Assembly.glb` with all 37 component groups. The résumé is the supplied PDF. On narrow screens, with reduced motion enabled, or if WebGL or its libraries are unavailable, the project cards provide the navigation.

## Preview locally

1. Extract the ZIP and open a terminal in the folder containing `index.html`.
2. Run `py -m http.server 8000` on Windows, or `python3 -m http.server 8000` on macOS or Linux.
3. Open http://localhost:8000/ in a browser. Use a desktop-sized window to see the hovering model, the separation across the five chapters, and the reassembly. Click either a highlighted component or its card.

Three.js and GSAP load from a CDN. The GLB, résumé, and fallback graphic are served from the site. Run the preview over HTTP so the browser can load the JavaScript modules and GLB.

## Publish to GitHub Pages

1. Open [animeshdk/animeshdk.github.io](https://github.com/animeshdk/animeshdk.github.io). Back up or branch the current version before changing the publishing branch.
2. Copy the contents of this folder to the publishing root. Put `index.html`, `.nojekyll`, `assets/`, `css/`, `js/`, and `projects/` beside one another at the root. If you use GitHub’s upload interface, confirm that `.nojekyll` is present after committing.
3. In **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/(root)` if that is the branch that holds the new files. Save the setting. [GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. After the Pages deployment succeeds, open [animeshdk.github.io](https://animeshdk.github.io/). Check the desktop animation, mobile case-study links, and résumé download.

## Folder structure

```text
.
├── .nojekyll
├── index.html
├── README.md
├── assets/
│   ├── ak.svg
│   ├── drone-outline.svg
│   ├── drone.glb
│   └── Resume_Animesh_Kulkarni.pdf
├── css/
│   ├── site.css
│   └── project-detail.css
├── js/
│   ├── main.js
│   ├── viewer.js
│   └── drone.js
└── projects/
    ├── chassis-topology.html
    ├── vibration-analysis.html
    ├── rotor-stress.html
    ├── composite-fem.html
    └── guided-wave.html
```

## Edit the portfolio

- Update project copy and galleries in `projects/*.html`. Each page has `EDIT` comments and placeholder blocks for approved project visuals.
- Update cards, skills, and publications in `index.html`. Update the optional display fonts and theme in `css/site.css`.
- Keep the CAD group names when replacing `assets/drone.glb`. The group-to-page mapping and explosion offsets are in `js/drone.js`. The loader frames the model after applying its exported CAD transform. A procedural assembly displays if the GLB fails to load.
- Replace the résumé with the filename used in `index.html` to keep the download link valid.
