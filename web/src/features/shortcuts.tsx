import { formatForDisplay } from '@tanstack/react-hotkeys'

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const KEYS = [
  [formatForDisplay('Mod+K'), 'Search and jump'],
  ['J', 'Next row'],
  ['K', 'Previous row'],
  ['Enter', 'Open the row'],
  ['R', 'Retry the focused job'],
  ['Esc', 'Close the panel'],
  ['?', 'Show this list'],
] as const

export function Shortcuts({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
          {KEYS.map(([key, label]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="bg-muted inline-block min-w-7 rounded-md border px-1.5 py-0.5 text-center text-xs">
                  {key}
                </kbd>
              </dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
