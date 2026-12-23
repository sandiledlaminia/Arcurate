// What Arcurate needs from file storage. The rest of the app only knows this
// list, so another provider needs just one new file like s3-storage.ts.

import { getConfig } from "../config";
import { createS3Storage } from "./s3-storage";

export type StoredObject = {
  sizeBytes: number;
  start: Uint8Array; // the first few bytes, to recognise the type
  version: string; // changes if the file is replaced
};

export type FileStorage = {
  // Links let the browser reach one file for a short time, without a key.
  uploadLink(key: string, file: { contentType: string; sizeBytes: number }): Promise<string>;
  // For showing an image on a page.
  imageLink(key: string, contentType: string): Promise<string>;
  // For saving a document under its original name.
  downloadLink(key: string, file: { contentType: string; name: string }): Promise<string>;
  inspect(key: string): Promise<StoredObject | null>;
  // Fails if the file was replaced since it was inspected.
  copy(from: string, to: string, version: string): Promise<void>;
  remove(key: string): Promise<void>;
};

let cached: FileStorage | undefined;

export function getStorage(): FileStorage {
  cached ??= createS3Storage(getConfig().storage);
  return cached;
}
