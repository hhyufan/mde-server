import { Controller, Get, NotFoundException, Param, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { SiteAssets } from './site-assets';

const brand = new Set([
  'mokidown-icon.png',
  'mokidown-wordmark.webp',
  'app-icon.png',
  'moki-day-night-bust.png',
]);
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
  /** 通过站点资源服务统一发送静态文件。 */
  constructor(private readonly assets: SiteAssets) {}

  /** 返回站点首页。 */
  @Get()
  home(@Res() response: Response) {
    return this.assets.send(response, 'index.html');
  }

  /** 返回允许浏览器缓存一天的站点图标。 */
  @Get('favicon.ico')
  favicon(@Res() response: Response) {
    return this.assets.send(response, 'favicon.ico', 86400);
  }

  /** 按资源白名单选择品牌图片或站点脚本并设置缓存时间。 */
  @Get('assets/:name')
  asset(@Param('name') name: string, @Res() response: Response) {
    if (!brand.has(name) && !scripts.has(name)) throw new NotFoundException();
    return this.assets.send(response, name, brand.has(name) ? 86400 : 3600);
  }

  /** 打开 C# 笔记目录页。 */
  @Get('notes/csharp')
  notebook(@Res() response: Response) {
    return this.assets.send(response, 'notes/csharp/index.html');
  }

  /** 只提供笔记阅读器声明的静态资源。 */
  @Get('notes/csharp/:file')
  noteAsset(@Param('file') file: string, @Res() response: Response) {
    if (!notes.has(file)) throw new NotFoundException();
    return this.assets.send(response, 'notes/csharp/' + file);
  }

  /** 补齐演示入口尾斜杠并发送静态资源，拆分模块使用独立的冷启动请求配额。 */
  @Throttle({ default: { limit: 2400, ttl: 60_000 } })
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
