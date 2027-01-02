type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const day = (value: string) => new Date(`${value}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** What is wrong and how to fix it (UI_UX_GUIDELINES §16). `data-missing` on a field says it in the field's own words. */
export function fieldMessage(field: Field): string {
  const { validity, type } = field
  const { min = '', max = '', minLength = 0, maxLength = 0 } = field as HTMLInputElement
  if (validity.customError) return field.validationMessage
  if (validity.badInput) return type === 'number' ? 'Enter a number.' : type === 'time' ? 'Enter a complete time, for example 2:30 PM.' : 'Enter a complete date.'
  if (validity.valueMissing) {
    return field.dataset.missing ?? (type === 'checkbox' ? 'Tick this box to continue.'
      : type === 'radio' || type.startsWith('select') ? 'Choose one.'
      : type === 'file' ? 'Choose a file.'
      : type === 'date' ? 'Choose a date.'
      : type === 'time' ? 'Choose a time.'
      : 'Fill in this field.')
  }
  if (validity.typeMismatch) return type === 'email' ? 'Enter an email address like name@example.com.' : 'Enter a full link that starts with https://.'
  if (validity.tooShort) return `Use at least ${minLength} characters.`
  if (validity.tooLong) return `Keep this under ${maxLength} characters.`
  if (validity.rangeUnderflow) return type === 'date' ? `Choose ${day(min)} or later.` : `Enter ${Number(min).toLocaleString('en-PH')} or more.`
  if (validity.rangeOverflow) return type === 'date' ? `Choose ${day(max)} or earlier.` : `Enter ${Number(max).toLocaleString('en-PH')} or less.`
  if (validity.stepMismatch) return 'Enter a whole number.'
  return field.title || 'Check this field.'
}

const shown = new Map<Field, HTMLElement>()
let nextId = 0

function clear(field: Field) {
  const text = shown.get(field)
  if (!text) return
  shown.delete(field)
  text.remove()
  field.removeAttribute('aria-invalid')
  const others = (field.getAttribute('aria-describedby') ?? '').split(' ').filter((id) => id && id !== text.id)
  if (others.length > 0) field.setAttribute('aria-describedby', others.join(' '))
  else field.removeAttribute('aria-describedby')
}

/** Whether something put in `parent` would land beside the field, or move an icon drawn over it. */
function inRow(parent: Element) {
  const { display, flexDirection, gridTemplateColumns } = getComputedStyle(parent)
  return (display.endsWith('flex') && !flexDirection.startsWith('column'))
    || (display.endsWith('grid') && gridTemplateColumns.split(' ').length > 1)
    || [...parent.children].some((child) => getComputedStyle(child).position === 'absolute')
}

/** Below the field. A message inside a label becomes part of the field's name, so it goes there only when the label shares its row. */
function place(field: Field, text: HTMLElement) {
  const label = field.closest('label')
  const box = field.type === 'checkbox' || field.type === 'radio'
  const inside = label?.parentElement && !box && inRow(label.parentElement)
  let place: Element = label && !inside ? label : field
  // One box of a group: above the whole group, so it is on the screen with the first box, which gets the focus.
  const group = box && label?.parentElement
  if (group && group.tagName !== 'FORM' && group.querySelectorAll(`input[type=${field.type}]`).length > 1) return group.before(text)
  for (let parent = place.parentElement; parent && parent !== label && !/^(FORM|FIELDSET)$/.test(parent.tagName) && inRow(parent); parent = parent.parentElement) place = parent
  place.after(text)
}

function show(field: Field) {
  clear(field)
  // The page already says what is wrong with this one.
  if (field.getAttribute('aria-invalid') === 'true') return
  const text = document.createElement('span')
  text.id = `field-message-${nextId++}`
  text.dataset.fieldMessage = ''
  text.className = 'col-span-full field-error my-2 block basis-full font-normal'
  text.textContent = fieldMessage(field)
  place(field, text)
  field.setAttribute('aria-invalid', 'true')
  field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), text.id].filter(Boolean).join(' '))
  shown.set(field, text)
}

/**
 * Forms use the browser's own checks (`required`, `type`, `min`), but its message is a bubble in the browser's language that
 * goes away by itself. This shows the message under the field instead, in every form; the first wrong field gets the focus.
 */
export function installFieldMessages() {
  let focused = false
  const invalid = (event: Event) => {
    const field = event.target as Field
    if (!('validity' in field)) return
    event.preventDefault() // no bubble
    show(field)
    if (focused) return
    focused = true
    setTimeout(() => { focused = false }) // after the events of the other fields
    field.focus({ preventScroll: true })
    field.scrollIntoView?.({ block: 'center' })
  }
  const edited = (event: Event) => {
    clear(event.target as Field)
    // Another field can be right now too, such as the first box of a group. The page updates its own rules first.
    if (shown.size > 0) setTimeout(() => shown.forEach((_, field) => { if (!field.isConnected || field.validity.valid) clear(field) }))
  }
  document.addEventListener('invalid', invalid, true) // `invalid` does not bubble
  document.addEventListener('input', edited, true)
  document.addEventListener('change', edited, true)
  return () => {
    document.removeEventListener('invalid', invalid, true)
    document.removeEventListener('input', edited, true)
    document.removeEventListener('change', edited, true)
  }
}
