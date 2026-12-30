import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HomeController } from './home/home.controller';
import { SiteController } from './home/site.controller';
import { SiteAssets } from './home/site-assets';
import { NotesController } from './notes/notes.controller';
import { PluginsController } from './plugins/plugins.controller';

const config = ConfigModule.forRoot({ isGlobal: true });

@Module({
  imports: [
    config,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    ...(process.env.MDE_SITE_ONLY === '1'
      ? []
      : [import('./cloud.module').then(({ CloudModule }) => ({ module: CloudModule }))]),
  ],
  controllers: [HomeController, PluginsController, NotesController, SiteController],
  providers: [SiteAssets, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
