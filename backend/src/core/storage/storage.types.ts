/** Where a stored file lives and whether it is world-readable. */
export type StorageVisibility = 'public' | 'private';

export interface StoredFile {
  /** Storage key relative to its bucket, e.g. `vendors/12/license/uuid.pdf`. */
  key: string;
  visibility: StorageVisibility;
  /** Public URL (public files only); null for private files. */
  url: string | null;
  mimeType: string;
  sizeBytes: number;
  originalName: string;
}

export interface SaveFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  /** Logical folder within the bucket, e.g. `vendors/12/documents`. */
  folder: string;
  visibility: StorageVisibility;
  /** Allowed MIME types; empty = allow the service defaults for the visibility. */
  allowedMimeTypes?: string[];
  /** Max size in KB; falls back to the configured image/document limit. */
  maxSizeKb?: number;
}

export const IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const DOCUMENT_MIME_TYPES = [...IMAGE_MIME_TYPES, 'application/pdf'];
