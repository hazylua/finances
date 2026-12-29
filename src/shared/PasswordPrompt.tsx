import { useState, useSyncExternalStore, type InputHTMLAttributes } from "react";

import { t } from "./i18n";
import { Button, Icon, part } from "./self";

function subscribeToNothing() {
  return () => {};
}
function isClient() {
  return true;
}
function isServer() {
  return false;
}

type PasswordPromptProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  action: string;
  invalid?: boolean | undefined;
};

export function PasswordPrompt({ action, invalid, ...input }: PasswordPromptProps) {
  const ready = useSyncExternalStore(subscribeToNothing, isClient, isServer);
  const [shown, setShown] = useState(false);
  return (
    <div {...part("prompt", "container")}>
      <Icon scope="prompt" name="mark" glyph="chevron-right" />
      <div {...part("prompt", "entry")}>
        <input
          {...part("prompt", "value")}
          {...input}
          type={shown ? "text" : "password"}
          aria-invalid={invalid || undefined}
        />
      </div>
      {ready ? (
        <Button
          variant="icon"
          size="sm"
          held="prompt.reveal"
          icon="eye"
          aria-label={t("auth.showPassword")}
          aria-pressed={shown}
          onClick={() => setShown((current) => !current)}
        />
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        held="prompt.action"
        icon="corner-down-left"
        type="submit"
      >
        {action}
      </Button>
    </div>
  );
}
