# luma. — AI Social Media Studio (Demo)

A frontend-only demo SaaS app that helps small businesses plan, create and organise Instagram content with a simulated AI studio. No backend, no database, no paid APIs and no real Instagram connection. Everything runs in the browser and is saved in `localStorage`.

## Tech stack

- React 19 + TypeScript + Vite
- Tailwind CSS 3 with semantic CSS-variable colours (light and dark)
- React Router, Zustand, Framer Motion, Recharts, Lucide icons
- Static JSON seed data in `src/data/`

## Quick start

```bash
npm install
npm run dev
```

Open the URL Vite prints, usually `http://127.0.0.1:5173`.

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
| Login | Local demo sign-in with validation, show/hide password and a "keep me signed in" option. |
| Dashboard | Active-business overview with stat cards, a Recharts performance chart, upcoming schedule, AI suggestions and recent content. |
| My Business | Create, switch and edit business profiles: category, description, logo, brand colours, tone, audience, website and Instagram handle. |
| AI Post Creator | 4-step studio: brief, generated copy, caption/hashtag editing, design and preview, then save as draft, schedule or publish. |
| AI Reel Creator | 4-step studio: brief, hook and script, scenes, voiceover, music, caption, cover and an animated Reel preview. |
| Content Library | All posts and Reels across businesses with search, filters, sort, duplicate, delete, edit, status actions and previews. |
| Social Media Calendar | Month view of scheduled content per business. Drag and drop scheduled items to reschedule, open a day list and publish or edit items. |
| Instagram Manager | Simulated Instagram profile and insights for the active business, with charts and top content. No real account is connected. |
| AI Content Assistant | Chat with the mock AI for ideas, captions, hashtags, content plans and campaign ideas. Uses the active business profile as context. |
| Settings | Profile, business defaults, brand preferences, notifications, AI preferences with demo credit top-up, light/dark/system theme, and reset demo workspace. |

Shared pieces: collapsible sidebar with tooltips on desktop and a drawer on mobile, top bar search (Ctrl/Cmd + K), notifications, help guide, profile menu, business selector, toast messages and confirmation dialogs for destructive actions.

## Mock data and AI

- **Seed data** lives in `src/data/*.json`. Dates use relative tokens such as `@+2dT11:00`, which are converted to real dates on first load, so the demo always feels current. Clear the saved data with **Settings → Appearance → Reset demo workspace**.
- **Storage** is handled by `src/services/storageService.ts` under `luma:*` keys in `localStorage` (session may use `sessionStorage` when "keep me signed in" is off).
- **AI** is simulated by `src/services/mockAIService.ts`. It builds captions, hashtags, Reels, scenes and chat replies from local templates and your business/brief inputs. Nothing is sent to an external service.
- **Credits** start at 48 of 50. Each generation (post copy, Reel script, assistant reply) uses 1 credit. Top up in **Settings → AI preferences**.
- **Scheduling and publishing** are simulated state changes only. Publishing does not post to Instagram.
- **Sample images** are local SVGs in `public/samples/`. Logo uploads and overlay images are resized in the browser and stored as compressed data URLs.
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
  services/     storage, business, post, reel, calendar, mockAI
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
