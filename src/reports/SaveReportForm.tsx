import { useId, useState, type CSSProperties, type SubmitEvent } from "react";

import { t } from "../shared/i18n";
import { Button, Field, TextInput } from "../shared/self";

export type SaveReportFormProps = {
  onSubmit: (name: string) => void;
  pending?: boolean;
  error?: string | undefined;
  className?: string;
  style?: CSSProperties;
};

export function SaveReportForm({
  onSubmit,
  pending = false,
  error,
  className,
  style,
}: SaveReportFormProps) {
  const [name, setName] = useState("");
  const errorId = useId();

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed !== "") {
      onSubmit(trimmed);
    }
  }

  return (
    <form onSubmit={submit} data-save-report-form className={className} style={style}>
      <div className="row wrap gap-4 align-end">
        <Field
          htmlFor={`${errorId}-name`}
          label={t("reports.saved.name")}
          error={error}
          errorId={errorId}
        >
          <TextInput
            id={`${errorId}-name`}
            name="name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-describedby={error === undefined ? undefined : errorId}
            aria-invalid={error === undefined ? undefined : true}
          />
        </Field>
        <Button variant="primary" type="submit" aria-busy={pending || undefined} disabled={pending}>
          {t("reports.saved.save")}
        </Button>
      </div>
    </form>
  );
}
