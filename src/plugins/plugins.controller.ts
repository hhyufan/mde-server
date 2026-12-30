import { Controller, Get, NotFoundException, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SiteAssets } from '../home/site-assets';

const docs = 'docs/plugins';
const files = new Set([
  'index.html',
  'sdk.json',
  'sdk.d.ts',
  'jsx-runtime.d.ts',
  'sdk.mjs',
  'docs-theme.js',
  'plugin-docs.js',
  'components.html',
  'components.js',
  'components.css',
  'plugin-docs.css',
  'app-icon.png',
  'brand.webp',
  'Poppins-Regular.woff2',
  'Poppins-SemiBold.woff2',
  'SourceHanSansSC-Regular.woff2',
  'JetBrainsMono-VariableFont_wght.woff2',
]);

@Controller()
export class PluginsController {
  constructor(private readonly assets: SiteAssets) {}

  @Get('api/plugins/sdk')
  manifest(@Res() response: Response) {
    return this.assets.send(response, docs + '/sdk.json');
  }

  // 站点与演示使用相同的 SDK 和文档。目录必须带末尾斜杠以便相对链接正确解析。
  @Get(['docs/plugins', 'docs/plugins/*', 'app/docs/plugins', 'app/docs/plugins/*'])
  documentation(@Req() request: Request, @Res() response: Response) {
    if (request.path.endsWith('/plugins')) {
      response.redirect(308, request.path + '/');
      return;
    }
    const name = request.path.replace(/^\/(?:app\/)?docs\/plugins\//, '') || 'index.html';
    if (!files.has(name) && !/^[a-zA-Z][a-zA-Z0-9-]*\.html$/.test(name)) throw new NotFoundException();
    return this.assets.send(response, docs + '/' + name);
  }
}
