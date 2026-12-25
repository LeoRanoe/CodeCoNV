# CODECO Supervisie visual direction

CODECO Supervisie serves site supervisors working on phones and tablets in Suriname daylight, often one-handed, and office staff working on laptops. The output is formal records and signed reports. Its visual model is a site document: drawing title blocks, registers, inspection forms, tabular figures, prominent record codes, and compact lists.

## Visual rules

- Structure comes from alignment and space. A line has two jobs: it separates the rows of a list, or it outlines a field or button (owner, 24-12-2026: too many lines). A white panel on the canvas has no frame, a title has no rule under it, and figures side by side have no line between them. With "more contrast" switched on in the device the panel edges return. Use white paper on one light canvas and a nine-step blue-grey ink ramp, the calm of the first version of the app. Fields and buttons keep the 3:1 outline (`--ink-500`). Avoid decorative cards, tints, and shadows.
- CODECO signal orange (`#f07400`) marks the one primary action in a view and its current selection. Green (`#177960`) is also the tick of every checkbox and the colour of what is done. Red, amber, green, and blue otherwise convey record state only. Modules have no assigned colour.
- The whole shell is light (client, 01-11-2026: a dark sidebar is hard to read in the sun). The sidebar is white without an edge line, the logo stands on it without a plate, the current page is a pale orange row with an orange bar, and the project picker is one compact row. The phone header is light as well. Green carries what is done, saved and recorded: ticks, progress bars, the saved state, the "Supervision" label under the logo and the user's avatar. These roles are stated in `app/styles/final-pass.css` (loaded last) on top of `app/styles/brand.css`; shared surfaces and controls are finished in `app/styles/system.css`.
- Space: a page title row sits close to the top bar; short fields sit two to a row from a container width of 760 px and one per row below it, long fields, numbered sections, choice tiles, tick boxes and signature blocks keep one column, with space between sections (client mockups v6, 25-11-2026, which replace the one-column rule of 20-11-2026; every form starts with the read-only auto bar and the title); filters fold behind a button beside the search.
- The overview reads in order: project heading with date and day state, what needs attention (one sentence per row, each row opens its list), one strip of key figures, the charts, the status per subject, what was recorded today beside the priority list, then photos and site conditions.
- Hind is the app face at weights 400, 600, and 700 and sizes 12, 14, 16, 18, 22, and 28 px. Inputs are at least 16 px on phones. Counts, dates, and codes use tabular numerals. Geist Mono is reserved for codes and tokens; Jost is for the public site.
- Controls use a 6 px radius, surfaces 10 px. A status is a 6 px stamp with a border. One shadow is available for overlays. A surface never has both a border and a shadow.
- Motion indicates a state change and lasts 150–200 ms. Empty states use one sentence and the action that fills the state.

## Exclusions

No decorative gradients or blur, tinted icon squares, uppercase eyebrow headings, colour-coded modules, nested cards, fake empty-state tiles, invented numbers, ambient loops, or multiple primary buttons in one view. Image scrims for legibility are allowed.
