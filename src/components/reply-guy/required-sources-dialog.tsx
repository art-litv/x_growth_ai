"use client";

import { useState } from "react";
import { ContentSourcePriorityDialog } from "./content-source-priority-dialog";
import { useRouter } from "next/navigation";

export function RequiredSourcesDialog() {
  const [open, setOpen] = useState(true);
  const router = useRouter();

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen === false) {
      // Dialog was closed after saving - refresh to get updated data
      router.refresh();
    }
    setOpen(newOpen);
  };

  return (
    <ContentSourcePriorityDialog
      open={open}
      onOpenChange={handleOpenChange}
      required
    />
  );
}
