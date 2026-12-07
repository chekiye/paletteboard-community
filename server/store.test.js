import test from 'node:test';
import assert from 'node:assert/strict';
import { validateData } from './store.js';
import { migrate } from './migrate.js';
import { mergeSunpanel } from './sunpanel-migrate.js';
import { parseFeed } from './rss.js';

const base = () => ({ version: 1, groups: [{ id: 'g', name: '常用', kind: 'service' }], links: [{ id: 'a', groupId: 'g', name: 'Emby', url: 'http://192.168.1.10:8096', favorite: true }], widgets: [{ type: 'weather', size: 'small' }], preferences: { minimalIds: ['a', 'invalid'] } });

test('validates and normalizes a complete navigation configuration', () => {
  const result = validateData(base());
  assert.equal(result.groups[0].color, '#87a78f');
  assert.equal(result.links[0].url, 'http://192.168.1.10:8096');
  assert.deepEqual(result.preferences.minimalIds, ['a']);
  assert.equal(result.preferences.mode, 'workspace');
});

test('rejects dangerous URL schemes, invalid groups, and duplicate IDs', () => {
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'not a url']) {
    const data = base(); data.links[0].url = url;
    assert.throws(() => validateData(data), /网址或分组无效/);
  }
  const missing = base(); missing.links[0].groupId = 'missing';
  assert.throws(() => validateData(missing));
  const duplicate = base(); duplicate.links.push({ ...duplicate.links[0] });
  assert.throws(() => validateData(duplicate), /项目 ID 重复/);
});

test('accepts every built-in theme id and falls back for unknown ones', () => {
  for (const theme of ['fresh', 'dark', 'chalk', 'glass', 'glass-night', 'immersive', 'immersive-vivid', 'macos']) {
    const data = base();
    data.preferences = { theme };
    assert.equal(validateData(data).preferences.theme, theme);
  }
  const fallback = base();
  fallback.preferences = { theme: 'neon' };
  assert.equal(validateData(fallback).preferences.theme, 'fresh');
  const legacy = base();
  legacy.preferences = { theme: 'color' };
  const migrated = validateData(legacy);
  assert.equal(migrated.preferences.theme, 'fresh');
  assert.equal(migrated.preferences.accents.fresh, '#87a5da');
});

test('keeps per-theme accents and paints for ids registered by the marketplace catalog', () => {
  const data = base();
  data.preferences = { theme: 'fresh', accents: { fresh: '#7dab8d' }, paints: { fresh: { background: '#f6f8f5', text: '#1f2430' } } };
  const result = validateData(data);
  assert.equal(result.preferences.accents.fresh, '#7dab8d');
  assert.deepEqual(result.preferences.paints.fresh, { background: '#f6f8f5', text: '#1f2430' });
  // A marketplace-registered scene id is not known to the store yet; its keys
  // must survive a round trip so switching back to it does not lose choices.
  const scene = base();
  scene.preferences = { theme: 'handheld', accents: { handheld: '#e60012' }, paints: { handheld: { background: '#101318' } } };
  const sceneResult = validateData(scene);
  assert.equal(sceneResult.preferences.theme, 'fresh');
  assert.equal(sceneResult.preferences.accents.handheld, '#e60012');
  assert.deepEqual(sceneResult.preferences.paints.handheld, { background: '#101318' });
});

test('keeps appearance light by default and accepts dark', () => {
  assert.equal(validateData(base()).preferences.appearance, 'light');
  const dark = base();
  dark.preferences = { theme: 'fresh', appearance: 'dark' };
  assert.equal(validateData(dark).preferences.appearance, 'dark');
  const invalid = base();
  invalid.preferences = { theme: 'fresh', appearance: 'neon' };
  assert.equal(validateData(invalid).preferences.appearance, 'light');
});

test('migrates standalone atmosphere themes into base theme plus atmosphere', () => {
  const cases = {
    tide: ['immersive', 'tide'],
    mural: ['immersive', 'mural'],
    'fresh-mural': ['fresh', 'mural'],
    'glass-tide': ['glass', 'tide'],
    'glass-mural': ['glass', 'mural'],
    'immersive-vivid-mural': ['immersive-vivid', 'mural'],
  };
  for (const [legacy, [theme, atmosphere]] of Object.entries(cases)) {
    const data = base();
    data.preferences = { theme: legacy };
    const result = validateData(data);
    assert.equal(result.preferences.theme, theme);
    assert.equal(result.preferences.atmospheres[theme], atmosphere);
  }
});

test('keeps accent choices per theme and migrates legacy accent keys', () => {
  const data = base();
  data.preferences = { theme: 'fresh', accents: { fresh: '#c992a5', immersive: '#6f8f8a', color: '#87a5da', invalid: '#ffffff' } };
  const result = validateData(data);
  assert.equal(result.preferences.accents.fresh, '#c992a5');
  assert.equal(result.preferences.accents.immersive, '#6f8f8a');
  assert.equal(result.preferences.accents.color, undefined);
  const legacy = base();
  legacy.preferences = { theme: 'mural', accents: { mural: '#8a7a6f', immersive: '#6f8f8a' } };
  const migrated = validateData(legacy);
  assert.equal(migrated.preferences.theme, 'immersive');
  assert.equal(migrated.preferences.atmospheres.immersive, 'mural');
  assert.equal(migrated.preferences.accents.immersive, '#8a7a6f');
});

test('keeps atmospheres per theme, only supported values, and infers macOS wallpaper intent', () => {
  const data = base();
  data.preferences = { theme: 'immersive', atmospheres: { immersive: 'tide', fresh: 'tide', chalk: 'mural', dark: 'none', bogus: 'mural' } };
  assert.deepEqual(validateData(data).preferences.atmospheres, { immersive: 'tide', fresh: 'tide' });
  const macos = base();
  macos.preferences = { theme: 'macos', muralWallpapers: { macos: 'daily' } };
  assert.deepEqual(validateData(macos).preferences.atmospheres, { macos: 'mural' });
  assert.equal(validateData(macos).preferences.muralWallpapers, undefined);
  const plain = base();
  plain.preferences = { theme: 'macos' };
  assert.equal(validateData(plain).preferences.atmospheres, undefined);
});

test('keeps per-theme mural library selections only', () => {
  const data = base();
  data.preferences = { theme: 'fresh', muralWallpapers: { 'fresh-mural': 'wp-2f0c1c4e-8f2a-4a0e-9a1c-3d7f1b2c4d5e', mural: 'mwyx98a5', invalid: 'x y', glass: 42 } };
  const result = validateData(data);
  assert.equal(result.preferences.theme, 'fresh');
  assert.deepEqual(result.preferences.muralWallpapers, { fresh: 'wp-2f0c1c4e-8f2a-4a0e-9a1c-3d7f1b2c4d5e', immersive: 'mwyx98a5' });
  const empty = base();
  empty.preferences = { theme: 'fresh', muralWallpapers: {} };
  assert.equal(validateData(empty).preferences.muralWallpapers, undefined);
});

test('keeps Dock applications ordered, unique, valid, and bounded', () => {
  const data = base();
  data.links.push({ id: 'b', groupId: 'g', name: 'Second', url: 'http://192.168.1.10:5000' });
  data.preferences.dockIds = ['b', 'a', 'b', 'invalid', 42];
  assert.deepEqual(validateData(data).preferences.dockIds, ['b', 'a']);
  const overflow = base();
  overflow.links = Array.from({ length: 14 }, (_, index) => ({ id: `link-${index}`, groupId: 'g', name: `Link ${index}`, url: `http://192.168.1.10:${8000 + index}` }));
  overflow.preferences.dockIds = overflow.links.map((link) => link.id);
  assert.equal(validateData(overflow).preferences.dockIds.length, 12);
  assert.deepEqual(validateData(base()).preferences.dockIds, []);
});

test('keeps card colors isolated per theme and migrates legacy colors', () => {
  const data = base();
  data.links[0].themeColors = { dark: '#000000', immersive: '#7dab8d', invalid: '#ffffff', chalk: 'not-a-color' };
  const result = validateData(data);
  assert.deepEqual(result.links[0].themeColors, { dark: '#000000', immersive: '#7dab8d' });
  assert.equal(result.links[0].color, undefined);

  const legacyLink = base();
  legacyLink.links[0].color = '#87a5da';
  assert.equal(validateData(legacyLink).links[0].themeColors.fresh, '#87a5da');

  const legacyWidget = base();
  legacyWidget.widgets[0].color = '#000000';
  const migratedWidget = validateData(legacyWidget).widgets[0];
  assert.equal(migratedWidget.themeColors.dark, '#000000');
  assert.equal(migratedWidget.themeColors.fresh, undefined);
  assert.equal(migratedWidget.color, undefined);

  const empty = base();
  empty.links[0].themeColors = {};
  assert.equal(validateData(empty).links[0].themeColors, undefined);
});

test('supports dual network addresses, themes, and sidebar preferences', () => {
  const data = base();
  // New model: `url` is the default address, `lanUrl` the optional LAN override.
  data.links[0].url = 'https://emby.example.com';
  data.links[0].lanUrl = 'http://192.168.1.10:8096';
  data.links[0].preferredNetwork = 'public';
  data.links[0].cardSize = 'large';
  data.preferences = { theme: 'dark', sidebarCollapsed: true, fontScale: 6 };
  const result = validateData(data);
  assert.equal(result.links[0].url, 'https://emby.example.com');
  assert.equal(result.links[0].lanUrl, 'http://192.168.1.10:8096');
  assert.equal(result.links[0].preferredNetwork, 'public');
  assert.equal(result.links[0].cardSize, '2x4');
  assert.equal(result.preferences.theme, 'dark');
  assert.equal(result.preferences.sidebarCollapsed, true);
  assert.equal(result.preferences.fontScale, 6);
  data.links[0].lanUrl = 'javascript:alert(1)';
  data.preferences.fontScale = 9;
  const normalized = validateData(data);
  assert.equal(normalized.links[0].lanUrl, undefined);
  assert.equal(normalized.preferences.fontScale, 4);
});

test('hidden spaces and groups survive a round-trip and reject junk', () => {
  const data = base();
  data.preferences = { ...data.preferences, hiddenSpaces: ['music-space', 'not-a-space'] };
  data.groups[0].hidden = true;
  const result = validateData(data);
  assert.deepEqual(result.preferences.hiddenSpaces, ['music-space'], 'only known built-in spaces are kept');
  assert.equal(result.groups[0].hidden, true, 'a hidden group keeps its flag');
  // Re-validating the output must be stable (the client saves what it loaded).
  const again = validateData(result);
  assert.deepEqual(again.preferences.hiddenSpaces, ['music-space']);
  assert.equal(again.groups[0].hidden, true);
  // No hidden flags means no stray fields in the saved data.
  const plain = validateData(base());
  assert.equal(plain.preferences.hiddenSpaces, undefined);
  assert.equal(plain.groups[0].hidden, undefined);
});

test('keeps uploaded group logo paths intact instead of truncating them', () => {
  const data = base();
  // The upload endpoint returns `/api/icons/<uuid>.png` (51 characters).
  const logo = '/api/icons/123e4567-e89b-42d3-a456-426614174000.png';
  assert.equal(logo.length, 51);
  data.groups[0].icon = logo;
  const result = validateData(data);
  assert.equal(result.groups[0].icon, logo, 'a saved group logo must survive refresh');
  assert.equal(validateData(result).groups[0].icon, logo, 're-saving keeps the same path');
});

test('migrates legacy publicUrl data into default + LAN addresses', () => {
  // Legacy shape: `url` held the LAN address, `publicUrl` the public domain.
  const data = base();
  data.links[0].publicUrl = 'https://emby.example.com';
  const result = validateData(data);
  assert.equal(result.links[0].url, 'https://emby.example.com');
  assert.equal(result.links[0].lanUrl, 'http://192.168.1.10:8096');
  assert.equal(result.links[0].publicUrl, undefined);
  // An unusable legacy public address is dropped, leaving the LAN address as default.
  const bad = base();
  bad.links[0].publicUrl = 'javascript:alert(1)';
  const normalized = validateData(bad);
  assert.equal(normalized.links[0].url, 'http://192.168.1.10:8096');
  assert.equal(normalized.links[0].lanUrl, undefined);
});

test('migrates only unambiguous public addresses from Sun-Panel', () => {
  const data = base();
  const result = mergeSunpanel(data, [
    { id: 1, lan_url: 'http://192.168.1.10:8096/', url: 'https://emby.example.com' },
    { id: 2, lan_url: 'http://192.168.1.10:8096', url: 'https://other.example.com' },
  ]);
  assert.equal(result.matched.length, 0);
  assert.equal(result.skipped.length, 1);
  assert.equal(data.links[0].url, 'http://192.168.1.10:8096');
  assert.equal(data.links[0].lanUrl, undefined);
  const unique = mergeSunpanel(data, [{ id: 3, lan_url: 'http://192.168.1.10:8096/', url: 'https://emby.example.com' }]);
  assert.equal(unique.matched.length, 1);
  assert.equal(data.links[0].url, 'https://emby.example.com');
  assert.equal(data.links[0].lanUrl, 'http://192.168.1.10:8096');
  assert.equal(data.links[0].preferredNetwork, 'lan');
});

test('parses RSS and Atom entries without allowing doctype content', () => {
  const feed = parseFeed('<?xml version="1.0"?><rss><channel><title>My Blog</title><item><title><![CDATA[New release]]></title><link>https://example.com/post</link><pubDate>Wed, 26 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>');
  assert.equal(feed.title, 'My Blog');
  assert.equal(feed.entries[0].title, 'New release');
  assert.equal(feed.entries[0].url, 'https://example.com/post');
  assert.throws(() => parseFeed('<!DOCTYPE foo><rss></rss>'), /格式不支持/);
});

test('migrates homepage services and bookmarks without widget credentials', () => {
  const data = migrate(
    [{ 常用: [{ Emby: { href: 'http://nas:8096', icon: 'emby.png', description: '影视', widget: { key: 'secret' } } }] }],
    [{ AI: [{ Kimi: [{ abbr: 'K', href: 'https://kimi.example/' }] }] }],
  );
  assert.equal(data.groups.length, 2);
  assert.equal(data.links.length, 2);
  assert.equal(data.links[0].pinned, true);
  assert.equal(data.links[1].abbr, 'K');
  assert.equal(JSON.stringify(data).includes('secret'), false);
});
