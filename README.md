# luma. — AI Social Media Studio (Demo)

A SaaS app that helps small businesses plan, create and organise Instagram content with a simulated AI studio.

**Phases 1-3 (current):** sign-in, business profiles, products, image uploads, content (posts and reels) and AI text generation use the real ASP.NET Core API in `D:\Luma-API` (SQL Server + EF Core, ASP.NET Identity + JWT). Uploaded logos and product images are stored in the API's `wwwroot/uploads` folder. AI copy, Reel scripts and assistant replies come from Gemini or Groq through the API, with server-side credits and usage logs. If the API is offline, the demo details open a local browser workspace instead.

**Still simulated:** publishing, Instagram insights and calendar logic. No real Instagram connection.

## Tech stack

- React 19 + TypeScript + Vite
- Tailwind CSS 3 with semantic CSS-variable colours (light and dark)
- React Router, Zustand, Framer Motion, Recharts, Lucide icons
- Static JSON seed data in `src/data/`

## Quick start

1. Start the API first (see `D:\Luma-API\README.md`):

```bash
cd D:\Luma-API\Luma.Api
dotnet run
```

2. Start the frontend:

```bash
npm install
npm run dev
```

Open the URL Vite prints, usually `http://127.0.0.1:5173`. The API URL defaults to `http://localhost:5066`; set `VITE_API_URL` to change it.

Other scripts:

```bash
npm run build     # type-check and create a production build in dist/
npm run preview   # serve the production build locally
```

Requires Node.js 20 or newer.

## Demo sign-in

| Field    | Value          |
| -------- | -------------- |
| Email    | `demo@luma.app` |
| Password | `demo1234`     |

The login form is pre-filled, and **Explore the demo instantly** skips the form.

## What is inside

| Page | What it does |
| --- | --- |
| Login | Real sign-in against `/api/auth/login` (JWT). Falls back to the local demo if the API is offline. Show/hide password and "keep me signed in" work as before. |
| Dashboard | Active-business overview with stat cards, a Recharts performance chart, upcoming schedule, AI suggestions and recent content. |
| My Business | Create, switch and edit business profiles. When signed in with the API, profiles are saved on the server per user (`/api/businesses`) and uploaded logos go to the API (`/api/media`). Category, description, logo, brand colours, tone, audience, website and Instagram handle. |
| Products | Product catalogue per business: name, category, price and currency, SKU, description, active flag and an uploaded product image. Saved to `/api/businesses/{id}/products` when signed in with the API. |
| AI Post Creator | 4-step studio: brief, generated copy, caption/hashtag editing, design and preview, then save as draft, schedule or publish. Copy comes from `/api/ai/post-copy` when signed in with the API. |
| AI Reel Creator | 4-step studio: brief, hook and script, scenes, voiceover, music, caption, cover and an animated Reel preview. Script comes from `/api/ai/reel` when signed in with the API. |
| Content Library | All posts and Reels across businesses with search, filters, sort, duplicate, delete, edit, status actions and previews. Saved to `/api/content` when signed in with the API. |
| Social Media Calendar | Month view of scheduled content per business. Drag and drop scheduled items to reschedule, open a day list and publish or edit items. |
| Instagram Manager | Simulated Instagram profile and insights for the active business, with charts and top content. No real account is connected. |
| AI Content Assistant | Chat with Luma AI for ideas, captions, hashtags, content plans and campaign ideas. Uses `/api/ai/chat` with the active business profile as context when signed in with the API. |
| Settings | Profile, business defaults, brand preferences, notifications, AI preferences with demo credit top-up, light/dark/system theme, and reset demo workspace. |

Shared pieces: collapsible sidebar with tooltips on desktop and a drawer on mobile, top bar search (Ctrl/Cmd + K), notifications, help guide, profile menu, business selector, toast messages and confirmation dialogs for destructive actions.

## Mock data and AI

- **Seed data** lives in `src/data/*.json`. Dates use relative tokens such as `@+2dT11:00`, which are converted to real dates on first load, so the demo always feels current. Clear the saved data with **Settings → Appearance → Reset demo workspace**.
- **Storage**: businesses, products, posts and reels are saved to the API when signed in. `src/services/storageService.ts` keeps a local cache in `localStorage` under `luma:*` keys (session may use `sessionStorage` when "keep me signed in" is off). In local demo mode, everything stays in the browser.
- **First API sign-in for the demo user**: if the server has no content yet, the sample posts and reels are uploaded once and linked to the demo businesses.
- **AI** goes through `src/services/aiService.ts`. In API mode it calls `/api/ai/*` on the server, which uses Gemini first and Groq as fallback. API keys stay on the server only. If no key is set, the AI pages show a clear "not configured" banner and the buttons are disabled. In local demo mode (API offline) the local template mock `src/services/mockAIService.ts` is used and marked as demo.
- **Credits** start at 48 of 50 and are kept on the server in API mode (`CreditLedgerEntries`). Each successful generation uses 1 credit; failed generations do not. In local demo mode credits are simulated in the browser and can be topped up in **Settings → AI preferences**.
- **Scheduling and publishing** are simulated state changes only. Publishing does not post to Instagram.
- **Sample images** are local SVGs in `public/samples/`. Logos and product images upload to the API when signed in. Overlay images in Post Creator and Reel Creator are still resized in the browser and stored as data URLs.
- **Simulated features** are marked in the UI where relevant (Instagram Manager, AI studio and credits).

## Project structure

```
src/
  components/
    creative/   PostCreative, InstagramPreviewCard, ReelCover, ReelPlayer
    layout/     Sidebar, Topbar, AppLayout
    ui/         Button, Select, Modal, ConfirmDialog, ToastHost, Badge, Toggle, ...
  data/         seed JSON (businesses, posts, reels, calendar, instagram, ...)
  hooks/        useClickOutside
  lib/          constants, navigation, utils
  pages/        one file per route
  services/     apiClient, authService, businessApi, productApi, mediaApi, contentApi, storage, business, post, reel, calendar, mockAI
  store/        useAppStore (Zustand)
  types/        shared TypeScript types
```

## Replacing the mock AI later

All AI features call the `AIProvider` interface in `src/types/index.ts`:

```ts
interface AIProvider {
  generatePostCopy(brief: PostBrief): Promise<GeneratedPostCopy>;
  generateReel(brief: ReelBrief): Promise<GeneratedReel>;
  chat(message: string, context: ChatContext): Promise<string>;
}
```

To use a real model, create a new provider that implements these three methods and swap the `mockAI` import for it. The pages already handle loading states, errors and credit spending, and no UI changes are needed.

## Notes

- This is a demo, so data is per browser and per device. Clearing site data resets the workspace.
- No real Instagram login is used or requested anywhere.
