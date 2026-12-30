import { Controller, Get, NotFoundException, Param, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { SiteAssets } from './site-assets';

const brand = new Set(['mokidown-icon.png', 'mokidown-wordmark.webp', 'app-icon.png']);
const scripts = new Set(['home.css', 'home.js', 'home-next.js', 'moki-site.css', 'moki-site.js']);
const notes = new Set([
  'notes.css',
  'notes.js',
  'markdown-preview.css',
  'notes-viewer.js',
  'notes-viewer.css',
  'notes-tokens.css',
]);

@Controller()
export class SiteController {
  constructor(private readonly assets: SiteAssets) {}

  @Get()
  home(@Res() response: Response) {
    return this.assets.send(response, 'index.html');
  }

  @Get('favicon.ico')
  favicon(@Res() response: Response) {
    return this.assets.send(response, 'favicon.ico', 86400);
  }

  @Get('assets/:name')
  asset(@Param('name') name: string, @Res() response: Response) {
    if (!brand.has(name) && !scripts.has(name)) throw new NotFoundException();
    return this.assets.send(response, name, brand.has(name) ? 86400 : 3600);
  }

  @Get('notes/csharp')
  notebook(@Res() response: Response) {
    return this.assets.send(response, 'notes/csharp/index.html');
  }

  @Get('notes/csharp/:file')
  noteAsset(@Param('file') file: string, @Res() response: Response) {
    if (!notes.has(file)) throw new NotFoundException();
    return this.assets.send(response, 'notes/csharp/' + file);
  }

  @Get(['app', 'app/*'])
  demo(@Req() request: Request, @Res() response: Response) {
    if (request.path === '/app') {
      response.redirect(308, '/app/');
      return;
    }
    const name = request.params[0] || 'index.html';
    return this.assets.send(response, 'app/' + name);
  }
}
