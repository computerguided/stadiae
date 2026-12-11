# Stadiæ — State Diagram Editor

A lightweight, zero-install graphical editor for [PlantUML](https://plantuml.com) state diagrams of functional components, running entirely in your browser.

**🚀 [Try it live](https://www.stadiae.com/stadiae.html)**

---

## What is it?

Stadiæ is a visual front-end for modelling **devices of communicating components**. You draw state machines, wire components to shared interfaces, declare the messages they exchange, and reference the handlers they depend on — all with point-and-click. The editor saves a compact JSON project file as the canonical model and renders the diagrams via PlantUML; PlantUML source can also be exported separately for hand-editing or feeding into your own toolchain.

It's built around the vocabulary engineers use when describing functional-component behaviour:

- **Components** with their own state machines: **states**, **choice-points**, **transitions**, plus per-component **state variables** (documentation of what each component holds), **constants** (named values referenced from action text), and **local functions** (reusable action snippets referenced from transition actions), and the usual **START**, **history**, and **ANY** pseudostates. A component can also carry an optional **multiplication** marker (e.g. `N`) that flags it as having multiple instances at runtime.
- **Handlers** — external collaborators (card readers, databases, printers, etc.) with **functions** they expose as a synchronous API.
- **Interfaces** carrying **messages** with typed parameters, shared across components.
- The **device diagram** tying it all together: components, handlers, interface wiring, and call dependencies.

A handful of built-in entities come with every model: the `Logical` interface (with its `Yes`/`No` messages, used for choice-point branching), the `Timer` interface (with `Timeout(timerId: TimerID)`), the `TimerHandler` (exposing `setTimeout(timeout: Time, timerId: TimerID)` and `cancelTimeout(timerId: TimerID)`), and the `Time` and `TimerID` types. These appear in the lists in muted italic to mark them as built-in, can't be edited or deleted, and don't show up in the device diagram — they're conceptually always available, the same way primitive operations are in a programming language. They're also stripped from saved files, so they don't bloat the JSON, and re-injected on load.

Per-component, every component carries two built-in local functions: `initialize` (the conventional slot for the component's startup logic, with user-editable *Steps*) and `resendLastReceivedMessage` (an FCM mechanism that re-injects the last received message at the head of the message queue, with fixed semantics — name, description, and body are all canonical, so the Steps panel hides when this row is selected). Both follow the same muted-italic / locked-from-rename-and-deletion convention as the device-wide built-ins. Saved files don't carry either built-in unless `initialize` has user-typed steps (in which case just `{name, steps}` round-trips); both are re-injected on load.

## Features

- **Multi-component devices.** Model any number of components in a single file. Switch between them with one click in the navigator tree; the canvas and the transitions table under it track the active component, which is marked with a chevron in the tree.
- **Device view.** One click on the `◇ Device` button flips the canvas from a state machine to a component-level diagram showing every component, handler, interface, and their wiring. The navigator and inspector stay as they are — they hold the shared vocabulary.
- **Live rendering.** Every edit instantly re-renders the diagram via PlantUML. The PlantUML engine is built into the file, so rendering needs no server and no internet access.
- **Navigator, diagram, inspector.** One searchable tree on the left holds everything in the file — Components (with their states, choice-points, variables, constants and local functions), Handlers (with their functions) and Interfaces (with their messages). The diagram takes the centre. The inspector on the right shows whatever is selected in full: a handler's functions or an interface's messages as signatures with their parameters inline, e.g. `rejectServer(serverId: uint)`, each with its untruncated description; select one to edit its parameters in place.
- **Click-to-select on the canvas.** States, choice-points, transition arrows, components, handlers, and all wiring lines are clickable directly on the rendered image. Selected elements highlight in red across both views.
- **Grouped transitions.** Multiple messages can share a single arrow for a cleaner diagram; each message row is individually selectable so you can edit or delete them one by one.
- **Transition action notes.** Document what each transition does in a free-text Action panel. Actions round-trip in the saved `.json` but stay out of the generated PlantUML to keep the diagram uncluttered.
- **State variables.** Per-component documentation of the data each component holds — name, type, description. Listed alongside States and Choice-points in the component view. Documentation-only: never reach the diagram, but appear as a dedicated section in the spec export.
- **Constants.** Per-component named values referenced by name from action text — e.g. *"Start the timer with the ADVERTISEMENT interval."* Three free-text fields (name, value, description); no type discipline so the value can be a number, string, hex literal, or any domain notation. Live in the same column as State variables, below them. Appear as their own section in the spec export.
- **Local functions.** Per-component reusable action snippets — name plus multi-line description/steps. Reference them by name from transition action text to avoid repeating common step sequences. Take no parameters (they access the component's state variables by closure) and don't reach the generated PlantUML. Appear as the final section of each component's chapter in the spec export, with multi-line descriptions preserved. Each component starts with two built-in entries — `initialize` (steps user-editable) and `resendLastReceivedMessage` (an FCM mechanism with fixed semantics) — both locked from rename/deletion.
- **Component multiplication.** An optional free-text marker on each component (typical values: `N`, `NUM`, `i`) flagging that several instances of the component exist at runtime. When set, the device diagram renders the component inside a wrapping rectangle labelled with the value (so `N` shows as `N`); when empty, the component renders plain. Every interface wired to a multiplied component is wrapped in the same rectangle, with its visible label suffixed `[]` to mark the multiplicity. Documentation-only beyond that visual: state machines, connections, and the spec export's tables are unchanged. Edited from the component's *Edit* dialog. An invariant is enforced: at most one multiplied component per interface — adding a connection that would violate it (or setting a multiplication that would create one) is refused with a clear message. Handlers do not have this field.
- **Type definitions.** Device-wide named definitions of domain types (`UserId`, `Timestamp`, `Currency`) with descriptions and free-text specifications. Defined under *Device → Type definitions...*. Auto-link to the type's definition wherever a parameter or state-variable type field exactly matches a type name. Appear as a dedicated chapter at the end of the spec export.
- **Cross-references in prose.** Wrap a name in backticks inside any free-text field (Device Specification, transition Actions, descriptions everywhere) to turn it into a hyperlink in the spec export. Bare references like `` `Idle` `` resolve in context; qualified references like `` `Card:Charge` `` or `` `Connection:ConnectReq:serverId` `` link to specific messages or parameters. Renames cascade automatically — change a name and references update everywhere. Hover any link in the rendered spec to see the target's description in a tooltip. **Live preview while editing:** in the Device Specification, transition Action, local-function Steps, and Description panels, references render in styled monospace (with hover tooltips) when the field loses focus, so you can verify your references resolve without opening the spec preview. Press `Esc` to leave the field quickly.
- **Markdown formatting in long-form fields.** The Device Specification, component and handler descriptions, transition Action notes, local-function Steps, and type-definition Specification fields honour a curated Markdown subset (headings, bullet/numbered lists, paragraphs, `**bold**`, `*italic*`) in both the live preview and the spec export. Backtick references work alongside, so a `**bold mention of `Idle`**` renders as bold text with a resolved link inside. Other description fields stay plain.
- **Descriptions everywhere.** Every component, handler, function, interface, message, state, and choice-point has an optional free-text description. A small accent-coloured dot indicates rows with a non-empty description.
- **Device specification textarea.** A free-text field for the device's overall description, used as the opening of the exported specification document.
- **Undo / redo** for every mutating action.
- **Save and open** `.json` project files. In Chromium browsers (Chrome, Edge, Opera, Brave) Open and Save work on the real file wherever you keep it — for example a git working copy — and `Ctrl+S` writes back in place; Firefox and Safari download a copy instead. **Export** to `.puml`, `.png`, a Markdown transitions table, or a full device specification as either an HTML or Word document.
- **Export full specification.** *File → Export Specification…* opens a preview of the spec rendered as a navigable HTML document — sticky sidebar TOC, every named entity hyperlinked, hover tooltips showing descriptions, embedded diagrams. Two download buttons in the modal: **Download HTML** for a self-contained single-file document (CSS inlined, diagrams inlined as SVG so they stay crisp at any zoom and their text remains searchable) and **Download .docx** for a native Word document with row-spanning tables and high-resolution diagram images. Both formats describe the entire device: title, device specification, device architecture diagram with component and handler summary tables, interfaces with messages and parameters, one chapter per component (with filtered context diagram, state diagram, states, choice-points, state variables, constants, transition table with actions, and local functions), one chapter per handler, and a Type definitions chapter at the end.
- **Built-in user manual** under Help — the full reference is one click away.
- **Single-file.** The entire application is one self-contained HTML file. No build step, no npm, no server. Open the file and it works.

## Quick start

1. Download or clone this repository.
2. Open `stadiae.html` in any modern browser.
3. That's it — start editing.

Alternatively, click the [live demo link](https://www.stadiae.com/stadiae.html) above.

> Stadiæ renders diagrams with the **PlantUML engine embedded in `stadiae.html`** (the official [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core) browser build), so editing, previews and exports all work offline and no diagram leaves your machine. The one remaining network dependency is the `.docx` specification export, which loads its document-building library (`docx`) from unpkg.com on first use per session.

## Optional: Claude Desktop integration

Stadiæ ships with an optional **MCP bridge** that connects the editor to [Claude Desktop](https://claude.ai/download). Once installed, Claude can read your current model, fetch the SVG of any diagram (the device view or any component's state machine), look up the schema and FCM design conventions, and apply edits you ask for in natural language — *"add a `Connecting` state to ServerConnector with a transition from `Idle` on `Connection:ConnectReq`"*, *"show me the device diagram"*, *"describe the responsibility of each handler"*, *"refactor this state machine to handle a transient connection drop"*. The bridge is a separate Node process; the editor itself remains a single self-contained HTML file with no external dependencies.

The bridge is **opt-in**. The editor works exactly as before whether or not the bridge is installed; nothing in the core editing experience changes.

For installation instructions, see [bridge-setup-linux.md](bridge-setup-linux.md).

## Usage at a glance

When you open Stadiæ you'll see:

- A **menu bar**: File / Component / Device / Help
- A **toolbar** with Save, Undo/Redo, Copy/Paste, Add Transition, Redirect, Add Connection
- A **navigator tree** on the left with a search box: the device, then Components, Handlers and Interfaces with everything they contain. Hover a row (or right-click it) for its `+` add, `✎` edit and `−` delete actions
- The **diagram canvas** in the centre showing the live render (a state machine in component view, or the device diagram in device view), with the `◇ Device` / component switch in a bar above it
- A **transition table** and **Action panel** under the diagram (component view only)
- An **inspector** on the right for whatever is selected: its description, and its functions, messages or states as full-width rows. With nothing selected in device view it shows the **Device Specification**

**A minimal workflow:**

1. Stadiæ opens with a blank single-component file. Click `◇ Device` to flip to device view.
2. Add a Component (`+` on the Components row of the tree).
3. Add an Interface (`+` on the Interfaces row), then Messages under it (`+` on the interface's row). Select a message in the inspector to give it its parameters.
4. Optionally add a Handler, and its Functions with parameters.
5. Wire the Component to the Interface by selecting both and clicking `Add Connection`.
6. Select a Component and click the `▸` button above the diagram (or `Open ▸` in the inspector) to drill into its state machine. Add states, choice-points, and transitions as usual.
7. Save as `.json`, or export as `.puml`, `.png`, Markdown, or a full Word specification document.

The **complete manual** is available inside the app under `Help → User Manual` — including the full selection rules, keyboard shortcuts, and a troubleshooting guide.

## Examples

Two worked examples ship with the repository:

- **WIND** — *Wireless Interactive Networked Display*. A hardware-oriented device with three components (`ServerConnector`, `DeviceStatusController`, `UiController`), five handlers (`WirelessTransceiver`, `PeripheralHandler`, `TouchDisplay`, `AudioHandler`, `ProximityDetector`), seven interfaces, nineteen messages, and six type definitions. Exercises the radio / peripheral / display / audio / proximity-sensor families of handler. [View the rendered specification](https://www.stadiae.com/examples/WIND.html) · [download the model](examples/WIND.json).
- **DCSC** — *Doors Controlling System Controller*. A control-flow-oriented device with three components (`Administrator`, `DeviceController`, `DoorController`), three handlers (`ConfigurationDatabase`, `BackendInterface`, `SensorHandler`), five interfaces, twenty-eight messages, and five type definitions. Exercises configuration storage, a backend integration, and per-door sensor management. [View the rendered specification](https://www.stadiae.com/examples/DCSC.html) · [download the model](examples/DCSC.json).

Open either file in Stadiæ to see the features in action; export it as `.docx` to see what the specification export produces on a populated device. The two examples are complementary — WIND covers the hardware-driver flavour of FCM modelling, DCSC the administrative / business-logic flavour.

## File format

Saved `.json` files use the `stadiae-v4` format and round-trip losslessly: every component, handler (with its functions), shared interface, message (with its parameters), wiring, call dependency, action note, and description is preserved. The generated PlantUML is always derivable from the JSON, but not vice versa — the JSON is the canonical storage format.

The format is forward-compatible within v4: optional fields are only written when they diverge from their defaults, so files that don't use a feature (e.g. no handlers) stay byte-minimal. Files saved under earlier formats (`stadiae-v1`, `stadiae-v2`, `stadiae-v3`) are no longer supported.

## Keyboard shortcuts

| Shortcut                 | Action           |
|--------------------------|------------------|
| `Ctrl+N`                 | New diagram      |
| `Ctrl+O`                 | Open             |
| `Ctrl+S`                 | Save             |
| `Ctrl+Z`                 | Undo             |
| `Ctrl+Y` / `Ctrl+Shift+Z`| Redo             |
| `Ctrl+C` / `Ctrl+V`      | Copy / paste selected states and choice-points |
| `Delete` / `Backspace`   | Delete selected  |
| `Enter`                  | Edit selected (when one editable item is selected) |
| `↑` `↓` `←` `→` in the tree | Move through the navigator tree, expand and collapse |
| `F2` / `Insert` / `Shift+F10` in the tree | Edit the focused row / add a child to it / open its menu |
| `Esc`                    | Close dialog, or leave a free-text panel (live preview takes over) |
| `← → ↑ ↓`                | Change direction (and length) of selected transition |

## Limitations

- **Diagrams are laid out with the browser's fonts**, so an exported `.puml` file rendered by another PlantUML tool can differ by a few pixels from what the canvas shows. The embedded engine outputs SVG; PNG exports are converted from the SVG in the browser.
- **Specification export needs unpkg.com on first use** to fetch the document-building library (~600KB, cached for the rest of the session).
- **No composite states** — Stadiæ covers flat state machines with choice-points and history. Nested/composite states are not supported by the current UI.
- **No multi-select on the canvas.** Clicks are single-toggle only; multi-select is available through the navigator tree, the inspector and the transition table.

## Contributing

Issues and pull requests are welcome. Since the whole tool is a single HTML file, changes are easy to review and easy to try out locally — just open `stadiae.html`.

For developers wanting to understand or extend the internals, see [design.md](design.md).

## License

Released under the [MIT License](LICENSE.txt). See the `LICENSE` file for details.

## Credits

Built as a GUI front-end for [PlantUML](https://plantuml.com). Diagram rendering uses the embedded [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core) engine (PlantUML compiled to JavaScript, with [Viz.js](https://github.com/mdaines/viz-js) for the Graphviz layout). To move to a newer engine version, run `node update_plantuml_engine.mjs`.

The optional Claude Desktop integration uses the [Model Context Protocol](https://modelcontextprotocol.io).
