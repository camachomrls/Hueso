# Guía de Despliegue Piloto y Producción — Hueso

Stack objetivo: **Neon** (PostgreSQL) + **Render** (API Fastify) + **Netlify** (Web SPA) + **EAS Build** (Android APK).

---

## 1. Base de Datos PostgreSQL en Neon

1. Crea un proyecto nuevo en [Neon](https://neon.tech) (región recomendada: `aws-us-east-1` o `aws-us-east-2`, base `hueso`).
2. Copia la cadena de conexión **pooled** o directa con SSL (`?sslmode=require`), por ejemplo:
   ```text
   postgresql://neondb_owner:PASSWORD@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require
   ```
3. Desde tu PC local (en la raíz del monorepo), aplica el esquema y carga los catálogos oficiales de INEGI (32 estados, 2,478 municipios, 20 instrumentos, 15 géneros):
   ```powershell
   $env:DATABASE_URL="postgresql://neondb_owner:PASSWORD@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require"
   $env:DATABASE_SSL="true"
   pnpm db:migrate
   pnpm db:seed
   ```
   _(El seed es idempotente; puedes re-ejecutarlo sin duplicar filas.)_

---

## 2. Backend API en Render

1. En [Render](https://render.com), crea un **Web Service** conectado al repositorio `camachomrls/Hueso` (rama `main`):
   - **Language / Runtime:** `Node` (o `Docker` usando `render.yaml`).
   - **Root Directory:** `.` (raíz del monorepo).
   - **Build Command:**
     ```bash
     pnpm install --frozen-lockfile && pnpm --filter @hueso/shared build && pnpm --filter @hueso/api build
     ```
   - **Start Command:**
     ```bash
     pnpm --filter @hueso/api start
     ```
     _(No pongas `db:migrate:prod` ni `db:seed:prod` en el Start Command en el plan Free de Render para evitar cold starts lentos verificando los 2,478 municipios en cada reactivación. Ejecuta `pnpm db:migrate` / `pnpm db:seed` con `DATABASE_SSL=true` contra Neon solo cuando haya cambios de esquema o catálogos.)_
   - **Health Check Path:** `/health`
2. Configura las variables de entorno en Render:
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`
   - `DATABASE_URL=<tu cadena de Neon con ?sslmode=require>`
   - `DATABASE_SSL=true`
   - `JWT_ACCESS_SECRET=<secreto aleatorio de 32+ caracteres>`
   - `JWT_ACCESS_EXPIRES_IN=15m`
   - `REFRESH_TOKEN_TTL_DAYS=30`
   - `CORS_ORIGIN=https://<tu-sitio>.netlify.app` _(sin barra diagonal final; admite varios separados por coma)_
   - `WEB_APP_URL=https://<tu-sitio>.netlify.app`
   - `CLOUDINARY_CLOUD_NAME=<tu cloud name>`
   - `CLOUDINARY_API_KEY=<tu api key>`
   - `CLOUDINARY_API_SECRET=<tu api secret>` _(recomendado para persistencia permanente de avatares en el plan Free de Render)_
   - `RESEND_API_KEY=<opcional; si se omite, el enlace de recuperación se imprime en logs>`
   - `EMAIL_FROM=Hueso <no-reply@tudominio.mx>`
   - `LOG_LEVEL=info`
3. Verifica `https://<tu-api>.onrender.com/health` y `https://<tu-api>.onrender.com/docs`.

---

## 3. Cliente Web en Netlify (SPA + iOS Safari)

El repositorio incluye `netlify.toml` en la raíz y `apps/mobile/public/_redirects` (`/* /index.html 200`) para que rutas directas como `/gig/<id>` y `/reset-password?token=...` no devuelvan 404.

1. En [Netlify](https://www.netlify.com), importa `camachomrls/Hueso`:
   - **Base directory:** `.` (raíz del repo)
   - **Build command:** `pnpm --filter @hueso/shared build && pnpm --filter @hueso/mobile export:web`
   - **Publish directory:** `apps/mobile/dist`
2. Agrega la variable de entorno en **Site configuration -> Environment variables**:
   - `EXPO_PUBLIC_API_URL=https://<tu-api>.onrender.com`
3. Despliega el sitio y actualiza `CORS_ORIGIN` y `WEB_APP_URL` en Render con la URL final `https://<tu-sitio>.netlify.app`.

---

## 4. APK de Piloto en Android con EAS Build

1. Instala EAS CLI e inicia sesión:
   ```powershell
   npm install -g eas-cli
   eas login
   ```
2. En `apps/mobile`, configura `EXPO_PUBLIC_API_URL` para el perfil `preview` en Expo/EAS (`eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<tu-api>.onrender.com`).
3. Genera el APK instalable (perfil `preview` definido en `apps/mobile/eas.json`):
   ```powershell
   cd apps\mobile
   eas build --platform android --profile preview
   ```
4. Descarga el `.apk` desde el enlace de EAS y compártelo con los músicos del piloto en Chiapas y México.
