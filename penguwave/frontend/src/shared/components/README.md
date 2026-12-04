# Base components

The building blocks for every page (D-39, D-47). Each one wraps a native element, takes that element's normal attributes plus `className`, and gets its look from the design tokens in `src/styles/tokens.css` through a CSS Module. Variants are typed props with defaults. Text is always rendered as text; no component accepts HTML.

Each component has its own folder (`shared/components/<name>/`) with an `index.ts` that other code imports (D-117, D-120). Tests sit in the folder's `tests/` folder (`*.spec.tsx`, D-118) and cover the variants, the accessible role and name, keyboard use, and hostile text. Run them with `npm test`.

| Component | Props beyond the native element | Defaults |
|---|---|---|
| `Button` | `variant`: `primary`, `secondary`, `danger`; `size`: `md`, `sm` | `secondary`, `md`, `type="button"` |
| `TextField` | `label` (required); `hideLabel`; `size`: `md`, `sm`; `hint` (text under the field, linked as its description) | label shown, `md` |
| `Select` | `label` (required); `options` (`{ value, label }[]`); `value`; `onValueChange` (called only with a value from `options`); `hideLabel`; `size`: `md`, `sm`. Labels for wire values come from the page's `constants.ts` (D-124) | label shown, `md` |
| `Form` | `title` (an `<h2>`); `error` (text, announced as `role="alert"`); every `<form>` attribute. Stacks its fields. Pages never write `<form>` or `role="alert"` (D-128) | no title, no error |
| `Badge` | `tone`: `high`, `medium`, `low`, `success`, `neutral` | `neutral` |
| `QueryBoundary` | `query` (a TanStack Query result); `children(data)`; `notFoundMessage` (a fixed text without Retry on 404). Shows `LoadingState`, or `ErrorState` with the `messageFor` text and Retry. Pages render every query through it (D-125) | no not-found text |
| `DataTable` | `caption` (required); `columns` (`key`, `header`, `renderCell`, `cellClassName`); `data`; `getRowId`; `hideCaption`; `density`; `emptyContent`. Pages use this, never `Table` or table markup (D-123) | caption shown, no empty row |
| `DetailList` | `fields` (`key`, `label`, `renderValue`, `valueClassName`); `item`. Renders a `<dl>` grid; pages pass a fields file, never `dl`/`dt`/`dd` markup (D-126) | — |
| `PageHeader` | `title` (required); `description`; `actions`; `size`: `lg`, `md`, `sm`, `display`. Renders the page's only `<h1>`; pages never write `<h1>` (D-127) | `lg` |
| `Table` | `caption` (required); `hideCaption`; `density`: `normal`, `compact`; `<thead>`/`<tbody>` children; used inside `DataTable` | caption shown, `normal` |
| `Pagination` | `page` (from 1); `total`; `pageSize`; `onPageChange`; `className`. Shows "Page p of n" with Previous and Next (D-129) | — |
| `EmptyState` | none (renders `<p role="status">`) | — |
| `LoadingState` | none (renders `<p role="status">`) | text `Loading…` |
| `ConfirmDialog` | `open`, `title`, `message` (text), `confirmLabel`, `onConfirm`, `onCancel`, `pending`; native `<dialog>` with `showModal()`, `role="alertdialog"`, focus on Cancel, Escape cancels, focus returns to the opener | not pending |
| `ErrorBoundary` | `onReload` (defaults to reloading the page); shows a fixed message and Reload, never the error | — |
| `ToastProvider`, `useToast` | `showToast({ tone: "success" \| "error", text })`; success is `role="status"`, error `role="alert"`; closes after 5 s or with Dismiss | — |
| `ErrorState` | `message` (required, text); `onRetry` shows a Retry button (renders `role="alert"`) | no Retry button |

For `TextField` and `Select`, `className` styles the wrapper (label and field); every other prop goes to the `<input>` or `<select>`.

## Examples

```tsx
<Button variant="danger" size="sm" onClick={remove}>Delete</Button>

<TextField label="Search events" hideLabel type="search" value={q} onChange={(e) => setQ(e.target.value)} />

<Select label="Role" options={ROLE_OPTIONS} value={role} onValueChange={setRole} />

<Badge tone="high">HIGH</Badge>

<DataTable caption="Users" hideCaption columns={userColumns} data={users} getRowId={(u) => u.id} />

<PageHeader title="User Management" actions={<Button>Add User</Button>} />

<DetailList fields={eventFields} item={event} />

<EmptyState>No users.</EmptyState>

<LoadingState />

<ConfirmDialog
  open={target !== null}
  title="Delete user"
  message={`Delete ${target?.email}? This cannot be undone.`}
  confirmLabel="Delete"
  onConfirm={confirm}
  onCancel={() => setTarget(null)}
/>

const showToast = useToast(); // inside <ToastProvider>
showToast({ tone: "success", text: "User created" });

<QueryBoundary query={events}>{(data) => <EventsList events={data} />}</QueryBoundary>
```

## Adding a component
Add one only when a page needs it. Spec 5b adds `ConfirmDialog` (on the native `<dialog>`) and the loading and error states (D-47).
