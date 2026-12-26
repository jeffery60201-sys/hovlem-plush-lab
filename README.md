# HOVLEM Plush Lab

[**Open the demo**](https://jeffery60201-sys.github.io/hovlem-plush-lab/) · [Download source ZIP](https://github.com/jeffery60201-sys/hovlem-plush-lab/archive/refs/heads/main.zip)

**v0.1.0** · [繁體中文](README.zh-TW.md) · [MIT license](LICENSE)

Turn a front view into a full-size test pattern for a gusseted plush. Check the outline, preview a rocking motion and compare the available space with a proposed drive unit before making a fabric sample.

## First test with Pip

Extract the source ZIP and open **index.html** in a modern browser. Keep its CSS and JavaScript files together. No installation, account, API key or internet connection is required for local use.

1. Start with **Pip**, the original sample drawing. Try a seam height of **300 mm**, a side depth of **60 mm**, a **9 mm** seam allowance and a **90 mm** turning gap.
2. Inspect the outline around the smallest features. Drag vertices to correct the shape or use **Trace by hand** to draw a new boundary. Avoid crossing lines or doubling back.
3. Choose **Save full-size SVG**. Print at actual size in a vector application, tiling across sheets if necessary. Disable fit-to-page. Measure the printed **50 mm** gauge before cutting.
4. Enter the drive unit dimensions and position the pivot. Enable **Show motor box**. At 60 mm depth, a 50 mm deep housing meets the depth check exactly, while a 51 mm housing fails it. The front-view check is separate.
5. Adjust the rocking angle and crank speed. Select **Record 6 s** and then **Download video** for a silent clip. Recording requires compatible canvas capture and MediaRecorder support. The preview still works without recording support.

## Use your own image

Choose one front-facing subject in a JPG, PNG or WebP. Leave a clear border and use a plain or transparent background. Photographs taken at an angle distort the silhouette.

The tracer estimates background color from the image edge and removes connected background pixels. On a solid backdrop, raise the threshold if background remains or lower it if fabric disappears. Transparency drives the mask when most border pixels are transparent. The largest connected silhouette is retained. If two objects compete, crop to one. Enclosed markings become part of the shape. Trace manually when a shadow or narrow gap changes the outline.

## Read the pattern

| Input | Range | Interpretation |
| --- | ---: | --- |
| Height | 100–900 mm | Vertical extent of the flat face's stitch line. Width follows the aspect ratio of the traced outline. |
| Depth | 20–300 mm | Side strip width between stitch lines |
| Seam allowance | 3–20 mm | Offset from stitching to the cut edge |
| Opening | 25–160 mm | Unstitched length along the front and the first side strip for turning and stuffing |

**A** is the front and **B** is its mirrored back. Cut one of each and one of every **C** strip. The strips' stitching lengths sum to the face perimeter. Short-end allowances extend beyond those lengths. Check the arrows against fabric grain and pile direction.

- **SVG** is the print master. Solid outlines show cuts, dashed lines show seams and orange marks the opening. Transfer the blue matching points to the fabric. Inspect deep inward curves where allowances can merge.
- **DXF** is an ASCII CAD reference in millimetres. It contains stitch paths, side-strip cuts, registration marks, opening, grain, labels and a scale gauge. **Front and back cut outlines are absent.** Use the SVG for those cuts. Verify units and scale after import.

Join strip ends at matching **J** codes to make a ring. Match the blue dots on both faces, including the **M** midpoint marks. Sew A to the upper strip edge and B to the lower edge. Keep the orange gap between A and C01 open. Turn through the gap, stuff and close by hand.

## What the motion estimate covers

The preview rotates a rigid silhouette about a fixed pivot. A crank pin driving a slotted rocker illustrates the movement. The cutaway is schematic. The angle is the peak displacement to either side and RPM describes the crank speed.

The fit check centers the drive rectangle on the pivot, allows **5 mm per side** and checks the swept outline with an extra allowance between sampled angles. Depth must be at least the housing depth plus **10 mm**. These are layout assumptions. A passing result does not establish space for wiring, fasteners, seams or stuffing. The preview does not model torque, loading, fabric stretch or deformation.

## Before tooling

One image cannot establish hidden surfaces, darts, separate limbs or internal supports. This version models two flat faces and a constant-width gusset. Stuffing can change the finished dimensions. Treat the exports as prototype material.

Sew a scrap-fabric sample, compare its stuffed dimensions with the target and check tight curves. Fit an inert mock housing with room for mounting and cables. Move the assembly by hand through its intended range and inspect for rubbing. Record changes and repeat with the intended fabric before committing to molds or production.

## Privacy and development

Images and geometry stay in the local browser. There is no automatic upload or project saving. Export before leaving. A recording can show the original artwork. Review it before sharing.

To test or rebuild the standalone version, run these commands from the repository root with a recent Node.js version. No third-party packages are needed.

```sh
node --test
node bundle.js
```

The build creates **dist/HOVLEM-Plush-Lab.html**. Open that single file locally. The core modules handle [tracing](contour.js), [pattern geometry](pattern.js) and [motion](motion.js).

Contributions are welcome in English or Traditional Chinese. Reproduce issues with Pip or your own synthetic outline, describe the expected dimensions and include browser details. Add a regression test for geometry changes and check both the source and standalone builds. Keep real client designs and confidential factory information out of issues and commits.
