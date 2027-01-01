import { Optional } from '@/components/ui/label-text'
import { PlusIcon, CloseIcon } from 'dafyn'
import { useState } from 'react'
import { PlanCover } from '@/components/event-plans/plan-cover'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { Field } from '@/components/planner/event-fields'
import { labelClass, type FieldErrors, type StyleFieldValues } from '@/components/planner/event-form'
import { Button } from '@/components/ui/button'

const MAX_COLORS = 6
const STYLES = ['Rustic', 'Modern', 'Classic', 'Filipiniana', 'Minimalist', 'Vintage', 'Boho', 'Tropical']

/** Theme, style, setting and colors of an event, all optional: a new plan and the plan settings share them. */
export function StyleFields({ idPrefix, eventType, defaults, errors = {}, onEdit }: { idPrefix: string; /** For the icon in the picture of the colors. */ eventType?: string; defaults?: StyleFieldValues; errors?: FieldErrors; onEdit: () => void }) {
  // The key keeps each box with its color when one before it is removed.
  const [colors, setColors] = useState(() => (defaults?.colors ?? []).map((value, key) => ({ key, value })))
  const change = (next: typeof colors) => { setColors(next); onEdit() }

  return (
    <div className="grid gap-5">
      <Field id={`${idPrefix}-theme`} label="Theme (optional)" error={errors.theme}>{(props) => <input {...props} name="theme" maxLength={100} placeholder="For example garden at sunset" defaultValue={defaults?.theme ?? ''} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${idPrefix}-style`} label="Style (optional)" error={errors.style}>
          {(props) => <><input {...props} name="style" maxLength={60} list={`${idPrefix}-styles`} defaultValue={defaults?.style ?? ''} /><datalist id={`${idPrefix}-styles`}>{STYLES.map((style) => <option key={style} value={style} />)}</datalist></>}
        </Field>
        <Field id={`${idPrefix}-setting`} label="Indoor or outdoor" error={errors.setting}>
          {(props) => <select {...props} name="setting" defaultValue={defaults?.setting ?? ''}><option value="">Not decided yet</option>{Object.entries(SETTING_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
        </Field>
      </div>
      <fieldset>
        <legend className={labelClass}>Colors <Optional /></legend>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          {colors.map(({ key, value }, i) => (
            <span key={key} className="inline-flex items-center rounded-md border border-input">
              <input type="color" name="colors" aria-label={`Color ${i + 1}`} defaultValue={value} onInput={(event) => { const next = event.currentTarget.value; setColors((all) => all.map((entry) => (entry.key === key ? { key, value: next } : entry))) }} className="h-11 w-14 cursor-pointer rounded-l-md bg-background p-1" />
              <button type="button" aria-label={`Remove color ${i + 1}`} onClick={() => change(colors.filter((entry) => entry.key !== key))} className="flex size-11 items-center justify-center rounded-r-md hover:bg-muted"><CloseIcon aria-hidden="true" className="size-4" /></button>
            </span>
          ))}
          {colors.length < MAX_COLORS && <Button type="button" variant="outline" className="h-11" onClick={() => change([...colors, { key: Math.max(-1, ...colors.map((entry) => entry.key)) + 1, value: '#0f766e' }])}><PlusIcon aria-hidden="true" /> Add color</Button>}
        </div>
        {colors.length > 0 && <PlanCover colors={colors.map((entry) => entry.value)} eventType={eventType} className="mt-4 h-32 rounded-lg" />}
        {errors.colors && <p className="mt-1 field-error">{errors.colors}</p>}
      </fieldset>
    </div>
  )
}
