# Agent conventions

Project context lives in `PRODUCT.md` (audiences, purpose, principles),
`DESIGN.md` (the public site's design system) and `DESIGN-ADMIN.md` (the
admin's, which is a different product with different rules). This file is the short list of rules that are
easy to break by accident.

## Brand

- **Never italicize "Chelsea Commons."** The name is always set upright, in any
  medium: page copy, the navbar wordmark, email templates, decks, alt text. On
  the public site it is also regular weight, never bold.
- **Never write the house's street address.** Not in page copy, not in email
  footers, not in these docs. "Chelsea" or "New York" is as specific as it gets.

## Writing

- No em dashes. Use a comma, a colon, or two sentences.
- No marketing fluff or superlatives. The voice is human and direct; ambition
  is shown by what the community does, not claimed.

## Styling

- On public pages only a page's main headline is heavier than regular, and
  photos appear in groups at moderate sizes, never as one large focus. The
  reasons and the components for both are in `DESIGN.md`.
- Fonts are set by the `--font-*` tokens in `src/styles.css`. Change them there
  and nowhere else. `@theme inline` turns each into its `font-*` class, and
  `body` and `code` read the token too; hard-coding a stack anywhere silently
  overrides the token, which is exactly how the serif and the sans drifted
  apart before.
- `Memoir` is available as `.font-memoir`. It is a caps-only display face with
  no italic or bold cut, so lowercase input renders as capitals. Do not use it
  as body or default heading type.

## The admin

`/admin` is the private side: a contact list, the organizations people belong
to, the investor updates that have gone out, the guest lists for events, and
the settings, where the
roster of who can sign in lives. Sign-in is Google or email and password, and
either only admits an address that already has a live row in `invited_user`,
which is the whole of "signups are by invitation". Somebody on the roster
makes their own account at `/sign-in?mode=create`; Settings › Users copies
that link, because sign-in sends no mail (so no verification and no password
reset either).

- **Roles are on the invite, not the user.** `invited_user.role` is one of
  `ROLES` in `src/lib/roles.ts`: owner, admin, member, viewer. It is read
  from the roster on every request (`createTRPCContext`), so a change takes
  effect on the next click, never the next sign-in. Enforcement is three
  procedures and nothing else: `protectedProcedure` refuses a viewer's
  mutations by the procedure's type, `adminProcedure` (invite) admits owners
  and admins, and `ownerProcedure` (role, revoke, restore) admits owners. An
  admin may only invite members and viewers; `assignableRoles` is the one
  list of who may hand out what. A member is "everything that does not
  check". Nobody can revoke or re-role their own row, which is what keeps at
  least one owner in the house. Inviting an address that already has a live
  row is refused, by the unique index, so nobody on the roster is changed
  by an invite: an admin cannot turn an owner into a viewer that way. Migration 0007 made everybody already on the
  roster an admin and 0008 made the first owner.
- **Settings is the roster and each person's integrations.** `/admin/settings`
  redirects to Users for owners and admins and to Integrations for everybody
  else; the rail offers Settings to all. The tag registry and the search
  index have procedures (`tags.rename`, `tags.remove`, `search.reindex`) but
  no screen at the moment; the General section that held them was taken out
  and is in the history if it is wanted back.
- **Integrations are Google grants, one row per person per product**, in
  `integration`, and deliberately not in Better Auth's `account` row: a
  Google sign-in rewrites that row's tokens and scope, so a mailbox grant
  kept there would not survive the next sign-in. The flow is the app's own
  (`/api/integrations/<provider>/start` and `.../callback`, both behind the
  session), asking with `access_type=offline` and `prompt=consent` so a
  refresh token comes back every time. `INTEGRATIONS` in
  `src/server/integrations/google.ts` is the registry of products and the
  scopes each asks for; widening a list makes every existing row read
  "Reconnect" (`missingScopes`). `accessTokenFor(userId, provider)` is what
  anything reading on a person's behalf calls: it refreshes and writes back.
  Disconnect revokes at Google and deletes the row. Two products: Gmail,
  which nothing reads yet (the grant is the first half of touch sync), and
  Google Sheets, which asks for `drive.file` only (the files the app makes,
  nothing else in Drive) and is read by an event's Publish. Each product's
  callback URI (`<base>/api/integrations/<provider>/callback`) has to be
  registered in the Google Cloud console beside Better Auth's, per origin,
  and the project needs the Sheets and Drive APIs enabled and `drive.file`
  on its consent screen.
- **Events are guest lists that become a spreadsheet.** `event` (name,
  optional date and notes, and the spreadsheet's id and URL once published)
  and `event_guest` (event, contact, `position`; one row per person per
  event, gone with either; a merge moves it like an application). Nothing
  to do with the public site's Luma events. `/admin/events` lists them and
  `/admin/events/$id` is one: details, then the guests as the sheet's nine
  columns. Guests come from a search picker (`ContactPicker`, which the
  post's recipients use too) or the Contacts bar's Add to event, both
  through `events.addGuests` with the selection target. `guestRows`
  (`src/lib/guest-sheet.ts`) is the one place a guest becomes a row: name
  split at the first space, the first education entry, up to three work
  places in the drawer's order, the first work entry's title, and the
  answer to "Top 3 Professional Accomplishments..." on the latest
  application (`submitted_at`, then `created_at`), verbatim. The table,
  Download CSV, Copy for Sheets and Publish all read it; the CSV and the
  copy put an apostrophe before a cell starting `=`, `+`, `-` or `@` so a
  bullet is not read as a formula. Publish (`events.publish`) uses the
  signed-in person's own Sheets grant: the first time it makes a
  spreadsheet in their Drive and stores it on the event, after that it
  rewrites the same one, and a sheet that is deleted, in the bin or in
  somebody else's Drive answers `gone`, which offers a new one. No sharing
  is ever set. The requests are `src/server/integrations/sheets.ts`, with
  `fetch` passed in and tested with a stub.

- **Server calls are tRPC.** Routers live in `src/server/trpc/routers`, and
  `src/server/trpc/root.ts` is the one place every endpoint is visible.
  Everything is `protectedProcedure` or `adminProcedure` unless
  `procedures.test.ts` carries a written argument for why it is not, and that
  test fails the build otherwise.
- **The database is Drizzle.** Schema in `src/db/schema.ts`, migrations
  generated with `pnpm db:generate` and applied by hand with `pnpm db:migrate`.
  Never during a build: Vercel builds on every push, so a build-time migration
  would let a preview branch migrate production. The neon-http driver has no
  `db.transaction`, but `db.batch([...])` runs as one transaction: writes
  that must land together go in one batch (`contacts.merge`,
  `contacts.create`, `importPaste`, the import's chunk, `access.invite`);
  `runWrites` (`src/db/index.ts`) sends a list of them. No `sql` subquery inside a selected field: in a select
  with no join Drizzle drops the table names there, so the subquery compares
  its own columns. Join and group instead; `src/db/select-subqueries.test.ts`
  fails the build otherwise.
- **Tracked links.** `/u/<ref>` records a click and redirects to
  `/writing/<slug>`; a click that fails to record still redirects. Unknown,
  revoked and malformed refs all answer 404, so a dead link cannot be told
  apart from one that never existed. There is no open
  tracking and a letter is not emailed from here: you copy a link and write
  the message yourself. That is also why there is no `sent_at`: a post went out
  when its first link did, and the list folds that on read.
- **Which clicks count** is decided on read, in `src/lib/bots.ts`, never on
  write, and folded by its `foldClicks` wherever opens are counted. Every hit is stored with its user agent, including the obvious
  scanners, so the heuristic can be improved later without having thrown away
  what it was guessing from.
- **A contact needs a name or an email, not both.** Half the people worth
  remembering were met at a dinner and never gave an address, so `email`
  is nullable and the one-live-contact-per-address index only applies when
  there is one. `pocs` is who in the house holds the relationship, several
  allowed.
  The fields a contact takes are `contactFields` in
  `src/lib/contact-fields.ts`, with no defaults: a field a create leaves out
  gets its column default. An address is parsed by `emailAddress`
  (`src/lib/email.ts`), which trims before it checks. Who holds an address
  (as email or alternate, case aside, live rows only) is
  `src/server/contacts-by-address.ts`; match through it.
- **Who somebody is: an address, else a LinkedIn profile.** Two rows are
  one person when an email or alternate matches, or their LinkedIn key
  does. The key is `linkedinProfile` (`src/lib/linkedin.ts`): a profile URL
  in any spelling becomes `https://www.linkedin.com/in/<lowercased slug>`,
  and that is what `linkedin_url` stores (indexed); anything else stays as
  typed and matches nobody. The database holds both halves: one live
  contact per address (`one_contact_per_email`) and per profile key
  (`one_contact_per_linkedin`), and `rethrowIdentityTaken` turns either
  refusal into a sentence, so a create, an edit, a paste or a merge cannot
  make a second row for somebody. Where incoming rows are matched to people
  on file, `identify` decides (the import, once per chunk and again for a
  row a concurrent request inserted first): the address wins; the profile
  counts only when the address matches nobody, and then the address
  becomes an alternate; an address and a profile naming two people
  attaches by the address, leaves the profile where it is, and counts as a
  conflict in the import summary. The assistant's proposals check the same
  two halves before they are shown; `twins`, `findDuplicates` and `optOut`
  ask "same person" with `holdsAnyAddress` or `holdsLinkedin`. A shared
  phone or a similar name at the same company or university only ever
  feeds the duplicates sheet.
- **A phone is E.164 or it is unverified.** `readPhone` (`src/lib/phone.ts`,
  libphonenumber-js) is the one parser, for the contact schema, the import
  and the assistant's operations: ten digits, or eleven starting with 1,
  are American, anything else needs its country code, and what does not
  read is refused by a form (`PHONE_ERROR` under the field). `phone` holds
  only E.164 (a check constraint says so) and `formatPhone` shows it. The
  import keeps a phone that does not read in `phone_unverified`, shown
  marked, lists its row in the dry run, and imports the person anyway. The
  two are one pair, never both set (`contact_phone_pair`): `phonePatch` in
  `src/lib/phone.ts` is how an import or a merge fills it, and a phone
  typed into a form replaces both (`formPhone`). The drawer sends only the
  fields that changed, so an untouched phone keeps its unverified text.
- **Where somebody works and studied is `experience`.** One row per stint:
  `kind` (`work` or `education`), the organization or the typed text,
  `title`, `start_on` and `end_on` as `YYYY` or `YYYY-MM` (either may be
  absent; `partialDate` and `experienceFields` in `src/lib/experience.ts`
  are the one parser, for the router, the popover and the assistant), and
  the import's `program` and `cycle` when an import wrote it.
  Incoming, current and past are read from the dates (`experiencePhase`,
  `src/lib/experience.ts`), never stored. `contact.organization_id`,
  `company`, `title`, `university_id` and `university` are a pointer at the
  latest work and education entry, written only by the database: the
  `experience_pointer` trigger (and `organization_pointer`, for a rename)
  calls `contact_pointer_refresh`, ordered by `experience_recency` (migration
  0015). Never write those columns; write an entry
  (`experiences.add`/`update`/`remove`, the assistant's `add_experience`)
  and every list, count, filter and search document that reads them follows.
- **Students are contacts, split off by `segment`.** One row per person,
  always: a student who later joins a company or starts one keeps the same
  row and history. `contact.segment` (`src/lib/segment.ts`) is `network` or
  `student` and is the only coarse split; what else somebody is stays in
  tags, and `status` stays the pipeline. For a student the current company
  is the one they are going to and the title their role there. The Contacts
  page shows one segment at a time (`segment` in the URL, absent is the
  network), read from the server a page at a time (see the shared pieces).
  `application` is one form submission (program, cycle, `stage` from
  `src/lib/application.ts`, and `answers`, every question the form had that
  is not a contact field, as question and answer pairs in the form's
  order, since a jsonb object hands its keys back shortest first), unique
  per person per program per cycle. `campaign` and `campaign_recipient` are mass email: a
  recipient row is queued before anything sends, and the unique pair is
  what makes a resumed send skip whoever already got it.
  `unsubscribed_at` on the contact is the opt-out. A merge moves
  applications and recipient rows the way it moves links.
- **Applications come in from the spreadsheet, parsed in the browser.**
  Contacts › Students › Import takes a Google Form's responses as a CSV or
  cells pasted from Sheets. `src/lib/application-import.ts` parses them,
  maps headers to fields by alias (every other column is an answer under
  its own wording), and the person corrects the mapping before a Check.
  Check and Import send the same rows a hundred at a time to
  `applications.import`, the first with `dryRun`, so the summary is what
  the import then does. It is idempotent so a failed chunk can be sent
  again: a person is matched by `identify`, only their empty fields are
  filled, a new one is a student, the application is upserted on (person,
  program, cycle) and its stage is never written. The company and role are
  a work entry dated by the cycle (`cycleDates`: "Summer 2026" is June to
  August), unique per person, place, title, program and cycle
  (`one_experience_per_cycle`); a cell naming several companies makes the
  first incoming and the rest past and undated; a new cycle adds an entry
  and never writes over one (`decide` in `src/lib/import-plan.ts`, beside
  `entriesOf` and `addSummary`, which folds the chunks' summaries in the
  browser). `src/server/application-import.ts` plans a chunk and writes it:
  the new people first, then everything else in one `db.batch`, so a chunk
  lands whole or not at all and a resend converges. The browser keeps one
  LinkedIn profile under two addresses in one chunk (`chunkByPerson`). Each
  chunk embeds its own rows; the whole import is one activity line. Program and
  cycle are picked from the ones on file or typed new, and the server
  spells them the way they are already spelled (`canonicalLabels` in
  `src/server/applications.ts`, with `setStages`), so case and spacing
  never make a second cycle.
- **Companies and universities are organizations, resolved from text.**
  `organization.kind` is `company` or `university`; an experience entry
  points at one and keeps what was typed (`name`), which is all that shows
  when nothing resolved. `/admin/organizations/$id` is one organization's
  page: its record, and everybody with an entry there, one row per entry.
  Typed text becomes a record only through `resolveNames` and `saveNames`
  (`src/server/organization-names.ts`), cheapest first: a non-answer
  ("N/A") is nothing, `organizationKey` (`src/lib/organization-key.ts`:
  case, punctuation, spacing, legal suffixes) against names and `aliases`,
  then one batched call to a small OpenAI model (`src/server/classify-names.ts`,
  the model in one constant) for what is left. The model is sent
  organization strings and nothing else, never a person's name or address.
  It may say a string names several (each is an entry) or none
  (gibberish, a sentence: no record, the text stays as typed); when it
  cannot be reached (or `OPENAI_API_KEY` is unset) nothing is made and the
  import summary says how many were not checked. Every single-name spelling
  it answers is stored as an alias, so it is never asked twice.
  `resolveNames` gives a new name its id, and `saveNames` only returns the
  statements, which the caller sends in the batch that links people, so no
  record is made without the people it was made for. The callers are
  `applyPlan` (import), `linkEntries` (`contacts.create`, which files a
  string naming several as one entry each), `organizations.resolve` (the
  combobox and the assistant, which refuses a string naming several) and
  `applyTidy`; `organizations.create` returns the record already on file
  under the same key. `recordCreated` logs, indexes and fetches logos for
  whatever they made. The kind of entry each kind of organization takes is
  `ENTRY_KIND` and `KIND_OF_ENTRY` (`src/lib/organization-kind.ts`), and a
  record's kind never changes after it is made. Who is at an organization,
  for reindexing and its search document, is `peopleAt`
  (`src/server/experience.ts`): live people with any entry there, past or
  present. Organizations ›
  Tidy (admins) is the backfill: `planTidy` is the dry run, `applyTidy`
  does exactly that plan, one `db.batch` per group (merges move people and
  cannot be undone), then logos. A logo (`src/server/logos.ts`) is the
  domain's square app icon (apple-touch-icon, manifest, `rel=icon`, then
  Google's favicon service), at least 64px (32px when nothing larger is
  found), copied into storage under a hash of its bytes; every fetch
  refuses anything but a public https host, because the domain may have
  come from the model. The icon is then fitted to the dark surface and the
  result baked into the shown image (`src/server/logo-treatment.ts`, read
  from its border): a brand tile is kept; a coloured mark on white loses
  the white; a dark one-colour mark on white or cream becomes a charcoal
  tile with the mark in the ground's colour; parts too dark to read are
  lightened, hue kept; a badge (a solid shape holding a mark) is kept; a
  photo-like one gets `logo_style` `tile`, a light square behind it. The
  original is kept (`logo_original_url`), so a change to the treatment
  reruns from storage, not from the site; an original that can no longer
  be read is found again on the site (never for a curated one), and one
  kept anywhere else is copied into storage. Before any fetch, the logo comes
  from `src/data/curated-logos.json` when the organization is there: icons
  chosen by hand, already stored, keyed by kind and name and found by
  the name or an alias, so a fresh
  database gets them without fetching. An entry may carry only a domain,
  which fills a missing one before the icon is fetched from the site.
  `scripts/curate-logo.ts` adds one (`curateLogo` writes the entry,
  clears the row and fills it again); a domain given to it replaces a
  wrong one, and `-` for the image records the domain alone.
- **LinkedIn profiles are fetched, then ingested, as two steps.**
  `scripts/fetch-linkedin.ts` asks Treg (`TREG_API_KEY`) for each live
  contact with a profile key, under a hard `--max-usd`, and only records:
  every response goes whole into `profile_snapshot.raw` and into
  `.data/linkedin/<contact id>/<time>.json` (git-ignored, never storage), and
  the contact's `linkedin_checked_at` and `linkedin_outcome`. A re-pull
  with the same content moves `checked_at` instead of adding a row.
  `outcomeOf` (`src/lib/linkedin-profile.ts`) is the one reading: the
  provider's own `found: false, reason: "not_found"` is `not_found`, a
  profile with no entry that reads (`profileEntries`) is `empty` (never
  read as invalid), anything else unreadable is `error` and is fetched
  again. `ingestProfile` (`src/server/linkedin-ingest.ts`, replayed by
  `scripts/ingest-linkedin.ts`) applies each snapshot once and stamps
  `profile_snapshot.ingested_at`: a found profile replaces the person's
  entries that have no `cycle` in one batch (the application import's
  stay), in LinkedIn's order as `experience.listed`, with names taken as
  written through `linkEntries` (no model call), which matches the
  LinkedIn page first and never files an entry under an organization
  with a different `linkedin_url`; the photo is copied into storage under
  `people/<hash>` as `contact.image`. A replay writes nothing, so edits
  made since survive until the next new snapshot; a change writes one
  "profile updated" activity line, which opens the snapshots sheet.
  Entries sort by `listed` (nulls last), then recency: an entry added by
  hand goes above any positioned one, and `experiences.reorder` sets
  the order an admin drags. `scripts/fetch-linkedin-orgs.ts` saves the
  organization pages (by `linkedin_url`, for organizations without a
  logo) under `.data/linkedin-orgs/`, and `scripts/apply-linkedin-orgs.ts`
  stores their logos with `adoptLogo`.
- **Applications is where a cycle gets read.** `/admin/applications` pages
  one program's cycle (the latest by default) through
  `applications.review`, without the answers, the way Contacts does. A row
  opens a sheet with the answers, read through `applications.byContact`,
  the next one fetched ahead; previous and next (and j, k) walk the rows
  loaded and fetch the next page at the last
  (`src/components/admin/stepper.tsx`, which the contact drawer uses too,
  from Contacts and from an organization's page). An open application not
  among them is read by `applications.reviewRow`.
  Every stage change, one or a selection, is `applications.setStages`, one
  statement and one history line per application that moved. Counts per
  stage are in the footer. Email starts a campaign draft already saved with
  the cycle and stage as its filter; search and the selection do not carry.
- **Campaigns are the one thing that sends mail.** `/admin/campaigns` is
  a plain-text message (one merge field, `{{first_name}}`, "there" without
  a name) sent through Resend's batch endpoint from `hey@chelseacommons.co`
  to whoever a filter matches (segment, tags, application program, cycle
  and stage). The filter is part of the draft, one shape everywhere
  (`recipientFilter` in `src/lib/campaign.ts`, parsed wherever it crosses
  in), saved in `campaign.filter` with the message, and never in the URL. A
  filter with nothing in it matches nobody, so a draft nobody aimed sends
  to nobody; both segments is everybody. Send sends what is saved:
  `campaigns.send` snapshots the people the saved filter matches into
  `campaign_recipient` in the same statement that takes the campaign out
  of draft, and the page then calls `campaigns.sendBatch` in a loop, one
  batch of up to a hundred per request.
  A batch is a `campaign_batch` row: the payload rendered once and resent
  verbatim under the key `campaign-batch/<id>`, a lease (`attempted_at`,
  moved by the statement that takes it, so one holder at a time) and the
  key's age (`created_at`, which never moves). An answer that might have
  been a send leaves the batch open, to be retried a minute later as
  stored, so a double click, a second tab or a timeout mails nobody twice;
  a batch open past 23 hours fails rather than risk Resend having forgotten
  its key. A refused `to` sent nobody, so the batch is halved under new
  keys until the address is alone and only that row fails; any other
  refusal is something every email shares, and stops the loop with the
  rows still queued. `resend_id` is only Resend's id for one email and
  `sent_at` only when Resend took it. `src/server/campaigns.ts` has the
  whole argument. Every message has an unsubscribe link and the
  RFC 8058 one-click headers, pointing at `/unsubscribe/<token>`, the
  contact's `unsubscribe_token` (random, made by the column default, unique,
  never derived from a secret); the page there only offers a button and its
  POST calls `optOut` (`src/server/unsubscribe.ts`), the one opt-out, which
  also reaches the live row a merge kept by following the address and the
  profile, since a merged-away row keeps its token.
  `/api/resend/webhook` (Svix-signed) marks bounces and spam reports by
  `resend_id` (a bounce only when Resend calls it permanent), and a spam
  report calls `optOut`. An event for an id no row has yet is refused with
  a 404 so Svix redelivers it after the batch settles, for an hour after
  Resend made the email (`stillSettling`); after that it is answered, since
  a test send has no row and never will. A `bounced` row at
  somebody's current address keeps
  them out of later campaigns, decided on read. Campaigns sit outside the
  assistant's caller on purpose. Not tRPC: the unsubscribe page and the
  webhook, so `procedures.test.ts` still has nothing public to argue for.
- **The database tests run against a real database.** `*.db.test.ts` go
  through the app's own `db()` and are skipped unless `TEST_DATABASE_URL`
  names a database with `drizzle/*.sql` applied (`src/server/test-db.ts`):
  `TEST_DATABASE_URL=<url> npm run test:db`. A separate variable, so a
  shell holding production's `DATABASE_URL` cannot run them. They make and
  delete only their own rows (scoped by a per-run tag and names), so a
  copy of production is fine, and Resend is always stubbed at `fetch`.
- **Interactions are a table, not a note.** `interaction` is one row per
  touchpoint (date, topic, summary), written by a person or proposed by the
  assistant through `log_interaction` and applied by a person. `notes` is
  standing context about who somebody is. Both feed the embedding. Logging
  one writes no activity row: the timeline reads it from `interaction`.
- **Tags are names on the contact, backed by a registry.** `contact.tags`
  stays an array of names (every list, filter and embedding reads it);
  `tag` is the registry the picker lists, so a tag can exist before anybody
  has it and be renamed or deleted everywhere (`tags.rename`, `tags.remove`;
  no screen for them at the moment). The contact
  mutations pass tags through `registerTags`, which creates missing ones
  and canonicalizes spelling, so the assistant and bulk paste stay honest.
- **Duplicates are found on read, resolved by hand.** `contacts.duplicates`
  pairs rows by LinkedIn key, a shared address, the same E.164 phone,
  normalized name, or a trigram-similar name (`pg_trgm`, migration 0006; 0.7
  alone, 0.5 at the same company or university), minus pairs somebody
  dismissed (`duplicate_dismissal`). Each group carries its reasons
  (`DUPLICATE_REASONS`), and the sheet shows them.
  It compares across segments, because a student already met at a dinner is
  the same person. The pairing is one trigram index probe per row, not a
  scan; 0011 turned the index's `fastupdate` off so a bulk import cannot
  park names in a pending list that every probe then reads.
  The embeddings were measured and rejected for this: colleagues with alike
  notes sit closer than one person entered twice. `contacts.twins` is the
  same check for one row, run while a name is typed in the Add sheet and
  for the record a drawer shows; it returns who, never a confidence.
  `contacts.merge` folds
  one row into another and `contacts.mergeMany` a whole group into one
  (kept row wins, lists union, the dropped addresses become alternates,
  interactions, applications, experience, campaign sends and links move
  unless the kept row has one for the same thing) and soft-deletes the rest, all in one
  `db.batch`. The rules are the pure functions in `src/server/duplicates.ts`,
  tested there. The Contacts toolbar shows a count when there is anything to look at;
  the duplicates sheet resolves a group with one `mergeMany`, and the count
  is refreshed by `refreshPeople` after any change that can make or
  resolve a pair, not by watching the list.
- **Search is hybrid.** cmd-K calls `search.query`, which runs a literal
  `ILIKE` first and then pgvector, in `src/server/search`. Every mutation
  re-embeds its own row through `reindexQuietly`, which never fails the save;
  a contact change goes through `indexPeople`, which also re-embeds the
  organizations whose documents list that person (the one before a move too);
  `search.reindex` rebuilds the rest (no screen for it at the moment). `embedding_text` holds the
  exact text a row was embedded from, so a stale row is visible and a
  re-run is cheap. The model is pinned in `src/server/search/embed.ts`;
  changing it means re-embedding everything.
- **It is dark, and only it is dark.** `__root.tsx` puts `dark` on `<html>`
  for `/admin` and `/sign-in` via `src/lib/admin-theme.ts`. The palette is
  berth's, in the `.dark` block of `styles.css`; the white and black tokens above it
  are the public site's and stay put. Portals mount on `<body>`, which is why
  the class is on the root and not on the shell.
- **Its design system is `DESIGN-ADMIN.md`**, not `DESIGN.md`. The short
  version: square everything in the page, no red anywhere, badges only in
  the palette, counts only in table footers, no explanatory copy, floating
  labels for every field, Delete as an outline button left of Save. Where a
  rule can be enforced by a primitive it is: `Button` has no destructive
  variant, `Badge` has no red tone, `PageHead` takes no count.
- **The admin's shared pieces.** A list page declares its columns once as
  `Column<T>[]` (`src/components/admin/list.tsx`), and every table, paged
  or not, is drawn from it by `ListHead`, `ListSkeleton` and `ListRow`. A
  paged page is `usePagedList` over its infinite query and `PagedList`
  for the table, the empty state and the bar or foot. Its sortable keys
  are one tuple in `src/lib/list-sorts.ts`, read by the server's
  `sortInput` and the page's `sortOf`; such a column says `sort: true`.
  The table's pinned column, tick, ellipsis and sideways shadow are the
  `.list-table` block in `src/styles.css`. After any change to a person,
  an organization or an application, call `refreshPeople`
  (`src/components/admin/refresh.ts`), which invalidates those routers
  whole; a mutation site never lists people keys of its own.
- **Contacts, Organizations and Applications page on the server.**
  `contacts.list`, `organizations.list` and `applications.review` take
  the search, the filters and the sort and answer a hundred rows, a
  cursor, and on the first page the footer's counts. The SQL is
  `src/server/lists.ts`, one `where` per list; order and cursor are
  `src/server/keyset.ts` (the sort key, the name, the id; empties last
  both ways; a bad cursor is a 400). The page is a tRPC infinite query
  fetched near the end of the scroll; `lists.db.test.ts` holds it to
  what the browser did. A caller that needs every row (the assistant)
  reads `contacts.all` or `organizations.all`, built from the list's own
  select, never the pages. **Select all** (`useListSelection`) is
  everybody the current search and filters match, loaded or not, less
  any unticked: the count is the server's, and an action sends the
  selection itself, `{ ids }` or `{ filter, except }`, which the bulk
  mutation resolves with the list's own `where` in the same request
  (`contactTarget` and its kin in `lists.ts`, capped at `BULK_MAX`).
  The box and the bar's actions are disabled while the search is
  settling or the rows on screen belong to an older filter, so the
  filter sent is the one whose rows and count are shown. A new filter
  drops "all"; ticks by id count only while loaded. URL state is read through the route (`Route.useSearch()`) and
  written through `useSearchState`, so the route's schema types both. A
  failed mutation is toasted once, by the `MutationCache` in
  `src/router.tsx`. A drawer's form is `useRecordDraft`
  (`src/hooks/use-record-draft.ts`), which never lets a refetch overwrite
  typing. Dates go through `src/lib/format.ts`, the clipboard through
  `copyText`, and the rail and cmd-K read one page list, `NAV` in
  `src/components/admin/nav.ts`.

- **Ask AI never writes.** The drawer at the foot of the rail (⌘J) talks to
  `/api/ai/chat`, a streaming
  route in `src/server/ai`. The model gets read tools that run at once, all
  of a round in parallel, and one tool that changes anything,
  `propose_changes`, whose operations (`src/lib/ai-operations.ts`) are
  validated, shown as a card, and applied only when the person presses
  Apply, through `ai.applyProposal`, which runs each one through the
  ordinary tRPC procedure as that person (so a viewer cannot apply). The
  assistant's caller is `createCoreCaller`, which has no `campaigns`. A
  contact operation takes `contactFields`; `create_contact` also takes a
  first company (by id or name), title and university, and `add_experience`
  adds an entry. Adding a capability means adding an operation, not a tool that
  touches the database: a schema in `operationSchema` and its row in
  `OPERATIONS` (label, and effect: add, change or remove, where remove asks
  twice), and the compiler then asks for its check in `proposal.ts`, its
  call in `apply.ts` and its icon on the card. A card is one `Card` union
  in `src/lib/ai-protocol.ts`; while one is applying nothing can be sent.
  The browser holds the transcript and sends it whole with every request,
  and the chat route keeps nothing between turns; the conversation is
  stored, though: `ai.saveConversation` writes it (transcript, step rows,
  cards) to `ai_conversation` per person as a versioned blob,
  `savedConversation`, checked on write and on read, for History.
  `src/server/ai/safety.test.ts` and `safety.db.test.ts` test all of this.

Environment: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `OPENAI_API_KEY` (embeddings; without it search is
text only and the admin says so), `ANTHROPIC_API_KEY` (Ask AI; without it the
page says it is off), `R2_ACCOUNT_ID`, `R2_BUCKET`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_PUBLIC_URL` (image
storage, see the photos rule; storage is on only when all five are set, and
without it photo uploads, logos and LinkedIn photos are off),
`RESEND_API_KEY` (campaigns; without it the page says sending is off), `RESEND_WEBHOOK_SECRET` (the webhook's `whsec_`
signing secret; without it the route refuses), `MAIL_POSTAL_ADDRESS`
(optional; the postal line in a campaign's footer, left out when unset).
`BETTER_AUTH_URL` is optional and only needed where Vercel's own URL is
wrong; campaign links prefer it, then `VERCEL_PROJECT_PRODUCTION_URL`.
Unsubscribe links are stored tokens, so rotating `BETTER_AUTH_SECRET` signs
everybody out and breaks no link already sent. The public site:
`CRON_SECRET` (the bearer Vercel's cron sends to `/api/cron/sync-events`;
without it the route refuses everybody), `VERCEL_DEPLOY_HOOK_URL` (what that
route POSTs to so a rebuild re-reads Luma), `VITE_SITE_URL` (optional; the
origin canonical and og:image URLs are built on, `https://chelseacommons.co`
when unset) and `LUMA_CALENDAR_API_ID` (optional; read by
`scripts/sync-luma-events.mjs`, which has the calendar's id as its default).

## Content

Posts are rows in `post`, written in the admin at `/admin/writing` and read at
`/writing/<slug>`. Nothing at runtime reads markdown or frontmatter.
`content/blog/*.md` is only the input to `scripts/import-blog.mjs`, the
one-time import that has not been run against production yet; both go once
it has.

- **The body is a ProseMirror document**, not markdown. `doc` is the tree the
  editor saved; `src/components/blog/post-body.tsx` walks it and returns React.
  Not `generateHTML` into `dangerouslySetInnerHTML`: headings carry generated
  anchor ids, links decide their own `target` and `rel`, and photos are a
  component, so an HTML string would mean writing all of that twice.
- **One stylesheet for how a node looks**, `.post-prose` in
  `src/styles/post-prose.css`, worn by the editor's ProseMirror root and by
  `PostBody`'s wrapper. The renderer returns bare tags with TipTap's
  `data-type` and `data-checked`, so a new node is one CSS rule; only the
  to-do's checkbox is styled per side. The doc column is typed `PostDoc`
  (`src/lib/post-doc.ts`) all the way to the page.
- **Autosave lives in the post's layout** (`useAutosave` in
  `src/components/admin/editor/autosave.ts`), on a 2s debounce. It flushes
  before Publish, Preview and a settings save, and when the post is left, so
  each acts on what is on screen; closing the tab while unsaved asks first.
  The editor reads its document once, on mount, and the cache is kept at
  what is on screen. Every save re-embeds, a keystroke save too, so search
  follows the body; `indexPosts` skips a post whose document (title, slug,
  description, the body's first 2000 characters) has not changed.
- **Three fields, three questions**, in `src/lib/post-state.ts`. `status` is
  whether it is live at its URL at all (a draft, like a slug that does not
  exist, is a real 404 with `noindex` for everybody but somebody on the
  roster, read per request the way `/api/upload` reads it, which is what
  makes the preview work). `visibility` is whether it is listed at
  `/writing`. `kind` is whether it is a letter, and it flips, links or not:
  a letter sent in March is a blog post in May if you decide so, and nothing
  refuses it. All three default to the closed answer.
- **The verbs take ids.** `posts.publish`, `unpublish`, `setVisibility` and
  `remove` each take `ids`, one from the editor or a selection from the
  list, and say what they did (`published`/`skipped`, `deleted`/`kept`).
  Publish takes drafts only and writes a `post_revision` per post in the
  same batch; revisions have no screen and are read by hand.
- **A letter is a post with links.** There is no separate `update` table; a
  letter is `kind = 'letter'` and `link.post_id` points at it with
  `on delete restrict`, so a post somebody has been sent cannot be deleted out
  from under its clicks. A letter link may be minted for a contact who
  unsubscribed: that opt-out is from campaigns, and a letter is sent by hand.
  The recipients picker pages `contacts.list` with the Contacts filters
  and mints through the same selection target, so "all" may include
  people who already hold a link; the toast counts them.
- **The slug follows the title while a post is a draft and freezes on
  publish.** The address is in somebody's inbox. The title stays renameable
  forever.
- **`photos` is the only custom node.** The editor posts each file to
  `/api/upload` (admins, the five types, at most 4.5 MB, which is Vercel's
  request cap), which stores it in R2; the grid's shape lives in
  `src/lib/photos.ts` so the editor's node view and the public renderer lay
  it out the same way.
- **Images live in Cloudflare R2.** `src/server/storage.ts` signs S3
  requests itself (SigV4, no SDK) and `storeBlob` (`src/server/logos.ts`)
  is the one writer: `<folder>/<hash of the bytes>.<ext>` (`logos`,
  `people`, `writing`), with the type and a year's immutable cache, served
  at `${R2_PUBLIC_URL}/<key>`. R2's host is the only one in `optimizable`
  and `vercel.json`. The Vercel Blob store that came before it is
  disconnected, and no code or config names it.
- **The preview is the real page.** `/admin/writing/<id>/preview` is routed
  from `admin_.writing.$id.preview.tsx`: the trailing underscore keeps it out
  of the admin layout, so it renders `PostPage` itself, with a Draft
  bar across the top.
- **Public reads are server functions, not tRPC** (`src/lib/posts-server.ts`),
  so `procedures.test.ts` keeps its "every router procedure is protected"
  invariant without an exception written down for the blog.
