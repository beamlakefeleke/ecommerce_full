import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'crypto';
import { createReadStream, promises as fs, type ReadStream } from 'fs';
import { extname, join, normalize, resolve, sep } from 'path';
import {
  DOCUMENT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  SaveFileInput,
  StoredFile,
} from './storage.types';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

/**
 * File storage for the whole platform.
 *
 * - PUBLIC files (logos, item images, banners, proof photos) go under the `uploads`
 *   folder that main.ts already serves at `/uploads`, so their URL is stable and the
 *   existing customer app keeps loading images unchanged.
 * - PRIVATE files (KYC: licences, IDs, vehicle papers) go under a separate folder that
 *   is NOT served statically. They are read only through a short-lived HMAC-signed link
 *   (see StorageController), so documents never have a guessable public URL.
 *
 * Validation (MIME + size) runs on every save. The local driver is the default; an S3
 * driver can be slotted in behind the same interface later without changing callers.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly publicRoot: string;
  private readonly privateRoot: string;

  constructor(private readonly config: ConfigService) {
    this.publicRoot = resolve(
      process.cwd(),
      this.config.get<string>('storage.publicDir') ?? 'uploads',
    );
    this.privateRoot = resolve(
      process.cwd(),
      this.config.get<string>('storage.privateDir') ?? 'storage/private',
    );
  }

  /** Save one file. Validates MIME/size, writes it, returns its key + url. */
  async save(input: SaveFileInput): Promise<StoredFile> {
    const allowed =
      input.allowedMimeTypes && input.allowedMimeTypes.length
        ? input.allowedMimeTypes
        : input.visibility === 'private'
          ? DOCUMENT_MIME_TYPES
          : IMAGE_MIME_TYPES;

    if (!allowed.includes(input.mimeType)) {
      throw new BadRequestException({
        message: 'Unsupported file type',
        errors: [
          {
            code: 'file',
            message: `Allowed types: ${allowed.join(', ')}`,
          },
        ],
      });
    }

    const maxKb =
      input.maxSizeKb ??
      (input.visibility === 'private'
        ? (this.config.get<number>('storage.maxDocumentSizeKb') ?? 10240)
        : (this.config.get<number>('storage.maxImageSizeKb') ?? 5120));
    const sizeKb = input.buffer.length / 1024;
    if (sizeKb > maxKb) {
      throw new BadRequestException({
        message: 'File too large',
        errors: [
          { code: 'file', message: `Maximum size is ${maxKb} KB` },
        ],
      });
    }

    const ext =
      EXT_BY_MIME[input.mimeType] ??
      (extname(input.originalName) || '').toLowerCase();
    const key = `${this.sanitiseFolder(input.folder)}/${randomUUID()}${ext}`;
    const root =
      input.visibility === 'public' ? this.publicRoot : this.privateRoot;
    const full = this.safeJoin(root, key);

    await fs.mkdir(join(full, '..'), { recursive: true });
    await fs.writeFile(full, input.buffer);

    return {
      key,
      visibility: input.visibility,
      url: input.visibility === 'public' ? this.publicUrl(key) : null,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.length,
      originalName: input.originalName,
    };
  }

  /** Save many files (e.g. identity_image[]). */
  saveMany(inputs: SaveFileInput[]): Promise<StoredFile[]> {
    return Promise.all(inputs.map((i) => this.save(i)));
  }

  /** Delete a stored file. Never throws if it is already gone. */
  async delete(key: string, visibility: StoredFile['visibility']): Promise<void> {
    const root = visibility === 'public' ? this.publicRoot : this.privateRoot;
    try {
      await fs.unlink(this.safeJoin(root, key));
    } catch (err) {
      this.logger.debug(`delete skipped for ${key}: ${(err as Error).message}`);
    }
  }

  /** Public URL for a public key (`/uploads/<key>` or an absolute base URL). */
  publicUrl(key: string): string {
    const base = (this.config.get<string>('storage.publicBaseUrl') ?? '').replace(
      /\/+$/,
      '',
    );
    return base ? `${base}/${key}` : `/uploads/${key}`;
  }

  // ---- private-file signed access (for admin staff viewing KYC) ----

  /**
   * Build a short-lived signed path a privileged client can GET to stream a private
   * document. The signature binds the key + expiry, so links cannot be forged or reused
   * after they expire.
   */
  signedPrivatePath(key: string): string {
    const ttl = this.config.get<number>('storage.signedUrlTtl') ?? 300;
    const expires = Math.floor(Date.now() / 1000) + ttl;
    const sig = this.sign(key, expires);
    const q = new URLSearchParams({
      key,
      expires: String(expires),
      sig,
    }).toString();
    return `/api/v1/files/private?${q}`;
  }

  verifyPrivateSignature(key: string, expires: number, sig: string): boolean {
    if (!Number.isFinite(expires) || expires * 1000 < Date.now()) return false;
    const expected = this.sign(key, expires);
    // constant-time compare
    if (expected.length !== sig.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++)
      diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    return diff === 0;
  }

  /** Open a private file for streaming (after the signature is verified). */
  async openPrivate(
    key: string,
  ): Promise<{ stream: ReadStream; mimeType: string; sizeBytes: number }> {
    const full = this.safeJoin(this.privateRoot, key);
    const stat = await fs.stat(full);
    return {
      stream: createReadStream(full),
      mimeType: this.mimeFromExt(extname(full)),
      sizeBytes: stat.size,
    };
  }

  // ---- internals ----

  private sign(key: string, expires: number): string {
    const secret = this.config.get<string>('storage.signingSecret') ?? '';
    return createHmac('sha256', secret)
      .update(`${key}:${expires}`)
      .digest('hex');
  }

  private sanitiseFolder(folder: string): string {
    return folder
      .replace(/\\/g, '/')
      .split('/')
      .map((p) => p.replace(/[^a-zA-Z0-9_-]/g, ''))
      .filter(Boolean)
      .join('/');
  }

  /** Join + guarantee the result stays inside root (blocks path traversal). */
  private safeJoin(root: string, key: string): string {
    const full = resolve(root, normalize(key));
    if (full !== root && !full.startsWith(root + sep)) {
      throw new BadRequestException({
        message: 'Invalid file path',
        errors: [{ code: 'file', message: 'Invalid file path' }],
      });
    }
    return full;
  }

  private mimeFromExt(ext: string): string {
    const found = Object.entries(EXT_BY_MIME).find(
      ([, e]) => e === ext.toLowerCase(),
    );
    return found ? found[0] : 'application/octet-stream';
  }
}
