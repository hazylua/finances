import { useId, useState, type CSSProperties, type SubmitEvent } from "react";

import { t } from "../shared/i18n";
import { Button, Field, Fieldset, Select, TextInput } from "../shared/self";
import { CATEGORY_KINDS, categorySchema, type Category, type CategoryKind } from "./types";

const newCategorySchema = categorySchema.omit({ id: true });

export type CategoryFormProps = {
  onSubmit: (category: Omit<Category, "id">) => void;
  pending?: boolean;
  error?: string | undefined;
  className?: string;
  style?: CSSProperties;
};

export function CategoryForm({
  onSubmit,
  pending = false,
  error,
  className,
  style,
}: CategoryFormProps) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const errorId = useId();

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = newCategorySchema.safeParse({ name, kind });
    if (parsed.success) {
      onSubmit(parsed.data);
    }
  }

  return (
    <form onSubmit={submit} data-category-form className={className} style={style}>
      <Fieldset legend={t("categories.new")} legendId={`${errorId}-legend`}>
        <div className="row wrap gap-4 align-end">
          <Field
            htmlFor={`${errorId}-name`}
            label={t("categories.name")}
            error={error}
            errorId={errorId}
          >
            <TextInput
              id={`${errorId}-name`}
              name="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-describedby={error === undefined ? undefined : errorId}
              aria-invalid={error === undefined ? undefined : true}
            />
          </Field>
          <Field htmlFor={`${errorId}-kind`} label={t("categories.kind")}>
            <Select
              id={`${errorId}-kind`}
              name="kind"
              value={kind}
              onChange={(event) => setKind(event.target.value === "income" ? "income" : "expense")}
            >
              {CATEGORY_KINDS.map((option) => (
                <option key={option} value={option}>
                  {t(`categories.kinds.${option}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="primary"
            type="submit"
            aria-busy={pending || undefined}
            disabled={pending}
          >
            {t("categories.add")}
          </Button>
        </div>
      </Fieldset>
    </form>
  );
}
