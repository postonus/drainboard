import type { ComponentProps } from 'react'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type Issue = { message?: string } | undefined

export function TextField({
  label,
  hint,
  issues,
  onChange,
  ...input
}: Omit<ComponentProps<typeof Input>, 'onChange'> & {
  id: string
  label: string
  hint?: string
  issues: Issue[]
  onChange: (value: string) => void
}) {
  const invalid = issues.length > 0
  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={input.id}>{label}</FieldLabel>
      <Input
        {...input}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${input.id}-error` : hint ? `${input.id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && !invalid && <FieldDescription id={`${input.id}-hint`}>{hint}</FieldDescription>}
      {invalid && <FieldError id={`${input.id}-error`} errors={issues} />}
    </Field>
  )
}
