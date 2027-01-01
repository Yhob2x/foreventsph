export const Optional = () => <span className="font-normal text-muted-foreground">(optional)</span>

/** A field's label with "(optional)" in a quieter tone, so the name of the field stands out. */
export function LabelText({ children }: { children: string }) {
  const [name, rest] = children.split('(optional)')
  return rest === undefined ? children : <span>{name}<Optional />{rest}</span>
}
