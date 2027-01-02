import {
  Children,
  createContext,
  createElement,
  useContext,
  useEffect,
  useId,
  useRef,
} from "react";
import type {
  ButtonHTMLAttributes,
  CSSProperties,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

import { t } from "./i18n";
import { GLYPHS, type Glyph } from "./icons";

export type { Glyph } from "./icons";

export function part(scope: string, name: string) {
  return { "data-scope": scope, "data-part": name } as const;
}

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

export function Icon({ scope, name, glyph }: { scope: string; name: string; glyph: Glyph }) {
  return (
    <svg {...part(scope, name)} viewBox="0 0 24 24" aria-hidden="true">
      {GLYPHS[glyph].map(([element, attributes], index) =>
        createElement(element, {
          // oxlint-disable-next-line react/no-array-index-key -- a glyph's elements never move
          key: index,
          fill: "none",
          stroke: "currentColor",
          ...attributes,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          vectorEffect: "non-scaling-stroke",
          style: { strokeWidth: "var(--size-icon-stroke)" },
        }),
      )}
    </svg>
  );
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "link" | "icon";

type ButtonLook = {
  variant?: ButtonVariant | undefined;
  size?: "md" | "sm" | undefined;
  held?: string | undefined;
  icon?: Glyph | undefined;
};

export type ButtonProps = ButtonLook & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  variant,
  size,
  held,
  icon,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    // oxlint-disable-next-line react/button-has-type -- type is a prop with a safe default
    <button
      {...part("button", "container")}
      data-variant={variant}
      data-size={size}
      data-held={held}
      type={type}
      {...rest}
    >
      {icon === undefined ? null : <Icon scope="button" name="icon" glyph={icon} />}
      <span {...part("button", "label")}>{children}</span>
    </button>
  );
}

export function ButtonLink({
  variant = "link",
  size,
  held,
  icon,
  children,
  ...rest
}: ButtonLook & HTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...part("button", "container")}
      data-variant={variant}
      data-size={size}
      data-held={held}
      {...rest}
    >
      {icon === undefined ? null : <Icon scope="button" name="icon" glyph={icon} />}
      <span {...part("button", "label")}>{children}</span>
    </a>
  );
}

export type SectionProps = {
  title: ReactNode;
  titleId: string;
  description?: ReactNode | undefined;
  actions?: ReactNode | undefined;
  body?: "padded" | "flush" | undefined;
  headHidden?: boolean | undefined;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">;

export function Section({
  title,
  titleId,
  description,
  actions,
  body,
  headHidden,
  children,
  ...rest
}: SectionProps) {
  return (
    <section
      {...part("section", "container")}
      data-body={body}
      data-head={headHidden ? "hidden" : undefined}
      aria-labelledby={titleId}
      {...rest}
    >
      <div {...part("section", "head")}>
        <div {...part("section", "heading")}>
          <h2 {...part("section", "title")} id={titleId}>
            {title}
          </h2>
          {description === undefined ? null : (
            <p {...part("section", "description")}>{description}</p>
          )}
        </div>
        {actions === undefined ? null : <div {...part("section", "actions")}>{actions}</div>}
      </div>
      <div {...part("section", "body")}>
        <div {...part("section", "content")}>{children}</div>
      </div>
    </section>
  );
}

export function SectionPair({
  share,
  main,
  side,
}: {
  share?: "even" | "wide" | undefined;
  main?: ReactNode;
  side?: ReactNode;
}) {
  return (
    <div {...part("section-pair", "container")} data-share={share}>
      <div {...part("section-pair", "row")}>
        <div {...part("section-pair", "main")}>{main}</div>
        <div {...part("section-pair", "side")}>{side}</div>
      </div>
    </div>
  );
}

export function PageLead({ children }: { children: ReactNode }) {
  return (
    <div {...part("page", "lead")}>
      <div {...part("page", "lead-content")}>{children}</div>
    </div>
  );
}

export function PageSheet({ children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <div {...part("page", "sheet")} {...rest}>
      {children}
    </div>
  );
}

export function Dot({ tone, word, shown }: { tone: Tone; word: string; shown?: boolean }) {
  if (shown) {
    return (
      <span {...part("dot", "container")} data-tone={tone} data-word="shown">
        <span {...part("dot", "mark")} />
        <span {...part("dot", "label")}>{word}</span>
      </span>
    );
  }
  return (
    <span
      {...part("dot", "container")}
      data-tone={tone}
      data-word="hidden"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a mark with a name, not an image file
      role="img"
      aria-label={word}
    >
      <span {...part("dot", "mark")} />
    </span>
  );
}

export type StatProps = {
  label: ReactNode;
  labelHidden?: boolean | undefined;
  value: ReactNode;
  prefix?: ReactNode | undefined;
  unit?: ReactNode | undefined;
  delta?: ReactNode | undefined;
  note?: ReactNode | undefined;
  tone?: "none" | "accent" | "success" | "warning" | "danger" | undefined;
  content?: "value" | "empty" | undefined;
  size?: "md" | "lg" | "xl" | undefined;
  frame?: "framed" | "bare" | undefined;
} & HTMLAttributes<HTMLDivElement>;

export function Stat({
  label,
  labelHidden,
  value,
  prefix,
  unit,
  delta,
  note,
  tone,
  content,
  size,
  frame,
  ...rest
}: StatProps) {
  return (
    <div
      {...part("stat", "container")}
      data-tone={tone}
      data-content={content}
      data-size={size}
      data-frame={frame}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SELF names a Stat a group; a fieldset is for form fields
      role="group"
      {...rest}
    >
      <span {...part("stat", "label")} className={labelHidden ? "visually-hidden" : undefined}>
        {label}
      </span>
      <div {...part("stat", "row")}>
        {prefix === undefined ? null : (
          <span {...part("stat", "prefix")} dir="ltr">
            {prefix}
          </span>
        )}
        <span {...part("stat", "value")} dir="ltr">
          {value}
        </span>
        {unit === undefined ? null : <span {...part("stat", "unit")}>{unit}</span>}
        {delta}
      </div>
      {note === undefined ? null : <span {...part("stat", "note")}>{note}</span>}
    </div>
  );
}

export type DeltaProps = {
  direction: "up" | "down" | "flat";
  outcome?: "good" | "bad" | "neutral" | undefined;
  value: ReactNode;
  word: ReactNode;
  held?: string | undefined;
};

export function Delta({ direction, outcome, value, word, held }: DeltaProps) {
  return (
    <span
      {...part("delta", "container")}
      data-direction={direction}
      data-outcome={outcome}
      data-held={held}
    >
      <span {...part("delta", "value")} dir="ltr">
        {value}
      </span>
      <span {...part("delta", "word")}>{word}</span>
    </span>
  );
}

export type ChipProps = {
  tone?: Tone | undefined;
  content?: "word" | "technical" | undefined;
  held?: string | undefined;
  children?: ReactNode;
} & HTMLAttributes<HTMLSpanElement>;

export function Chip({ tone, content, held, children, ...rest }: ChipProps) {
  return (
    <span
      {...part("chip", "container")}
      data-tone={tone}
      data-content={content}
      data-held={held}
      {...rest}
    >
      <span {...part("chip", "label")}>{children}</span>
    </span>
  );
}

export type NoticeProps = {
  tone?: Tone | undefined;
  kind?: "notice" | "failure" | undefined;
  title?: ReactNode | undefined;
  children: ReactNode;
  detail?: ReactNode | undefined;
  action?: ReactNode | undefined;
  icon?: Glyph | undefined;
} & HTMLAttributes<HTMLDivElement>;

const NOTICE_GLYPHS: Record<Tone, Glyph> = {
  neutral: "info",
  accent: "info",
  success: "circle-check",
  warning: "triangle-alert",
  danger: "circle-alert",
};

export function Notice({
  tone,
  kind,
  title,
  children,
  detail,
  action,
  icon,
  ...rest
}: NoticeProps) {
  const shownTone: Tone = tone ?? (kind === "failure" ? "danger" : "neutral");
  return (
    <div
      {...part("notice", "container")}
      data-tone={shownTone}
      data-kind={kind}
      role={kind === "failure" ? "alert" : "status"}
      {...rest}
    >
      <Icon scope="notice" name="icon" glyph={icon ?? NOTICE_GLYPHS[shownTone]} />
      <div {...part("notice", "body")}>
        {title === undefined ? null : (
          <div {...part("notice", "head")}>
            <span {...part("notice", "title")}>{title}</span>
          </div>
        )}
        <span {...part("notice", "message")}>{children}</span>
        {detail === undefined ? null : (
          <span {...part("notice", "detail")} dir="ltr">
            {detail}
          </span>
        )}
      </div>
      {action === undefined ? null : <span data-held="notice.action">{action}</span>}
    </div>
  );
}

type ControlLook = {
  content?: "text" | "technical" | undefined;
  width?: "fill" | "hug" | undefined;
  held?: string | undefined;
  style?: CSSProperties | undefined;
  className?: string | undefined;
};

export function TextInput({
  content,
  width,
  held = "field.control",
  style,
  className,
  ...input
}: ControlLook & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div
      {...part("text-control", "container")}
      data-content={content}
      data-width={width}
      data-held={held}
      style={style}
      className={className}
    >
      <input {...part("text-control", "value")} {...input} />
    </div>
  );
}

export function Select({
  content,
  width,
  held = "field.control",
  style,
  className,
  children,
  ...select
}: ControlLook & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div
      {...part("text-control", "container")}
      data-kind="select"
      data-content={content}
      data-width={width}
      data-held={held}
      style={style}
      className={className}
    >
      <select {...part("text-control", "value")} {...select}>
        {children}
      </select>
      <Icon scope="text-control" name="chevron" glyph="chevron-down" />
    </div>
  );
}

export type FieldProps = {
  htmlFor: string;
  label: ReactNode;
  description?: ReactNode | undefined;
  descriptionId?: string | undefined;
  error?: ReactNode | undefined;
  errorId?: string | undefined;
  failing?: "never" | "can" | "failed" | undefined;
  held?: string | undefined;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">;

export function Field({
  htmlFor,
  label,
  description,
  descriptionId,
  error,
  errorId,
  failing,
  held,
  children,
  ...rest
}: FieldProps) {
  const failingValue = error === undefined || error === null ? failing : "failed";
  return (
    <div {...part("field", "container")} data-failing={failingValue} data-held={held} {...rest}>
      <div {...part("field", "head")}>
        <label {...part("field", "label")} htmlFor={htmlFor}>
          {label}
        </label>
        {description === undefined ? null : (
          <span {...part("field", "description")} id={descriptionId}>
            {description}
          </span>
        )}
      </div>
      {children}
      {failingValue === "can" || failingValue === "failed" ? (
        <div {...part("field", "errorline")}>
          <span {...part("field", "error")} id={errorId}>
            {error}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export type FieldsetProps = {
  legend: ReactNode;
  legendId: string;
  description?: ReactNode | undefined;
  children: ReactNode;
  flow?: "column" | "row" | undefined;
} & HTMLAttributes<HTMLFieldSetElement>;

export function Fieldset({
  legend,
  legendId,
  description,
  children,
  flow,
  ...rest
}: FieldsetProps) {
  return (
    <fieldset {...part("fieldset", "container")} aria-labelledby={legendId} {...rest}>
      <div {...part("fieldset", "head")}>
        <span {...part("fieldset", "legend")} id={legendId}>
          {legend}
        </span>
        {description === undefined ? null : (
          <span {...part("fieldset", "description")}>{description}</span>
        )}
      </div>
      <div
        {...part("fieldset", "fields")}
        className={flow === "row" ? "row wrap gap-x-4 gap-y-2" : undefined}
      >
        {children}
      </div>
    </fieldset>
  );
}

export type CheckboxProps = {
  label: ReactNode;
  mixed?: boolean | undefined;
  held?: string | undefined;
  word?: "shown" | "hidden" | undefined;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export function Checkbox({
  label,
  mixed,
  held,
  word,
  checked,
  defaultChecked,
  ...input
}: CheckboxProps) {
  const on = mixed ? "mixed" : checked === undefined ? undefined : checked ? "on" : "off";
  return (
    <label {...part("checkbox", "container")} data-checked={on} data-held={held} data-word={word}>
      <span {...part("checkbox", "box")}>
        <input
          type="checkbox"
          data-scope="checkbox"
          data-native
          checked={checked}
          defaultChecked={defaultChecked}
          {...input}
        />
        <Icon scope="checkbox" name="mark" glyph={mixed ? "minus" : "square-filled"} />
      </span>
      <span {...part("checkbox", "label")}>{label}</span>
    </label>
  );
}

export type SegmentedOption<T extends string> = { value: T; label: ReactNode };

export type SegmentedProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  label: string;
  width?: "hug" | "fill" | undefined;
};

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  width,
}: SegmentedProps<T>) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a row of toggle buttons, not form fields
    <div {...part("segmented", "container")} data-width={width} role="group" aria-label={label}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            {...part("segmented", "option")}
            data-chosen={chosen ? "yes" : undefined}
            aria-pressed={chosen}
            onClick={() => onChange(option.value)}
          >
            <span {...part("segmented", "option-text")}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SegmentedLinks({
  options,
  label,
  size,
  held,
}: {
  options: readonly { href: string; label: string; chosen: boolean }[];
  label: string;
  size?: "sm" | undefined;
  held?: string | undefined;
}) {
  return (
    <nav {...part("segmented", "container")} data-size={size} data-held={held} aria-label={label}>
      {options.map((option) => (
        <a
          key={option.href}
          {...part("segmented", "option")}
          data-chosen={option.chosen ? "yes" : undefined}
          aria-current={option.chosen ? "page" : undefined}
          href={option.href}
        >
          <span {...part("segmented", "option-text")}>{option.label}</span>
        </a>
      ))}
    </nav>
  );
}

export type DescriptionListProps = {
  rows: readonly { key: string; label: ReactNode; value: ReactNode }[];
} & HTMLAttributes<HTMLDListElement>;

export function DescriptionList({ rows, ...rest }: DescriptionListProps) {
  return (
    <dl {...part("description-list", "container")} {...rest}>
      {rows.map((row) => (
        <div key={row.key} {...part("description-list", "row")}>
          <dt {...part("description-list", "term")}>
            <span {...part("description-list", "label")}>{row.label}</span>
          </dt>
          <dd {...part("description-list", "value")}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const TableColumns = createContext(0);

export type TableLook = "ledger" | "grid" | "desk";

export type SelfTableProps = {
  columns: number;
  look?: TableLook | undefined;
  frame?: "framed" | "in-panel" | "on-sheet" | undefined;
  lead?: "none" | "check" | "number" | "tile" | undefined;
  end?: "none" | "actions" | undefined;
  nameSort?: "none" | "ascending" | "descending" | undefined;
  caption?: ReactNode | undefined;
  toolbar?: ReactNode | undefined;
  footer?: ReactNode | undefined;
  state?: ReactNode | undefined;
  label?: string | undefined;
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

export function Table({
  columns,
  look,
  frame,
  lead,
  end,
  nameSort,
  caption,
  toolbar,
  footer,
  state,
  label,
  children,
  style,
  ...rest
}: SelfTableProps) {
  const captionId = useId();
  return (
    <div
      {...part("table", "container")}
      data-look={look}
      data-frame={frame}
      data-lead={lead}
      data-end={end}
      data-name-sort={nameSort}
      style={{ ["--columns-count" as string]: columns, ...style }}
      {...rest}
    >
      {toolbar === undefined ? null : <div {...part("table", "toolbar")}>{toolbar}</div>}
      {caption === undefined ? null : (
        <div {...part("table", "caption")} id={captionId}>
          <span {...part("table", "caption-text")}>{caption}</span>
        </div>
      )}
      {state === undefined ? (
        <TableColumns value={columns}>
          <table
            {...part("table", "grid")}
            aria-labelledby={caption === undefined ? undefined : captionId}
            aria-label={caption === undefined ? label : undefined}
          >
            {children}
          </table>
        </TableColumns>
      ) : (
        <div {...part("table", "state")}>{state}</div>
      )}
      {footer === undefined ? null : <div {...part("table", "footer")}>{footer}</div>}
    </div>
  );
}

function useColumnPadding(children: ReactNode) {
  const columns = useContext(TableColumns);
  const missing = Math.max(0, columns - Children.toArray(children).length);
  return Array.from({ length: missing }, (_, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- columns are positional
    <td key={`pad-${index}`} {...part("table", "cell")}>
      <span {...part("table", "cell-value")} />
    </td>
  ));
}

export function TableHead({ lead, children }: { lead?: ReactNode; children: ReactNode }) {
  const padding = useColumnPadding(children);
  return (
    <thead>
      <tr {...part("table", "head")}>
        <td {...part("table", "head-lead")}>
          <span {...part("table", "head-lead-mark")}>{lead}</span>
        </td>
        {children}
        {padding.map((cell) => (
          <th key={cell.key} {...part("table", "head-cell")} scope="col">
            <span {...part("table", "head-label")} />
          </th>
        ))}
        <td {...part("table", "head-end")} />
      </tr>
    </thead>
  );
}

type SortProps = {
  sort?: "ascending" | "descending" | undefined;
  onSort?: (() => void) | undefined;
};

const sortGlyph = (sort: SortProps["sort"]): Glyph =>
  sort === "ascending" ? "arrow-up" : "arrow-down";

export function TableHeadName({
  children,
  sort,
  onSort,
  ...rest
}: { children: ReactNode } & SortProps & HTMLAttributes<HTMLTableCellElement>) {
  return (
    <th {...part("table", "head-name")} scope="col" aria-sort={sort} {...rest}>
      <span {...part("table", "head-name-label")}>
        {onSort ? (
          <button type="button" {...part("table", "head-name-text")} onClick={onSort}>
            {children}
          </button>
        ) : (
          <span {...part("table", "head-name-text")}>{children}</span>
        )}
        {onSort ? (
          <span {...part("table", "head-name-sort-box")}>
            <Icon scope="table" name="sort" glyph={sortGlyph(sort)} />
          </span>
        ) : null}
      </span>
    </th>
  );
}

export function TableHeadCell({
  children,
  align,
  sort,
  onSort,
  ...rest
}: {
  children?: ReactNode;
  align?: "start" | "end" | undefined;
} & SortProps &
  HTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      {...part("table", "head-cell")}
      scope="col"
      data-column-align={align}
      data-column-sort={sort}
      aria-sort={sort}
      {...rest}
    >
      <span {...part("table", "head-label")}>
        {onSort ? (
          <span {...part("table", "head-sort-before-box")}>
            <Icon scope="table" name="head-sort-before" glyph={sortGlyph(sort)} />
          </span>
        ) : null}
        {onSort ? (
          <button type="button" {...part("table", "head-text")} onClick={onSort}>
            {children}
          </button>
        ) : (
          <span {...part("table", "head-text")}>{children}</span>
        )}
        {onSort ? (
          <span {...part("table", "head-sort-box")}>
            <Icon scope="table" name="head-sort" glyph={sortGlyph(sort)} />
          </span>
        ) : null}
      </span>
    </th>
  );
}

export function TableHeadNumber(props: Parameters<typeof TableHeadCell>[0]) {
  return <TableHeadCell align="end" {...props} />;
}

export type TableRowKind = "row" | "group" | "total" | "loading";

export type TableRowProps = {
  name: ReactNode;
  detail?: ReactNode | undefined;
  lead?: ReactNode | undefined;
  end?: ReactNode | undefined;
  kind?: TableRowKind | undefined;
  tone?: Tone | undefined;
  selected?: boolean | undefined;
  open?: boolean | undefined;
  children?: ReactNode;
} & HTMLAttributes<HTMLTableRowElement>;

export function TableRow({
  name,
  detail,
  lead,
  end,
  kind,
  tone,
  selected,
  open,
  children,
  ...rest
}: TableRowProps) {
  const padding = useColumnPadding(children);
  return (
    <tr
      {...part("table", "row")}
      data-kind={kind}
      data-tone={tone}
      data-selected={selected ? "yes" : undefined}
      data-open={open === undefined ? undefined : open ? "yes" : "no"}
      {...rest}
    >
      <td {...part("table", "lead")}>
        <span {...part("table", "lead-mark")}>{lead}</span>
      </td>
      <th {...part("table", "name")} scope={kind === "group" ? "rowgroup" : "row"}>
        <span {...part("table", "name-stack")}>
          <span {...part("table", "name-text")}>{name}</span>
          {detail === undefined ? null : <span {...part("table", "name-detail")}>{detail}</span>}
        </span>
      </th>
      {children}
      {padding}
      <td {...part("table", "end")}>
        <span {...part("table", "end-mark")}>{end}</span>
      </td>
    </tr>
  );
}

export function TableCell({
  children,
  align,
  content,
  dir,
  ...rest
}: {
  children?: ReactNode;
  align?: "start" | "end" | undefined;
  content?: "text" | "secondary" | "technical" | "figure" | undefined;
} & HTMLAttributes<HTMLTableCellElement>) {
  return (
    <td {...part("table", "cell")} data-align={align} data-content={content} {...rest}>
      <span {...part("table", "cell-value")} dir={dir}>
        {children}
      </span>
    </td>
  );
}

export function TableNumber(props: Parameters<typeof TableCell>[0]) {
  return <TableCell align="end" dir="ltr" {...props} />;
}

export function TableTotal({
  name = t("shared.total"),
  values,
}: {
  name?: ReactNode;
  values: readonly ReactNode[];
}) {
  return (
    <tfoot>
      <TableRow kind="total" name={name}>
        {values.map((value, index) =>
          value === null ? (
            // oxlint-disable-next-line react/no-array-index-key -- columns are positional
            <TableCell key={index} data-bar-column />
          ) : (
            // oxlint-disable-next-line react/no-array-index-key -- columns are positional
            <TableNumber key={index}>{value}</TableNumber>
          ),
        )}
      </TableRow>
    </tfoot>
  );
}

export function TableGroup({
  name,
  children,
  ...rest
}: { name: ReactNode; children?: ReactNode } & HTMLAttributes<HTMLTableRowElement>) {
  return (
    <TableRow kind="group" name={name} {...rest}>
      {children}
    </TableRow>
  );
}

export function TableToolbar({
  start,
  count,
  actions,
  filters,
  look,
  label,
}: {
  start?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  filters?: ReactNode;
  look?: TableLook | undefined;
  label?: string | undefined;
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a group of controls, as SELF names it
    <div {...part("table-toolbar", "container")} data-look={look} role="group" aria-label={label}>
      <div {...part("table-toolbar", "main")}>
        <div {...part("table-toolbar", "start")}>{start}</div>
        <div {...part("table-toolbar", "end")}>
          {count === undefined ? null : (
            <span {...part("table-toolbar", "count")} aria-live="polite">
              {count}
            </span>
          )}
          <div {...part("table-toolbar", "actions")}>{actions}</div>
        </div>
      </div>
      {filters === undefined ? null : (
        <div {...part("table-toolbar", "filters")}>
          <div {...part("table-toolbar", "filters-content")}>{filters}</div>
        </div>
      )}
    </div>
  );
}

export function TableFooter({
  start,
  middle,
  end,
  look,
  ...rest
}: {
  start?: ReactNode;
  middle?: ReactNode;
  end?: ReactNode;
  look?: TableLook | undefined;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...part("table-footer", "container")} data-look={look} {...rest}>
      <div {...part("table-footer", "start")}>
        <div {...part("table-footer", "start-content")}>{start}</div>
      </div>
      {middle === undefined ? null : (
        <div {...part("table-footer", "middle")}>
          <div {...part("table-footer", "middle-content")}>{middle}</div>
        </div>
      )}
      <div {...part("table-footer", "end")}>
        <div {...part("table-footer", "end-content")}>{end}</div>
      </div>
    </div>
  );
}

export function Pagination({
  pageIndex,
  pageCount,
  onPage,
  label,
}: {
  pageIndex: number;
  pageCount: number;
  onPage: (pageIndex: number) => void;
  label: string;
}) {
  const first = pageIndex <= 0;
  const last = pageIndex >= pageCount - 1;
  return (
    <nav
      {...part("pagination", "container")}
      data-edge={first ? "first" : last ? "last" : "middle"}
      aria-label={label}
    >
      <button
        type="button"
        {...part("pagination", "previous")}
        disabled={first}
        onClick={() => onPage(pageIndex - 1)}
      >
        <Icon scope="pagination" name="previous-icon" glyph="chevron-left" />
        <span {...part("pagination", "previous-text")}>{t("shared.previousPage")}</span>
      </button>
      <button
        type="button"
        {...part("pagination", "next")}
        disabled={last}
        onClick={() => onPage(pageIndex + 1)}
      >
        <Icon scope="pagination" name="next-icon" glyph="chevron-right" />
        <span {...part("pagination", "next-text")}>{t("shared.nextPage")}</span>
      </button>
    </nav>
  );
}

export type CategorySeries = "none" | `series-${1 | 2 | 3 | 4 | 5 | 6}`;

export function Category({
  series,
  kind,
  glyph,
  children,
  ...rest
}: {
  series?: CategorySeries | undefined;
  kind?: "dot" | "chip" | "pill" | "tile" | undefined;
  glyph?: Glyph | undefined;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span {...part("category", "container")} data-series={series} data-kind={kind} {...rest}>
      <span {...part("category", "mark")}>
        {glyph === undefined ? null : <Icon scope="category" name="glyph" glyph={glyph} />}
      </span>
      <span {...part("category", "label")}>{children}</span>
    </span>
  );
}

export type Flow = "in" | "out" | "transfer";

export function Amount({
  flow = "out",
  value,
  currency,
  ...rest
}: {
  flow?: Flow;
  value: string;
  currency?: string | undefined;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span {...part("amount", "container")} data-flow={flow} {...rest}>
      {currency === undefined ? null : (
        <span {...part("amount", "currency")} dir="ltr">
          {flow === "in" ? <span data-amount-sign>+</span> : null}
          {currency}
        </span>
      )}
      <span {...part("amount", "value")} dir="ltr">
        {flow === "in" && currency === undefined ? `+${value}` : value}
      </span>
      <span {...part("amount", "word")}>{t(`shared.flows.${flow}`)}</span>
    </span>
  );
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function DataBar({
  share,
  previous,
  flow,
}: {
  share: number;
  previous?: number | undefined;
  flow?: "in" | "out" | undefined;
}) {
  return (
    <span
      {...part("data-bar", "container")}
      data-flow={flow}
      aria-hidden="true"
      style={
        {
          "--share": clamp(share),
          ...(previous === undefined ? {} : { "--previous": clamp(previous) }),
        } as CSSProperties
      }
    >
      <span {...part("data-bar", "bar")} />
      {previous === undefined ? null : <span {...part("data-bar", "tick")} />}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  ...rest
}: {
  icon: Glyph;
  title: ReactNode;
  message?: ReactNode;
  action?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SELF announces an empty state politely
    <div {...part("empty-state", "container")} role="status" {...rest}>
      <Icon scope="empty-state" name="icon" glyph={icon} />
      <span {...part("empty-state", "title")}>{title}</span>
      {message === undefined ? null : <span {...part("empty-state", "message")}>{message}</span>}
      {action}
    </div>
  );
}

export function FilterChip({
  name,
  value,
  ...rest
}: { name: ReactNode; value: ReactNode } & HTMLAttributes<HTMLAnchorElement> & {
    href: string;
  }) {
  return (
    <a {...part("filter-chip", "container")} {...rest}>
      <span {...part("filter-chip", "word")}>{t("shared.removeFilter")}</span>
      <span {...part("filter-chip", "key")}>{name}</span>
      <span {...part("filter-chip", "value")}>{value}</span>
      <Icon scope="filter-chip" name="remove" glyph="x" />
    </a>
  );
}

export function BulkBar({
  count,
  actions,
  onClear,
}: {
  count: number;
  actions: ReactNode;
  onClear: () => void;
}) {
  return (
    <div
      {...part("bulk-bar", "container")}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a group of actions, as SELF names it
      role="group"
      aria-label={t("shared.selectedTransactions")}
    >
      <span {...part("bulk-bar", "count")} aria-live="polite">
        {t("shared.selected", { count })}
      </span>
      <div {...part("bulk-bar", "actions")}>{actions}</div>
      <Button variant="ghost" size="sm" held="bulk-bar.clear" onClick={onClear}>
        {t("shared.clearSelection")}
      </Button>
    </div>
  );
}

export function Link({
  tone,
  children,
  ...rest
}: {
  tone?: "accent" | "quiet" | undefined;
  children?: ReactNode;
} & HTMLAttributes<HTMLAnchorElement> & {
    href: string;
  }) {
  return (
    <a {...part("link", "container")} data-tone={tone} {...rest}>
      <span {...part("link", "label")}>{children}</span>
    </a>
  );
}

export function NavItem({
  href,
  icon,
  current,
  count,
  children,
}: {
  href: string;
  icon?: Glyph | undefined;
  current?: boolean | undefined;
  count?: ReactNode;
  children: ReactNode;
}) {
  return (
    <a {...part("nav-item", "container")} href={href} aria-current={current ? "page" : undefined}>
      <span {...part("nav-item", "lead")}>
        {icon === undefined ? null : <Icon scope="nav-item" name="icon" glyph={icon} />}
        <span {...part("nav-item", "name")}>{children}</span>
      </span>
      {count === undefined ? null : (
        <span {...part("nav-item", "count")} dir="ltr">
          {count}
        </span>
      )}
    </a>
  );
}

export function TabBarItem({
  href,
  icon,
  current,
  children,
}: {
  href: string;
  icon: Glyph;
  current?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <a
      {...part("tab-bar-item", "container")}
      href={href}
      aria-current={current ? "page" : undefined}
    >
      <Icon scope="tab-bar-item" name="icon" glyph={icon} />
      <span {...part("tab-bar-item", "label")}>{children}</span>
    </a>
  );
}

export function FilterMenu({
  label,
  value,
  children,
  footer,
  ...rest
}: {
  label: string;
  value?: string | undefined;
  children: ReactNode;
  footer?: ReactNode;
} & HTMLAttributes<HTMLDetailsElement>) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const element = menu.current;
      if (!element?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        element.open = false;
        element.querySelector("summary")?.focus();
        return;
      }
      if (event.target instanceof Node && !element.contains(event.target)) element.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details
      ref={menu}
      {...part("filter-menu", "container")}
      data-filled={value ? "" : undefined}
      {...rest}
    >
      <summary
        {...part("button", "container")}
        data-variant="secondary"
        data-held="filter-menu.trigger"
      >
        <span {...part("button", "label")}>{value ? `${label} · ${value}` : label}</span>
        <Icon scope="button" name="icon" glyph="chevron-down" />
      </summary>
      <div {...part("filter-menu", "layer")} data-surface="glass">
        <div {...part("filter-menu", "list")}>{children}</div>
        {footer === undefined ? null : <div {...part("filter-menu", "footer")}>{footer}</div>}
      </div>
    </details>
  );
}
