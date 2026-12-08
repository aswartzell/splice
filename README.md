# Splice

*Separate the BM from the I.*

Splice was built in a weekend at the AEC Hackathon in December 2016. It is a Unity viewer that keeps a
building's data (the "I" in BIM) apart from its geometry (the "BM"). The model and its element data were
exported separately, joined on element ID, and could be searched and browsed while walking through the
building in first person.

> Models are nice, but facilities just wants the data.
> — Steven Wolf, Target, 2010 AGC BIMForum

![Splice running: search results on the right, element details floating in the model](docs/screenshot.png)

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
ProjectSettings/         Unity 5.5.0f3 project settings
Data/SpliceTester.txt    Element data exported from Revit (2,651 elements)
docs/
  Splice_v4.pdf          Presentation from the hackathon
  AEC_Hack_2016_Demo.mp4 Demo video (1 min 50 s)
  screenshot.png
```

`Data/SpliceTester.txt` has one element per line as comma-separated `KEY:value` pairs:

```
ID:326750,CATEGORY:Structural Columns,FAMILY:W-Wide Flange-Column,TYPE:W8X10,LEVEL:Level 1,COMMENTS:
```

`GeometryManager` matches these IDs to mesh names containing the element ID in square brackets
(`Name [326750]`), which is how the Revit FBX export names its objects.

## Opening the project

The code is kept as it was written in 2016. To open it:

1. Use **Unity 5.5** (the project was saved with 5.5.0f3). The scene and prefabs are serialized in binary,
   so later versions may need to upgrade them.
2. Import Unity's **Standard Assets** (Characters, CrossPlatformInput, Effects, Utility) for the
   first-person controller.
3. Optionally import **Horizon Based Ambient Occlusion** from the Unity Asset Store. The viewer used it for
   ambient occlusion.
4. Put a building model in the scene under the object that has `GeometryManager`. Mesh names must include
   the Revit element ID in square brackets.
5. Copy `Data/SpliceTester.txt` to `C:\SpliceDemo\SpliceTester.txt`. The path is hard-coded in `UIManager.cs`.

## Not in this repository

These were in the team's shared folder but are left out of the repo:

- **The building model** (`work.obj` 26 MB, `basic_sample.obj` 90 MB, IFC and Revit files, and the
  import-generated materials). They are large and they are sample models whose terms of use are unknown.
- **Standard Assets** and **Horizon Based Ambient Occlusion**: third-party packages (Asset Store packages may not be
  redistributed in a public repository).
- **The Windows build** (`Splice.exe`) and Unity's generated `Library/`, `Temp/`, `obj/` and IDE project files.
- **The exporter experiments** (Controlled_IFC_Xport, OBJ_ConversionUsingIfcConvert).
