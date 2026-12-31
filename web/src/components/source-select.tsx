import { useQuery } from '@tanstack/react-query'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { sourcesQuery } from '@/lib/api'

const ALL = '*'

export function SourceSelect({
  value,
  onChange,
}: {
  value: string | undefined
  onChange: (source: string | undefined) => void
}) {
  const sources = useQuery(sourcesQuery).data ?? []
  if (sources.length < 2 && !value) return null
  const items = [
    { value: ALL, label: 'All sources' },
    ...sources.map(({ name }) => ({ value: name, label: name })),
  ]
  return (
    <Select
      items={items}
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL || next === null ? undefined : next)}
    >
      <SelectTrigger aria-label="Source" className="bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
