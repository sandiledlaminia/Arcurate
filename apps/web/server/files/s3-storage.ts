// File storage on Cloudflare R2, or any other service that speaks S3.

import { AwsV4Signer } from "aws4fetch";
import { Problem } from "../../domain/errors";
import type { StorageConfig } from "../config";
import type { FileStorage } from "./storage";

const UPLOAD_SECONDS = 5 * 60;
const DOWNLOAD_SECONDS = 60;
const IMAGE_SECONDS = 2 * 60 * 60;
const IMAGE_WINDOW_MS = 60 * 60 * 1000;

export function createS3Storage(config: StorageConfig): FileStorage {
  const keyCache = new Map<string, ArrayBuffer>();

  function sign(method: string, key: string, options: {
    query?: Record<string, string>;
    headers?: Record<string, string>;
    asLink?: boolean;
    date?: Date;
  } = {}) {
    const url = new URL(`${config.endpoint}/${config.bucket}/${key}`);
    for (const [name, value] of Object.entries(options.query ?? {})) url.searchParams.set(name, value);
    return new AwsV4Signer({
      method,
      url: url.href,
      headers: options.headers,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: "s3",
      region: "auto",
      cache: keyCache,
      signQuery: options.asLink,
      allHeaders: true, // also protects the file's type and size
      datetime: (options.date ?? new Date()).toISOString().replace(/[:-]|\.\d{3}/g, ""),
    }).sign();
  }

  async function link(method: string, key: string, seconds: number, options: {
    query?: Record<string, string>; headers?: Record<string, string>; date?: Date;
  }) {
    const query = { ...options.query, "X-Amz-Expires": String(seconds) };
    return (await sign(method, key, { ...options, query, asLink: true })).url.href;
  }

  // Storage error pages can hold addresses and keys, so only the status is logged.
  async function call(method: string, key: string, headers: Record<string, string> = {}, allowed: number[] = []) {
    let status: number | string = "no answer";
    try {
      const signed = await sign(method, key, { headers });
      const response = await fetch(signed.url, {
        method, headers: signed.headers, cache: "no-store", signal: AbortSignal.timeout(20_000),
      });
      if (response.ok || allowed.includes(response.status)) return response;
      status = response.status;
    } catch (error) {
      status = error instanceof Error ? error.name : status;
    }
    console.error(`File storage failed: ${method} ${status}`);
    throw new Problem("unavailable", "storage_unavailable", "File storage is not answering. Try again later.");
  }

  return {
    // The type and size are part of the signature, so the link only accepts
    // the file that was described.
    uploadLink: (key, file) => link("PUT", key, UPLOAD_SECONDS, {
      headers: { "Content-Type": file.contentType, "Content-Length": String(file.sizeBytes) },
    }),

    // The link stays the same for an hour, so the browser can reuse the image.
    imageLink: (key, contentType) => link("GET", key, IMAGE_SECONDS, {
      query: { "response-content-type": contentType },
      date: new Date(Math.floor(Date.now() / IMAGE_WINDOW_MS) * IMAGE_WINDOW_MS),
    }),

    downloadLink: (key, file) => link("GET", key, DOWNLOAD_SECONDS, {
      query: {
        "response-content-type": file.contentType,
        "response-content-disposition": `attachment; filename*=UTF-8''${encodeName(file.name)}`,
      },
    }),

    async inspect(key) {
      const response = await call("GET", key, { Range: "bytes=0-15" }, [404]);
      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      const start = new Uint8Array(await response.arrayBuffer()).slice(0, 16);
      // "bytes 0-15/1234": the number after the slash is the whole size.
      const total = response.headers.get("content-range")?.split("/")[1];
      return {
        sizeBytes: Number(total ?? response.headers.get("content-length")),
        start,
        version: response.headers.get("etag") ?? "",
      };
    },

    async copy(from, to, version) {
      const response = await call("PUT", to, {
        "x-amz-copy-source": `/${config.bucket}/${from}`,
        "x-amz-copy-source-if-match": version,
      }, [412]);
      const reply = await response.text();
      // S3 can report a failed copy inside a successful reply.
      if (response.status === 412 || reply.includes("<Error>")) {
        throw new Problem("conflict", "file_changed", "The file changed while it was being checked. Upload it again.");
      }
    },

    async remove(key) {
      await (await call("DELETE", key, {}, [404])).body?.cancel();
    },
  };
}

function encodeName(name: string): string {
  return encodeURIComponent(name.toWellFormed())
    .replace(/['()*]/g, (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`);
}
