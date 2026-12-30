# MDE Server · MokiDown 站点、插件 SDK 与云同步

MDE 的云同步服务端，基于 NestJS 10 + MongoDB 8，提供账号体系与增量文档同步。**同步是可选的**：桌面端默认只写本地文件，登录并绑定后文档与设置才进入云端。

配套项目：[hhyufan/mokidown](https://github.com/hhyufan/mokidown)（桌面端） · 官网：[miaogu.xyz](https://www.miaogu.xyz/)（本服务的首页即官网，见 [src/site](src/site)）

## 功能

- **账号体系**：邮箱注册 / 登录、bcrypt 密码散列、JWT 访问令牌 + 一次性旋转 refresh token、限流（@nestjs/throttler）与 helmet 安全头
- **增量同步协议**：`fileId + rev/baseRev + mutation queue`，单文件 PUT 拉取/推送、游标增量变更、墓碑删除、SHA-256 完整性校验
- **绑定与冲突**：设备路径绑定、按版本号冲突检测（冲突由客户端双栏展示，服务端不在后台替你覆盖）
- **设置同步**：编辑器配置快照的云端读取 / 更新
- **部署形态**：本地 Node、Vercel Serverless 单函数、Docker 三种方式；健康检查端点 `GET /health`
- **官网首页**：`GET /` 返回交互式编辑器演示站点（中英双语、深浅主题）

## 站点与插件 SDK

Node.js 22 下执行 `npm ci`，设置 `MDE_SITE_ONLY=1` 后运行 `npm run start:dev` 可独立启动官网、在线演示、笔记和插件文档。此模式不注册登录或同步路由，健康检查中 database 为 disabled。默认模式保持原有 MongoDB、登录和同步功能。

- `/docs/plugins/` 与 `/app/docs/plugins/` 提供同一份开发者文档。
- `/api/plugins/sdk` 返回版本、协议、模块导出、控件和按权限分组的方法清单。清单里的相对文件路径基于 `/docs/plugins/`。
- `/docs/plugins/sdk.mjs` 是可独立导入的 ESM 模块，`/docs/plugins/sdk.d.ts` 提供核心类型声明，`/docs/plugins/jsx-runtime.d.ts` 提供 TSX 控件类型。
- 在同级 MokiDown 仓库执行 `npm run plugin:docs:sync` 更新静态站点和应用内的文档。如目录不相邻，设置 `MDE_SERVER_DIR`。在本仓库运行 `npm test` 检查各入口版本和文件是否一致。

## 快速开始

### 本地开发

```bash
npm install
cp .env.example .env   # 配置 MONGODB_URI 与 JWT_SECRET
npm run start:dev      # 默认端口 3200
```

### Docker

```bash
docker build -t mde-server .
docker run -p 3200:3200 --env-file .env mde-server
```

### Vercel

仓库已内置单 Serverless 函数部署（`src/main.ts` 同时导出 `handler`），数据库使用 MongoDB Atlas。详见 [VERCEL.md](VERCEL.md)。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `MONGODB_URI` | ✅ | MongoDB 连接串（Vercel 部署需 Atlas 等公网可达集群） |
| `JWT_SECRET` | ✅ | JWT 签名密钥，使用足够长的随机串 |
| `JWT_EXPIRES_IN` | 可选 | 访问令牌有效期，默认 `15m` |
| `CORS_ORIGINS` | 可选 | 允许的跨域来源，默认官网域名 |
| `PORT` | 可选 | 本地监听端口，默认 `3200`（Vercel 忽略） |
| `MDE_SERVER_VERSION` | 可选 | 健康检查返回的版本号 |

## API 概览

所有 `/sync` 路由均要求 JWT 鉴权，并按路由限流。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/auth/register` | 注册并返回访问令牌 |
| `POST` | `/auth/login` | 邮箱密码登录 |
| `POST` | `/auth/refresh` | 旋转 refresh token 换取新令牌 |
| `POST` | `/auth/logout` | 注销 refresh token |
| `GET` | `/auth/profile` | 当前用户信息 |
| `GET` | `/sync/manifest` | 云端文件清单（不含正文） |
| `GET` | `/sync/changes` | 按游标增量拉取变更 |
| `PUT` | `/sync/file/:fileId` | 单文件推送（按版本号） |
| `GET` | `/sync/file/:fileId` | 单文件拉取 |
| `DELETE` | `/sync/file/:fileId` | 墓碑删除 |
| `POST` | `/sync/bindings/:fileId` | 设备与本地路径绑定 |
| `GET` | `/sync/config` | 读取设置同步快照 |
| `PUT` | `/sync/config` | 更新设置同步快照 |
| `GET` | `/health` | 健康检查（含数据库状态） |

## 测试与 CI

开发与审查遵循[贡献规范](CONTRIBUTING.md)。每个自定义方法都要有中文文档注释。

```bash
npm run check:standards
npm test          # Jest + supertest
npm run build
```

向 main 推送或创建 PR 时，[CI](.github/workflows/ci.yml) 依次检查方法文档、类型、测试和构建。

## 许可证

[MIT](LICENSE) © 2026 hhyufan
