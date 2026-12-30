import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express, { Express, json, urlencoded } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppModule } from './app.module';
import { setupApp } from './setup';

/** 创建并初始化 Express 上的 Nest 应用，失败时释放实例。 */
async function bootstrap(): Promise<Express> {
  const server = express();
  server.use(json({ limit: '5mb' }), urlencoded({ limit: '5mb', extended: true }));
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    logger: ['error', 'warn', 'log'],
    abortOnError: false,
    bodyParser: false,
  });
  try {
    setupApp(app);
    await app.init();
    return server;
  } catch (error) {
    await app.close();
    throw error;
  }
}

// 并发冷启动共享同一个实例。失败后下一次请求可重新启动，不复用半初始化的路由。
let startup: Promise<Express> | undefined;
/** 并发请求共享启动任务，启动失败后允许重试。 */
function getServer() {
  return (startup ??= bootstrap().catch((error) => {
    startup = undefined;
    throw error;
  }));
}

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  getServer()
    .then((server) => {
      const port = Number(process.env.PORT) || 3200;
      server.listen(port, () => console.log('MDE Server listening on port', port));
    })
    .catch((error) => {
      console.error('Failed to bootstrap MDE Server', error);
      process.exitCode = 1;
    });
}

/** 把无服务器环境的请求交给已初始化的应用。 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const server = await getServer();
  server(req, res);
}
