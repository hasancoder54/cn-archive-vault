import rawManifest from "@/data/manifest.json";
import type { ArchiveItem, ArchiveManifest } from "@/lib/types";

const manifest = rawManifest as ArchiveManifest;

const itemsById = new Map<string, ArchiveItem>();
for (const item of manifest.items) {
  itemsById.set(item.id, item);
}

export function getManifest(): ArchiveManifest {
  return manifest;
}

export function getArchiveItemById(id: string): ArchiveItem | null {
  if (!id || typeof id !== "string" || !/^[a-f0-9]{12}$/i.test(id)) {
    return null;
  }
  return itemsById.get(id.toLowerCase()) || null;
}
