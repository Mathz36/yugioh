import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const INDEX_HTML_PATH = path.resolve(__dirname, '../../../client/index.html');
const MANIFEST_PATH = path.join(PUBLIC_DIR, 'manifest.webmanifest');

describe('Web App Manifest & Shortcut Icon Configuration (AAA)', () => {
  it('provides a valid manifest.webmanifest with 192x192, 512x512, maskable, and SVG icons', () => {
    // Arrange
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf-8');

    // Act
    const manifest = JSON.parse(raw) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      background_color: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };

    // Assert
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#0c0a09');
    expect(manifest.theme_color).toBe('#0c0a09');

    const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose ?? 'any'}`);
    expect(sizes).toContain('192x192:any');
    expect(sizes).toContain('512x512:any');
    expect(sizes).toContain('512x512:maskable');
    expect(sizes).toContain('any:any');

    for (const icon of manifest.icons) {
      const relative = icon.src.replace(/^\//, '');
      const fullPath = path.join(PUBLIC_DIR, relative);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }
  });

  it('links manifest, favicon.ico, PNG favicons, SVG icon, and apple-touch-icon in client/index.html', () => {
    // Arrange
    const html = fs.readFileSync(INDEX_HTML_PATH, 'utf-8');

    // Act
    const expectedHrefs = [
      '/manifest.webmanifest',
      '/icons/app/icon.svg',
      '/icons/app/favicon-32x32.png',
      '/icons/app/favicon-16x16.png',
      '/favicon.ico',
      '/icons/app/apple-touch-icon.png',
    ];

    // Assert
    expect(html).toContain('rel="manifest"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('name="apple-mobile-web-app-title"');
    expect(html).toContain('name="application-name"');
    expect(html).toContain('name="msapplication-TileImage"');

    for (const href of expectedHrefs) {
      expect(html).toContain(`href="${href}"`);
      const fullPath = path.join(PUBLIC_DIR, href.replace(/^\//, ''));
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }
  });

  it('provides a valid sw.js Service Worker for mobile PWA installation', () => {
    // Arrange
    const swPath = path.join(PUBLIC_DIR, 'sw.js');

    // Act
    const exists = fs.existsSync(swPath);
    const content = exists ? fs.readFileSync(swPath, 'utf-8') : '';

    // Assert
    expect(exists).toBe(true);
    expect(content).toContain("addEventListener('install'");
    expect(content).toContain("addEventListener('fetch'");
  });
});
