# Diagrams

The figures in the README and in `explanation/`, `reference/` and `how-to/`. Each diagram is two files: `<name>.html`, the source, and `<name>.svg`, the export the pages embed.

| diagram | used in |
|---|---|
| `pipeline-overview` | `README.md`, `explanation/pipeline-explainer.md` |
| `stage-a-depth-cleanup` | `explanation/pipeline-explainer.md` |
| `disparity-axis` | `explanation/pipeline-explainer.md` |
| `trajectory-sampling` | `explanation/pipeline-explainer.md` |
| `layered-bokeh` | `README.md`, `explanation/layered-bokeh.md` |
| `sequence-layout` | `README.md`, `reference/dataset-layout.md` |
| `stream-seeds` | `reference/loader.md` |
| `demo-runtime` | `reference/api.md` |
| `hf-dataset-layout` | `README.md`, `how-to/train-on-the-sequence-stream.md` |

## Style

The diagrams follow the demo page ([DESIGN.md](../../DESIGN.md)): paper `#fafafa`, ink `#171717`, Geist Sans for names and Geist Mono for labels. The accent, `#c2303f`, is a red close to the near end of the disparity colormap, and it marks the focal element of a diagram. Blue, `#2e5aa8`, marks HTTP requests and downloads, in `demo-runtime` and `hf-dataset-layout`.

## Change one

1. Edit the `<svg>` in the `.html` file. It is the source of truth, so never edit the `.svg` by hand.
2. Export it with the `diagram-design` skill's `export_svg.py --system-fonts`. GitHub does not load web fonts inside an image, so the export uses system fonts, and a label must still fit its box with them.
3. Keep every number and name on a diagram equal to the page it illustrates. A diagram that disagrees with its page is a bug in the diagram.
4. `layered-bokeh` also has a copy on the project page, `frontend/public/diagrams/layered-bokeh.svg`, with Geist subsets embedded and every label at least 11 pixels. Carry the change over to that copy too; `frontend/AGENTS.md` describes it.
