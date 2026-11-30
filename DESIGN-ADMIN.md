# The admin's design rules

`/admin` and `/sign-in` are one product and this is its system. `DESIGN.md`
is the public site's and does not apply here beyond the fonts. Where a rule
below can be enforced by a component, it is: the primitive has no prop for
the thing the rule forbids, so the rule holds the next time somebody adds a
screen without reading this file.

## Palette

- Dark, always. Berth's palette, transcribed in the `.dark` block of
  `src/styles.css`. `__root.tsx` puts `dark` on `<html>` for these routes
  and nowhere else. The cream tokens above it are the public site's.
- One accent (`--primary`, orange). It marks the primary button, the
  in-conversation status, and a semantic-search hit. Not focus, not borders,
  not the rail.
- **No red.** There is no destructive button, menu row, badge tone or status
  colour. Delete is an outline button with a trash icon; the confirm dialog
  behind it carries the weight. "Passed" and "revoked" are muted text. The
  `--destructive` token exists for error toasts and invalid fields only.
- Focus is a brighter neutral edge (`--input-focus`), never the accent.

## Shape

- Square in the page: buttons, inputs, selects and their lists, comboboxes,
  the search-or-filter box and its panel, tables, in-page cards, sheets,
  alert dialogs, toasts. Two small things carry a 3px radius: the checkbox,
  which also has no fill and a heavier, brighter edge than a field, because
  a 16px outline needs all three to read as a box on a row; and `Kbd`,
  because a key cap is a rounded thing.
- **Badges, chips and tabs are pills** (`rounded-full`), the way Ramp's are:
  they are labels that sit on a row, not controls that sit in the page. A
  filter chip is two-tone: icon and label on the pill, the value in a darker
  inner pill, a cross to clear.
- Rounded only when floating over the page from a rounded trigger: the ⌘K
  palette and the topbar search that opens it, dropdown and right-click
  menus, tooltips. Rail rows keep shadcn's small radius. Icon buttons and
  avatars are circles.
- Badges are berth's tones: a deep fill of the hue under a pale ink of it,
  no border. They appear in the ⌘K palette only. A table cell shows status
  as coloured text (`StatusText`, `Tinted`), never a chip.

## Layout

- Rail on the left (navigation only, XII wordmark, collapses to an icon
  strip where the wordmark gives way to the expand control on hover). Topbar
  across the content: centred search, account on the right. The page starts
  under both with 40px above a 32px title.
- Every list page is: `PageHead` (title, optional meta, actions, optional
  toolbar), `PageScroll` holding a `ListTable`, then `TableFoot`.
- A list's columns are one `Column<T>[]` (`components/admin/list.tsx`):
  head, starting width, breakpoint class, skeleton kind, sort accessor and
  cell, said once and read by `ListHead`, `ListSkeleton`, `ListRow` and
  `sortersOf`. Every table is drawn from one, paged or not. `SelectionBar` stands in for `TableFoot` while anything is
  ticked, with the count.
- Contacts, Organizations and Applications come a hundred rows at a time
  from the server, the next page as the reader nears the end, and the
  footer's counts are the server's for the search and filters in force.
  The head's box selects everybody those match, not only the rows loaded,
  and says so: "748 selected". Unticking a row takes it out; a new search
  or filter starts the selection again. Until the search has settled and
  the rows on screen are the new filter's, the head's box and the bar's
  actions are disabled. A list held whole (Writing) uses the same
  selection with the rows shown as the count, so it only ever acts on
  ticked rows shown.
- While a list loads, `RowsSkeleton` is handed the row's cells by kind
  (tick, person, text, mono, number, date, faces, pills), each with the
  real cell's responsive classes. It draws the shape at the height the
  real thing will take, so the table does not jump when the rows land.
- Skeletons take the shape of what they stand in for, not the page's
  squareness. A line of text or a heading is a rounded bar (`Skeleton`'s
  default), a face is a circle, a pill is a pill, a checkbox is a 16px box
  with the checkbox's own radius and edge. Only a skeleton for something
  square in the page (a field, a button) is square.
- A page under another page (a post under Writing) passes `crumbs` to
  `PageHead`: small muted links above the title with a chevron between,
  ending in the page being read as plain text (its slug or name). Drawers
  are not pages and get no crumbs. An organization is a page under
  Organizations (logo as `PageHead`'s `leading`, its fields, then its
  people in the shared list table), and its crumb carries the list's kind
  and search back.
- An event is a page under Events the way an organization is: its fields,
  then its guests in the shared list table, whose columns are exactly the
  exported sheet's, headers included. The Guests heading carries the
  exports, Publish and Add at its trailing edge. Guests reorder by
  dragging, the whole row the handle as in Experience; a row opens the
  contact drawer, and right-click removes it.
- Password fields are `FloatingPassword`: one eye at the trailing edge, and
  a form with two of them (new and confirm) runs both from one eye.
- Settings is one page with sections, and every section renders
  `SettingsHead`: the one title, the section's own control (Invite) as its
  action when it has one, and pills in the toolbar once the reader has more
  than one section to choose between. A member sees only Integrations, so
  no pills. Integrations carries its control on the row instead: one
  trailing column holding Connect or Disconnect, and no state column, since
  the button is the state.
- **Counts live in `TableFoot` and nowhere else.** Not in titles, not in
  tabs, not in section headings.
- The toolbar is `FilterBar`: a real text field that narrows the list as you
  type, with a panel under it for filters and chips beside it for what is
  applied. Search stays in the field; the panel never holds an input.
- Tables are full-bleed with ruled columns and a sticky header. The first
  cell carries the page gutter (32px) so the first column aligns with the
  title. Rows open on click and offer more on right-click (`RowMenu`).
- A table never hides a column to fit, except on a phone (under `md`).
  When the columns are wider than the page, the table scrolls sideways
  inside `PageScroll`, the header stays on top, and the first column (with
  the tick before it) stays pinned on the left, like a spreadsheet's names.
- A row is lit on its cells, not on the `<tr>`, so a pinned cell can be
  opaque and still lit: hover is `--hover-muted`, ticked (or open beside
  the list) is `--secondary`, and a ticked row under the pointer carries
  both, so it is brighter than either.
- A selection column (`data-tick`) is 48px (40 on a phone) with the 16px
  box centred, the same on every table. It is a control, not text, so it
  does not start on the gutter line the title does.
- Columns resize the way a spreadsheet's do. Every column is a
  `ColumnHead` with a width from `useColumnWidths`, the first one
  (`FillHead`, the name) included: 280px to start, never under 200, and
  72 for any other. Each column's right edge has a grip, which shows as a
  2px bar on hover. Dragging it changes that column's width and nothing
  else: the columns to its right keep their widths and move along, so the
  edge stays under the pointer, and the table grows or shrinks. When the
  columns add up to less than the page, an empty filler after the last
  one (`tr::after`) takes the spare room, carrying the row's rules and
  tints; no data column stretches. Double-click a grip (or Backspace on
  it) to put that column back; arrows nudge it. A drag or a double-click
  on a grip never sorts and never selects text. Widths are per table, per
  browser, and never on the server; widths saved under the old
  neighbour-trading model are dropped on first read.
- A cell that does not fit is cut with an ellipsis, never wrapped
  (`ListTable` sets this on every cell, and turns `flex-wrap` off inside
  one). A narrow column costs width, not row height. Hovering a cut cell
  shows the whole value as its title.
- Every head is the same 11px tracked caps label, sortable or not. Text
  heads and cells are left-aligned; number and date heads and cells are
  right-aligned (`text-right` on the column).
- A date or number column sorts on click: its `ColumnHead` takes
  `sort={sorting.on(key)}` from `sortControl` (a `Column` with `sort` gets
  this from `ListHead`), and the rows go through `sortRows`, or to the
  server on a paged list (`sortOf` over the list's keys in
  `src/lib/list-sorts.ts`, the column saying `sort: true`). First click is most first (newest, largest), the second is
  the other way, the third is the list's own order. A list whose own order
  is a column (Organizations, People most first) hands it to `sortControl`
  as the fallback, so every head cycles between its two directions. The whole head cell is
  the button (Enter and Space work too) and lights on hover; the label
  brightens and an arrow marks the column in force, on the side away from
  the column's alignment edge so the label never moves; the head carries
  `aria-sort`. The choice is in the URL as `sort`, beside the filters.
  Text columns do not sort; the search field is for finding a name.
- The active rail row is brighter text. Nothing else lights up.
- A face is as tall as the text beside it. `PersonAvatar` is `xs` or `sm`
  next to one line, `md` next to a table row's name with a line under it,
  `xl` next to a drawer head's title with its description. Never a small
  face pinned beside a two-line block.

## Copy

- No explanatory text. No page subtitles that explain the page, no sheet
  descriptions that explain the form, no keyboard hints, no "add one to get
  started". Empty states are two words. Titles and controls only.
- No arguing. A warning shows who, not why. The one exception is the
  duplicates sheet: each group names the signals that paired it ("Same
  LinkedIn · Same phone") in the muted line by "Not the same person",
  because a phone or a similar name is weak and the reader has to know
  which. Never a confidence or a "likely".
- Confirm dialogs keep their consequence sentence: that is a warning, not
  documentation.
- Toasts report outcomes in a few words. Errors get the server's message,
  from one place: the `MutationCache` in `src/router.tsx` toasts every failed
  mutation, and one that reports its failure another way says
  `meta: { toast: false }`. Dates print through `src/lib/format.ts`.

## Forms

- Every field is a floating-label field from `ui/floating-field`:
  `FloatingInput`, `FloatingTextarea`, `FloatingSelect` for a closed list,
  `FloatingCombobox` (searchable) for anything that grows, `FloatingDate`
  for a day. There is no stacked label primitive, on purpose.
- A day is `FloatingDate`, never a native date input: the field shows
  the day through `formatDay`, a cross at its trailing edge clears it,
  and it opens `Calendar` (`ui/calendar`, react-day-picker) in the
  field's popover. The value is a `YYYY-MM-DD` string read and written
  as the local calendar day (`dayOf`, `dateOfDay` in `src/lib/format.ts`),
  never through UTC. In the calendar, days are square cells, hover is
  `--hover-accent`, the chosen day is filled with the foreground, today
  is underlined, focus is the brighter neutral edge, and the month
  arrows are circle icon buttons. Picking a day closes it.
- 56px fields, 14px text, 16px gap, two columns in a drawer with notes
  spanning both.

## Drawers

- 720px sheet. Title 24px, 32px gutters, sections 40px apart under an
  11px caps heading. A section's control (an Add button) sits at the
  heading's trailing edge. An empty section is its heading row alone,
  control and all: no empty-state block under it.
- Footer is right-aligned: `[Delete] [Save]`. Delete is outline with a trash
  icon; Save is the primary button and is disabled until something changed.
- Closing with edits asks "Discard changes?" (`useUnsavedGuard`). Every
  drawer and every "new" sheet uses it.
- A drawer that edits a record holds its form in `useRecordDraft`: a
  refetch fills the fields nobody touched and keeps the ones being typed.
- One scrim at a time: an alert, a dialog or a second sheet raised from a
  drawer dims page and drawer together (the `sheet-overlay` rule in
  `styles.css`), and j and k do not step the record behind it.
- A drawer opened from a list steps through it: previous and next sit
  between Delete and Save (`StepButtons`), j and k do the same, and
  stepping with edits asks first. A contact opened from an organization's
  page is a history entry, so back closes it.
- The contact drawer reads like a profile: name with the LinkedIn mark
  beside it, "Title at Company" with the logo, the school, then how to
  reach them. Under the head, three groups split by a rule: Experience,
  Education and Applications; then Interactions, Links and History; then
  Details, the fields with Notes under them.
- The contact drawer has a full-screen control beside the close. It is
  `full` in the URL beside `contact`, so it survives a reload; stepping
  keeps it and closing drops it. Full screen centres the same content in
  a 720px column, and in two once the sheet itself is 1280px wide (a
  container query on the sheet, not the viewport): the profile and Details
  on the left, the house's sections on the right.
- Experience and Education reorder by dragging. With two or more entries
  the whole row is the handle, with a pointer cursor and no grip icon;
  space lifts it from the keyboard, arrows move it, Escape cancels. The
  row's buttons keep their clicks. The first entry is the person's current
  company or school.

## Controls

- Button default is 40px (`h-10`). `sm` 32, `xs` 28, `2xs` 24, `lg` 44.
  Icon sizes match. Page actions use the default; rows and toolbars use
  `sm` or `xs`.
- Menus and the palette are the only surfaces with a radius. Palette rows
  are `rounded-md` like rail rows; rows inside a field's popover are square.
- A check in a menu or picker sits at the trailing edge, after the label
  and any count. Nothing is indented to leave room for it: every row's
  label starts at the same edge whether or not it is chosen.

## Search

- ⌘K is hybrid: literal `ILIKE` first, then pgvector, from
  `src/server/search`. Results carry a similarity and the palette shows it.
- Every mutation re-embeds its own row through `reindexQuietly`, which never
  fails the save. `search.reindex` rebuilds the rest.
