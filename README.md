# Splice

*Separate the BM from the I.*

Splice was built in a weekend at the AEC Hackathon in December 2016. It is a Unity viewer that keeps a
building's data (the "I" in BIM) apart from its geometry (the "BM"). The model and its element data were
exported separately, joined on element ID, and could be searched and browsed while walking through the
building in first person.

> Models are nice, but facilities just wants the data.
> — Steven Wolf, Target, 2010 AGC BIMForum

![Splice running: search results on the right, element details floating in the model](docs/screenshot.png)

**Try it in the browser: [aswartzell.github.io/splice](https://aswartzell.github.io/splice/)**

## Team

| Name | Firm (2016) |
| --- | --- |
| Francis Sebastian | Microsol Resources |
| Andrew Swartzell | Pickard Chilton |
| Pierce Reynoldson | Skanska USA |

## What it does

- **Walk** through the building with a first-person controller.
- **Search** element families by name. Each result shows the family and its level.
- **Inspect** an element: clicking a result lists its ID, category, family, type, level and comments.
- **Teleport** to the selected element and highlight it in the model.
- **Esc** toggles between the search UI (time paused) and walking.

The plan (slides 6–8 of the deck) was an open-standard pipeline: IFC to OBJ through IfcOpenShell, IFC to CSV
through the xBIM Toolkit, and editing in the viewer, published to the web. In the time available the team built
a Revit pipeline instead: Revit to FBX for geometry and the Revit API to a parameter file for data. Search,
details and teleporting worked. Editing and the web version did not get built (slide 10).

## Files

```
Assets/
  GameManager.cs         Esc toggles the search UI and pauses time
  UIManager.cs           Search, results list, details panel; FileReader parses the data file
  GeometryManager.cs     Finds an element by ID, highlights it and teleports the player to it
  Menu/                  UI prefabs: SearchResult, Details Pair, Edit Button
  Scenes/ModelViewer.unity
  Models/work.obj        The building, exported from IFC by IfcOpenShell (836 objects, 26 MB)
ProjectSettings/         Unity 5.5.0f3 project settings
Data/SpliceTester.txt    Element data exported from Revit (2,651 elements)
docs/
  Splice_v4.pdf          Presentation from the hackathon
  AEC_Hack_2016_Demo.mp4 Demo video (1 min 50 s)
  screenshot.png
web/                     Browser version (see below)
```

`Data/SpliceTester.txt` has one element per line as comma-separated `KEY:value` pairs:

```
ID:326750,CATEGORY:Structural Columns,FAMILY:W-Wide Flange-Column,TYPE:W8X10,LEVEL:Level 1,COMMENTS:
```

`GeometryManager` joins these IDs to the model's object names. Its active code reads IDs in square brackets
(`Name [326750]`), as the Revit FBX export names objects. A commented-out branch reads the IFC-to-OBJ names in
`work.obj` (`Family:Type:326750`).

`work.obj` holds 790 elements, and 709 of them are in the data file. The other 1,942 elements in the data
(including the curtain wall and rooftop units in the screenshot and video) came from a fuller FBX export of the
model that is not in the shared folder.

## Opening the project

The code is kept as it was written in 2016. To open it:

1. Use **Unity 5.5** (the project was saved with 5.5.0f3). The scene and prefabs are serialized in binary,
   so later versions may need to upgrade them.
2. Import Unity's **Standard Assets** (Characters, CrossPlatformInput, Effects, Utility) for the
   first-person controller.
3. Optionally import **Horizon Based Ambient Occlusion** from the Unity Asset Store. The viewer used it for
   ambient occlusion.
4. Make sure `Assets/Models/work.obj` is in the scene under the object that has `GeometryManager`, and switch
   `GeometryManager.Search` to its "IFC > OBJ" branch so it reads IDs from the OBJ names. Unity regenerates
   the model's materials when it imports the file.
5. Copy `Data/SpliceTester.txt` to `C:\SpliceDemo\SpliceTester.txt`. The path is hard-coded in `UIManager.cs`.

## Web version

`web/` is a browser port of the viewer, written in 2026 with [three.js](https://threejs.org). It loads
`Data/SpliceTester.txt` and the same model, converted to a 2.5 MB compressed glTF (`web/data/model.glb`).

- **Search** the data by family, type, category, level, ID or any field. Elements that are in the model are
  listed first.
- **Select** an element from the results or by clicking it in the model. It is highlighted in magenta, drawn
  through walls, and the camera flies to it. **X-ray** fades everything else.
- **Orbit** around the building, or **Walk** through it: click to look around, W A S D to move, Q / E down and
  up, Shift to go faster, Esc to stop.
- **Edit** an element's data. This was planned in 2016 but never built. Edits are saved in the browser, and
  **Export data** downloads the file in the original `SpliceTester.txt` format with the edits applied.
- **Link** to an element with `#id=<Revit ID>`, for example
  [`#id=434012`](https://aswartzell.github.io/splice/web/#id=434012) for an elevator.

GitHub Pages serves the repository from the `master` branch. `index.html` at the root redirects to `web/`.
The page needs a web server because it fetches its data (any static server works, e.g.
`python3 -m http.server` from the repository root, then open `http://localhost:8000/web/`).

To rebuild the model after changing `work.obj`:

```bash
cd web/tools && npm install && node obj_to_glb.mjs ../../Assets/Models/work.obj ../data/model.glb
```

`web/vendor/three.bundle.js` is three.js r187 with GLTFLoader, OrbitControls, PointerLockControls and the
meshopt decoder, bundled and minified with esbuild (MIT License).

## Not in this repository

These were in the team's shared folder but are left out of the repo:

- **The other model files:** `basic_sample.obj` (90 MB), the IFC and Revit files, and the materials Unity
  generated when importing the models.
- **Standard Assets** and **Horizon Based Ambient Occlusion**: third-party packages (Asset Store packages may not be
  redistributed in a public repository).
- **The Windows build** (`Splice.exe`) and Unity's generated `Library/`, `Temp/`, `obj/` and IDE project files.
- **The exporter experiments** (Controlled_IFC_Xport, OBJ_ConversionUsingIfcConvert).
