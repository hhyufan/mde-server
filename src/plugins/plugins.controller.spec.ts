import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { readFile } from 'node:fs/promises';

describe('MokiDown site without cloud storage', () => {
  const previousMode = process.env.MDE_SITE_ONLY;
  let app: INestApplication;
  beforeAll(async () => {
    process.env.MDE_SITE_ONLY = '1';
    const { AppModule } = await import('../app.module');
    app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    await app.init();
  });
  afterAll(async () => {
    if (previousMode === undefined) delete process.env.MDE_SITE_ONLY;
    else process.env.MDE_SITE_ONLY = previousMode;
    await app?.close();
  });
  /** 使用当前测试应用的 HTTP 服务请求文档资源。 */
  const get = (url: string) => request(app.getHttpServer()).get(url);

  it('serves the site and demo independently of MongoDB', async () => {
    const home = await get('/').expect(200).expect('Content-Type', /html/);
    expect(home.text).toContain('data-moki-features');
    expect(home.text).toContain('/app/index.html');
    const gallery = new Set([...home.text.matchAll(/data-(?:image|dark)="([\w-]+)"/g)].map(match => match[1]));
    expect(gallery.size).toBeGreaterThan(0);
    for (const name of gallery)
      await get('/app/showcase/' + name + '.webp').expect(200).expect('Content-Type', /webp/);
    await get('/assets/home.css').expect(200).expect('Content-Type', /css/);
    await get('/app').expect(308).expect('Location', '/app/');
    const demo = await get('/app/').expect(200).expect('Content-Type', /html/);
    const entry = demo.text.match(/src="\.\/(assets\/[^"]+\.js)"/)?.[1];
    expect(entry).toBeDefined();
    await get('/app/' + entry).expect(200).expect('Content-Type', /javascript/);
    await get('/notes/csharp/').expect(200);
    const { body } = await get('/health').expect(200);
    expect(body.services.database).toBe('disabled');
    await get('/sync/changes').expect(404);
  });

  it('serves matching SDK metadata, declarations and browser module in both routes', async () => {
    const { body } = await get('/api/plugins/sdk').expect(200);
    expect(body.apiVersion).toBe(1);
    expect(body.exports).toEqual(
      expect.arrayContaining(['plugin', 'command', 'on', 'service', 'view', 'jsx', 'definePlugin']),
    );
    expect(
      body.capabilities.flatMap((item: { methods: { path: string }[] }) =>
        item.methods.map(({ path }) => path),
      ),
    ).toContain('customEditors.registerView');
    for (const base of ['/docs/plugins', '/app/docs/plugins']) {
      await get(base)
        .expect(308)
        .expect('Location', base + '/');
      const index = await get(base + '/').expect(200).expect('Cache-Control', /max-age=0/);
      expect(index.text).toContain('SDK ' + body.version);
      await get(base + '/plugin-docs.css').expect('Content-Type', /text\/css/).expect('Cache-Control', /max-age=0/);
      expect(index.text).toContain('创建第一个插件');
      await get(base + '/practice.js').expect(404);
      const structure = await get(base + '/structure.html').expect(200);
      expect(structure.text).toContain('id="entry"');
      expect(structure.text).toContain('data-file="src/index.ts"');
      expect(structure.text).toContain('data-file="src/index.js"');
      expect(structure.text).toContain('class="source-switch"');
      await get(base + '/api.html').expect(200).expect(/api-filter/);
      const example = await get(base + '/component-Button.html').expect(200).expect(/catalog-entry/);
      // 按页面实际使用的版本地址验证，新增脚本遗漏在允许列表外时立即报错。
      const urls = Array.from(
        String(example.text).matchAll(/(?:href|src)="\.\/([^"]+\.(?:css|js)\?v=[\da-f]+)"/g),
        match => match[1],
      );
      expect(urls).toContainEqual(expect.stringMatching(/^docs-theme\.js\?v=/));
      for (const url of urls) {
        await get(base + '/' + url)
          .expect(200)
          .expect('Cache-Control', /max-age=86400/)
          .expect('Content-Type', url.includes('.css?') ? /text\/css/ : /javascript/);
      }
      await get(base + '/components.html').expect(200).expect(/组件/);
      await get(base + '/components.js').expect(200).expect('Content-Type', /javascript/);
      await get(base + '/example-worker.js').expect(200).expect('Content-Type', /javascript/);
      await get(base + '/moki-status-empty.png').expect(200).expect('Content-Type', /image\/png/);
      await get(base + '/components.css').expect(200).expect('Content-Type', /css/);
      const sdk = await get(base + '/sdk.mjs')
        .expect(200)
        .expect('Content-Type', /javascript/);
      expect(sdk.text).toContain(body.version);
      const types = await get(base + '/sdk.d.ts')
        .expect(200)
        .expect('Content-Type', /text\/plain/);
      expect(types.text).toContain('registerView(');
      await get(base + '/jsx-runtime.d.ts')
        .expect(200)
        .expect(/IntrinsicElements/);
      await get(base + '/sdk.json').expect(200, body);
    }
  }, 30_000);

  it('does not serve unknown SDK assets or nested paths', async () => {
    await get('/docs/plugins/package.json').expect(404);
    await get('/docs/plugins/dir/sdk.json').expect(404);
    await get('/app/docs/plugins/missing.js').expect(404);
    await get('/assets/nonexistent').expect(404);
  });

  it('checks the deployed and bundled copies against the same SDK source', async () => {
    for (const name of ['sdk.json', 'sdk.d.ts', 'jsx-runtime.d.ts', 'sdk.mjs', 'docs-theme.js', 'plugin-docs.js', 'plugin-docs.css', 'index.html', 'components.html', 'components.css', 'components.js', 'example-worker.js', 'structure.html', 'commands.html', 'component-Button.html', 'api.html']) {
      const canonical = await readFile('public/docs/plugins/' + name, 'utf8');
      for (const root of ['public/app', 'src/site', 'src/site/app']) {
        const copy = await readFile(root + '/docs/plugins/' + name, 'utf8');
        expect(copy.replaceAll('\r\n', '\n')).toBe(canonical.replaceAll('\r\n', '\n'));
      }
    }
  }, 30_000);
});
