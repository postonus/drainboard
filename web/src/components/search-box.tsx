import { Search01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { useDebouncedCallback } from '@/lib/debounce'

export function SearchBox({
  label,
  placeholder,
  value,
  onSearch,
}: {
  label: string
  placeholder: string
  value: string
  onSearch: (value: string) => void
}) {
  const search = useDebouncedCallback(onSearch, 250)
  return (
    <InputGroup className="bg-card w-full sm:w-72">
      <InputGroupAddon>
        <HugeiconsIcon icon={Search01Icon} />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={label}
        placeholder={placeholder}
        defaultValue={value}
        onChange={(event) => search(event.target.value.trim())}
      />
    </InputGroup>
  )
}
