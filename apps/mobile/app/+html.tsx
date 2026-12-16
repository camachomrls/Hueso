import { ScrollViewStyleReset } from 'expo-router/html';
import React from 'react';

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>Hueso — Suplencias y tocadas para músicos</title>
        <meta
          name="description"
          content="Encuentra y cubre suplencias urgentes, huesos y tocadas en vivo entre músicos de todo México."
        />
        <meta name="theme-color" content="#11100F" />
        <meta property="og:title" content="Hueso — Suplencias y tocadas para músicos" />
        <meta
          property="og:description"
          content="Red directa entre músicos en México para cubrir suplencias urgentes y toquines con enlace por WhatsApp."
        />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="es_MX" />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
