import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Role } from '@/lib/api'

const ROLES: { value: Role; label: string }[] = [
  { value: 'viewer', label: 'Viewer' },
  { value: 'operator', label: 'Operator' },
  { value: 'admin', label: 'Admin' },
]

export const ROLE_HINT: Record<Role, string> = {
  viewer: 'Can look at everything except access settings.',
  operator: 'Can also change jobs and triage errors.',
  admin: 'Can also manage users and API tokens.',
}

export const roleLabel = (role: Role) => ROLES.find((entry) => entry.value === role)?.label ?? role

export function RoleSelect({
  id,
  label,
  value,
  disabled,
  onChange,
}: {
  id?: string
  label: string
  value: Role
  disabled?: boolean
  onChange: (role: Role) => void
}) {
  return (
    <Select items={ROLES} value={value} disabled={disabled} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger id={id} aria-label={label} className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role.value} value={role.value}>
            {role.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
