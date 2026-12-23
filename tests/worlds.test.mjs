import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'worlds');
const site = 'https://xieyaozhong.github.io/DESI/';
const slugs = ['overprint', 'two-tones', 'shells', 'lacquer', 'chalkboard', 'fourier-tea', 'butterfly-scroll', 'rule-city', 'boring-meeting', 'rose-window'];
const page = (slug) => readFileSync(join(root, slug, 'index.html'), 'utf8');

test('there are exactly ten sites, each with its own title and theme colour', () => {
  const folders = readdirSync(root).filter((name) => statSync(join(root, name)).isDirectory()).sort();
  assert.deepEqual(folders, [...slugs].sort());
  const titles = slugs.map((slug) => page(slug).match(/<title>([^<]+)<\/title>/)[1]);
  const themes = slugs.map((slug) => page(slug).match(/name="theme-color" content="(#[0-9a-f]{6})"/)[1]);
  assert.equal(new Set(titles).size, slugs.length);
  assert.equal(new Set(themes).size, slugs.length);
});

for (const slug of slugs) {
  test(`${slug}: scripts parse`, () => {
    const scripts = [...page(slug).matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scripts.length, 1);
    new Script(scripts[0][1], { filename: `${slug}/index.html` });
  });

  test(`${slug}: loads nothing from another host, and every local file exists`, () => {
    const html = page(slug);
    const loaded = [
      ...[...html.matchAll(/<(?:script|img|iframe|source)[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/<link[^>]*\shref="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]),
    ].filter((ref) => !ref.startsWith('data:') && !ref.startsWith('#') && !ref.startsWith('%23'));
    assert.ok(loaded.length > 0);
    for (const ref of loaded) {
      assert.doesNotMatch(ref, /^(https?:)?\/\//, ref);
      assert.ok(existsSync(join(root, slug, ref)), `${slug}/${ref} is missing`);
    }
  });

  test(`${slug}: can be shared, credits DESI and respects reduced motion`, () => {
    const html = page(slug);
    assert.match(html, /<html lang="zh-Hant">/);
    assert.match(html, /name="description" content="[^"]{20,}"/);
    assert.ok(html.includes(`content="${site}worlds/${slug}/cover.jpg"`));
    assert.ok(statSync(join(root, slug, 'cover.jpg')).size > 20_000);
    assert.ok(html.includes(`<a href="${site}#`));
    assert.match(html, /prefers-reduced-motion/);
    assert.match(html, /class="skip"/);
    assert.equal((html.match(/<h1/g) ?? []).length, 1);
  });

  test(`${slug}: Chinese text uses full-width punctuation`, () => {
    const text = page(slug).replace(/<style>[\s\S]*?<\/style>/g, '');
    const found = text.match(/[\u4e00-\u9fff][,:;?!]/g) ?? [];
    assert.deepEqual(found, []);
  });
}
