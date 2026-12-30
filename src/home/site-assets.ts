import { Injectable, NotFoundException } from '@nestjs/common';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Response } from 'express';

const PUBLIC = join(process.cwd(), 'public');
const SITE = join(__dirname, '..', 'site');

@Injectable()
export class SiteAssets {
  /** 只接收站点内相对资源路径。部署时优先使用未经过编译器转换的 public 副本。 */
  async send(response: Response, name: string, maxAge = 0): Promise<void> {
    const parts = name.split('/');
    if (parts.some((part) => !part || part.startsWith('.') || /[\\:%?#\x00-\x1f]/.test(part)))
      throw new NotFoundException();
    for (const root of [PUBLIC, SITE]) {
      const file = join(root, name);
      const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
        return null;
      });
      if (!info?.isFile()) continue;
      response.setHeader(
        'Cache-Control',
        maxAge
          ? 'public, max-age=' + maxAge + ', stale-while-revalidate=86400'
          : 'public, max-age=0, must-revalidate',
      );
      if (name.endsWith('.d.ts')) response.type('text/plain');
      if (name.endsWith('.mjs')) response.type('application/javascript');
      response.sendFile(file, { cacheControl: false });
      return;
    }
    throw new NotFoundException();
  }
}
