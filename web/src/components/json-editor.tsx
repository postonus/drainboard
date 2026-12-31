import * as z from 'zod'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

export const jsonText = z.string().superRefine((text, context) => {
  try {
    JSON.parse(text)
  } catch (error) {
    context.addIssue({
      code: 'custom',
      message: `This is not valid JSON. ${error instanceof Error ? error.message : ''}`.trim(),
    })
  }
})

export function JsonEditor({
  id,
  label,
  value,
  issues,
  onChange,
}: {
  id: string
  label: string
  value: string
  issues: ({ message?: string } | undefined)[]
  onChange: (value: string) => void
}) {
  const invalid = issues.length > 0
  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        value={value}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className="max-h-[50vh] min-h-48 font-mono text-xs leading-relaxed md:text-xs"
        onChange={(event) => onChange(event.target.value)}
      />
      {invalid && <FieldError id={`${id}-error`} errors={issues} />}
    </Field>
  )
}
