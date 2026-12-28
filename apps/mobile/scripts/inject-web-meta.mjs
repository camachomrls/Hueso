/* global console, process, URL */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const indexPath = fileURLToPath(new URL('../dist/index.html', import.meta.url));

if (!existsSync(indexPath)) {
  console.error(`Missing exported HTML file: ${indexPath}`);
  process.exit(1);
}

let html = readFileSync(indexPath, 'utf8');

if (!html.includes('</head>')) {
  console.error('Missing </head> tag in dist/index.html');
  process.exit(1);
}

html = html.replace(/<html lang="[^"]*">/, '<html lang="es-MX">');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Hueso — Red de músicos en vivo</title>');
html = html.replace(/<link rel="icon" href="\/favicon\.ico"\s*\/?>/g, '');

if (!html.includes('rel="manifest"')) {
  const metaTags = [
    '    <meta name="description" content="Encuentra suplencias urgentes, explora músicos por instrumento y municipio, y coordina tocadas en México." />',
    '    <meta name="theme-color" content="#11100F" />',
    '    <link rel="manifest" href="/manifest.json" />',
    '    <link rel="icon" type="image/png" href="/favicon.png" />',
    '    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
    '    <meta name="apple-mobile-web-app-capable" content="yes" />',
    '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '    <meta name="apple-mobile-web-app-title" content="Hueso" />',
    '    <meta property="og:type" content="website" />',
    '    <meta property="og:site_name" content="Hueso" />',
    '    <meta property="og:locale" content="es_MX" />',
    '    <meta property="og:url" content="https://hueso-mx.netlify.app" />',
    '    <meta property="og:title" content="Hueso — Red de músicos en vivo" />',
    '    <meta property="og:description" content="Suplencias urgentes, directorio de músicos, disponibilidad y contrataciones directas en México." />',
    '    <meta property="og:image" content="https://hueso-mx.netlify.app/og-image.jpg" />',
    '    <meta property="og:image:width" content="1200" />',
    '    <meta property="og:image:height" content="630" />',
    '    <meta name="twitter:card" content="summary_large_image" />',
    '    <meta name="twitter:title" content="Hueso — Red de músicos en vivo" />',
    '    <meta name="twitter:description" content="Suplencias urgentes, directorio de músicos, disponibilidad y contrataciones directas en México." />',
    '    <meta name="twitter:image" content="https://hueso-mx.netlify.app/og-image.jpg" />',
  ].join('\n');

  html = html.replace('</head>', `${metaTags}\n  </head>`);
}

writeFileSync(indexPath, html, 'utf8');
console.log('Injected PWA, Apple Web App, Open Graph, and Twitter metadata into dist/index.html');
