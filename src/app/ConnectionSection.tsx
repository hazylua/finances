import type { HTMLAttributes, ReactNode } from "react";

export default function ConnectionSection({
  name,
  nameId,
  meta,
  actions,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "className"> & {
  name: string;
  nameId: string;
  meta: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section aria-labelledby={nameId} className="connection" {...rest}>
      <div className="connection-head">
        <div className="stack gap-1">
          <h3 className="connection-name" id={nameId}>
            {name}
          </h3>
          <p className="small muted">{meta}</p>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
