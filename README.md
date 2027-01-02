# HOVLEM Plush Lab

[![Public health](https://github.com/jeffery60201-sys/hovlem-plush-lab/actions/workflows/public-health.yml/badge.svg?branch=main)](https://github.com/jeffery60201-sys/hovlem-plush-lab/actions/workflows/public-health.yml)

**Product development · International sourcing · Local-first web application**

[Factory demo](https://jeffery60201-sys.github.io/hovlem-plush-lab/?v=301#factory) · [Motion preview](https://jeffery60201-sys.github.io/hovlem-plush-lab/?v=301#motion) · [Download current source ZIP](https://github.com/jeffery60201-sys/hovlem-plush-lab/archive/refs/heads/main.zip) · [繁體中文](README.zh-TW.md) · [MIT](LICENSE)

**Can the lower-priced mechanism fit the toy, and does it make sense at this volume?** Use Maple, an original reindeer concept, to compare stock and custom drives. This independent portfolio simulation uses fictional pricing. It contains no employer project, customer order or purchasing record.

## Business problem

A lower unit price can hide extra inventory and tooling fees. A drive that looks attractive in a spreadsheet may also collide with the shell when the toy rocks. Product and sourcing teams need to check both before asking for a sample.

## Target users

Product developers specify movement and size. Sourcing staff compare quotes on a common basis. Sample makers receive the trial pattern and questions they need to resolve. Internal quotes stay with the reviewer.

## My contribution

I drew on my experience coordinating U.S. seasonal product development to define the sampling brief, quote comparison rules and handoff between the buyer and sample maker. I use AI-assisted development and test the calculations, user interactions and export boundaries with synthetic examples.

## Solution

A browser application turns a front view into a test pattern, previews movement and checks drive clearance. It produces an English and Traditional Chinese request for quotation (RFQ) and an internal comparison. A person must confirm the shortlist before downloading a review record. The app never sends an email or places an order.

## Workflow

1. **Define** the outer silhouette, seam dimensions, pivot and target motion.
2. **Check fit** across the swing and through the gusset depth. Ask the factory to verify wiring, fasteners and movement under load.
3. **Compare** minimum order quantities (MOQs), unit prices, sample fees and tooling. Check the cost crossover and excess units.
4. **Review** the proposed option. Export the internal review as JSON and the cost sheet as CSV separately from the supplier ZIP.

## System architecture

| Responsibility | Implementation |
| --- | --- |
| Local input and drawing | [Application](app.js) and [contour tracing](contour.js) use browser canvas and editable vertices. |
| Geometry and fit | [Pattern](pattern.js) creates the mirrored shell and strips. [Motion](motion.js) checks the housing envelope. |
| Decision support | [Sourcing](sourcing.js) computes quantities, fees and eligibility. [Factory](factory.js) handles review state and separates private and supplier exports. |
| Delivery | [Print tiling](tiles.js), [ZIP](pack.js) and [offline builder](bundle.js) run without an application server. |

## Interactive demo

Open [Factory](https://jeffery60201-sys.github.io/hovlem-plush-lab/?v=301#factory), select **English** and **Try sample prices**. These are illustrative USD inputs for the default Maple configuration.

| Quantity requested | Stock first order | Custom first order | Decision |
| ---: | ---: | ---: | --- |
| 600 | $2,570.00 | $5,150.00 | Check stock first. The custom MOQ adds 400 units. |
| 2,500 | $10,550.00 | $10,550.00 | Tie. The app withholds a recommendation. |
| 2,501 | $10,554.20 | $10,553.60 | Custom is $0.60 lower if both drives fit. |

At 600 units, click **Confirm shortlist**, then **Save internal JSON**. Change the quantity to 2,500. The previous review is invalidated. Set the gusset to 39 mm and both 30 mm housings fail the 10 mm clearance requirement. Restore 40 mm to meet the depth threshold and check planar clearance separately.

## Test results

**v0.3.1 · January 1, 2027** — Node.js 24.24.0 passed 53 of 53 tests, including fit boundaries, incomplete prices, the exact cost crossover, review invalidation and the separate supplier ZIP. The previous version passed its 50 automated checks, but selecting TWD before opening the demo mislabeled the illustrative USD prices. The updated demo uses USD, updates the inquiry and restores the selected currency on exit.

Chrome 159 passed the source workflow at 1,440 px and the single-file workflow in a simulated 390 px mobile viewport. Factory layout checks covered 320, 375, 390, 414, 768, 1,024 and 1,440 px. Checks included ZIP contents, JSON, CSV, Letter PDF, SVG, DXF, image import and language switching. These were local browser checks. Physical phones, Safari, print scale on paper and a manufactured sample remain unverified.

Run `node --test` for the built-in suite. For the optional [browser checks](browser-qa.cjs), run `node browser-qa.cjs` with Chrome, Playwright and JSZip available. The app itself has no package dependencies.

## Business impact

This example makes the $2,580 first-order difference and 400 extra units visible before a sample discussion. The price advantage reverses above 2,500 units under fixed-price assumptions. These are calculations on fictional inputs. No realized savings, revenue or time reduction have been measured.

## Limitations

A single image cannot recover hidden panels, physical tolerances or torque. Review state lasts only in the current tab and has no verified user identity. The review records a shortlist for discussion. A sample maker and responsible buyer must separately approve physical samples and tooling. Comparison excludes freight, duty, credit terms and holding costs.

## Next steps

Compare predicted and measured clearances with a physical mockup. Record discrepancies across fabric types, then decide whether to adjust the clearance assumptions. Test quote changes against anonymized, authorized examples before considering a team deployment.

---

# Operating guide

## [Factory kit and mechanism comparison](https://jeffery60201-sys.github.io/hovlem-plush-lab/?v=301#factory)

1. Finalize the motion and settings. Record a clip before opening **Factory** if the recipient should see the movement. Changing the design resets the recording.
2. Adjust the initial request of 600 units in USD. Ask for a stock mechanism drawing and a working sample before authorizing tooling.
3. Select A4 or US Letter and download the ZIP. It contains Chinese and English inquiries, a blank vendor response form, a cut list, tiled PDF, full-size SVG, stitch DXF and instructions. A preview of a built-in toy is included by default. The preview of your imported design and any recorded video are opt-in. The pattern contains your silhouette. Nothing is sent automatically.
4. Print the first page at **100%** without fitting. Check the 50 mm gauge. Follow row and column numbers. Trim through the crosses on one sheet, match the adjacent crosses and tape the 10 mm overlap. The tiled PDF is limited to 150 sheets. Use SVG for larger formats.
5. Compare quotes on the same basis in one currency. Total equals unit price × max(requested quantity, MOQ) + sample fee + tooling. Leave unknown values blank and enter zero only for waived fees. For a higher fixed cost offset by lower unit prices, the crossover is the ceiling of the difference in fees divided by unit savings, floored at both MOQs. This assumes constant prices and excludes freight, duties, credits and holding costs. Check dimensions separately.
6. The example quotes are fictional. Clear the example before entering actual costs. The app only recommends a candidate once both quotes are complete and checks the housing fit before comparing totals. The internal cost CSV is separate from the factory ZIP. Save it before closing.

## Meet Maple the reindeer

Extract the source ZIP and open **index.html** in a modern browser. Keep its CSS and JavaScript files together. No installation, account, API key or internet connection is required for local use.

1. Press **Try Me · 6 s** to hear *Juniper Lights*, an original Christmas instrumental. Maple nods, shakes two gold bells and lights up at the nose. Select **Product view** for a full-frame holiday scene, or compare the toy and drive side by side.
2. The browser synthesizes the 120 BPM arrangement of celesta, glockenspiel, plucked strings, bass and sleigh bells locally. Bell accents follow the crank speed. You can also choose a local audio file you have permission to use. The app plays the first six seconds once, or the entire clip once if shorter. Record with sound enabled to include that audio. Turn sound off for a silent clip. The app does not extract audio from YouTube.
3. Adjust the rocking angle and crank speed. Select **Record 6 s**, review the clip in the browser and choose **Download video**. Recording requires compatible canvas capture and MediaRecorder support. You can still preview the motion without recording.
4. Switch to **Pip** or load a front-view image. Both rock as a single rigid shape with optional sound and light effects. Maple has jointed arms and a nodding head. Santa retains his waving arms and moving jaw. The tool does not infer a skeleton or animate lips in an uploaded image.

## Check the shape with Pip

1. Select **Pip**. Try a seam height of **300 mm**, a side depth of **60 mm**, a **9 mm** seam allowance and a **90 mm** turning gap.
2. Inspect the outline around the smallest features. Drag vertices to correct the shape or use **Trace by hand** to draw a new boundary. Avoid crossing lines or doubling back.
3. Choose **Save full-size SVG**. Print at actual size in a vector application, tiling across sheets if necessary. Disable fit-to-page. Measure the printed **50 mm** gauge before cutting.
4. Enter the drive unit dimensions and position the pivot. Enable **Show motor box**. At 60 mm depth, a 50 mm deep housing meets the depth check exactly, while a 51 mm housing fails it. The front-view check is separate.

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

The fit calculation treats the outline as a rigid silhouette rotating about a fixed pivot, including when Maple and Santa move their arms. A crank pin driving a slotted rocker illustrates the movement. The cutaway is schematic. The angle is the peak displacement to either side and RPM describes the crank speed.

The fit check centers the drive rectangle on the pivot, allows **5 mm per side** and checks the swept outline with an extra allowance between sampled angles. Depth must be at least the housing depth plus **10 mm**. These are layout assumptions. A passing result does not establish space for wiring, fasteners, seams or stuffing. The preview does not model torque, loading, fabric stretch or deformation.

## Before tooling

One image cannot establish hidden surfaces, darts, separate limbs or internal supports. This version models two flat faces and a constant-width gusset. Stuffing can change the finished dimensions. The pattern is a silhouette mockup. A sample maker still needs to design moving limbs, mounting points and wire routes.

Sew a scrap-fabric sample, compare its stuffed dimensions with the target and check tight curves. Fit an inert mock housing with room for mounting and cables. Move the assembly by hand through its intended range and inspect for rubbing. Record changes and repeat with the intended fabric before committing to molds or production.

### Ask a factory for a first sample

Send the six-second clip, the target size and the housing dimensions. Ask for a low-cost sample using an existing drive and speaker before discussing custom tooling.

- Which stock mechanism can sway the body and lift both arms? Can you show its speed, travel and housing dimensions in a short video?
- Can one push button trigger the movement, lights and six-second audio together? What speaker and sound board fit inside the body?
- Can you quote one working sample with sway and sound, then price the head movement, bells, nose light and waving arms separately? Include sample lead time, recording fees and any new tooling.

## Privacy and development

Images, selected audio and geometry stay in the local browser. There is no automatic upload or project saving. Export before leaving. A recording can contain the original artwork and sound. Check permission to share both before sending a clip.

To test or rebuild the standalone version, run these commands from the repository root with a recent Node.js version. No third-party packages are needed.

```sh
node --test
node bundle.js
```

The build creates **dist/HOVLEM-Plush-Lab.html**. Open that single file locally. The core modules handle [tracing](contour.js), [pattern geometry](pattern.js) and [motion](motion.js).

The [Maple artwork](maple-art.js) was generated with OpenAI ImageGen. It is stored as an inline transparent PNG to support offline use. [Maple's renderer](maple.js) assembles four separate plush parts. Pattern tracing uses only the resting front view. The [original score](sound.js) needs no external recording or streaming service.

Contributions are welcome in English or Traditional Chinese. Reproduce issues with Pip or your own synthetic outline, describe the expected dimensions and include browser details. Add a regression test for geometry changes and check both the source and standalone builds. Keep real client designs and confidential factory information out of issues and commits.
