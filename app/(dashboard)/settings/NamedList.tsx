import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/actions";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Shared editor for simple named lists (leave types, A/L streams). Items are disabled, never deleted. */
export function NamedList({
  title,
  subtitle,
  items,
  addAction,
  toggleAction,
  placeholder,
}: {
  title: string;
  subtitle: string;
  items: { id: string; name: string; isActive: boolean }[];
  addAction: Action;
  toggleAction: Action;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <Card title={title} subtitle={subtitle}>
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2.5">
              <span className={i.isActive ? "flex-1 text-sm font-medium" : "flex-1 text-sm text-muted line-through"}>{i.name}</span>
              <Pill tone={i.isActive ? "green" : "muted"}>{i.isActive ? "In use" : "Disabled"}</Pill>
              <ActionForm action={toggleAction} submitLabel={i.isActive ? "Disable" : "Enable"} variant="secondary" pendingLabel="…">
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="isActive" value={i.isActive ? "false" : "true"} />
              </ActionForm>
            </li>
          ))}
          {items.length === 0 && <li className="py-2.5 text-sm text-muted">Nothing added yet.</li>}
        </ul>
      </Card>
      <Card title="Add">
        <ActionForm action={addAction} submitLabel="Add" resetOnSuccess>
          <Field label="Name" name="name">
            <input id="name" name="name" required maxLength={60} placeholder={placeholder} className={inputClass} />
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}
