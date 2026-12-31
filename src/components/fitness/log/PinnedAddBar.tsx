import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * "Add exercise", stuck to the bottom of a phone's screen and in the page's flow on desktop. It
 * sits last in the screen, so it needs no space reserved for it. It must be inside the
 * `group/log` element: a phone's keyboard covers a bottom bar, so it is hidden (but keeps its
 * space, so nothing jumps) while a set is being typed.
 */
export function PinnedAddBar({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="sticky bottom-0 z-30 border-t border-border bg-background px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] group-has-[input:not([readonly]):focus]/log:max-md:invisible md:static md:z-auto md:border-0 md:bg-transparent md:p-0">
      <Button type="button" size="touch-lg" className="w-full" onClick={onAdd}>
        <Plus data-icon="inline-start" />
        Add exercise
      </Button>
    </div>
  );
}
