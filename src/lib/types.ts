export type ArchiveKind =
  | "image"
  | "vector"
  | "design"
  | "document"
  | "audio"
  | "video"
  | "model3d"
  | "animation"
  | "font"
  | "archive"
  | "other";

export interface ArchiveItem {
  id: string;
  name: string;
  path: string;
  category: string;
  subcategory: string;
  ext: string;
  kind: ArchiveKind;
  size: number;
  previewable: boolean;
}

export interface CategorySummary {
  name: string;
  count: number;
  totalBytes: number;
}

export interface ArchiveManifest {
  generatedAt: string;
  source: string;
  totalFiles: number;
  skippedJunkFiles: number;
  totalBytes: number;
  categories: CategorySummary[];
  kinds: Record<string, number>;
  items: ArchiveItem[];
}
