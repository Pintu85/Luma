# AI content roadmap

Goal: AI Instagram and Facebook posts and Reels that a small business owner can actually post.
Luma serves every kind of small business (Shopify and WooCommerce sellers, clothing brands, cafes,
salons, studios, service providers), never one niche. Business-type behaviour lives in data
(playbooks), not code, and a generic fallback always exists.

Work is on branch `ai-playbooks` in both repos: frontend (`Luma`) and API (`Luma-API`, in `backend/`).

## Status

| Step | What | Status |
| --- | --- | --- |
| 1 | Product-aware generation: pick a product, the server loads its facts | Done |
| 2 | Content playbooks per business type: post types, Reel formats, voice, CTAs, hashtags | Done |
| 3 | Richer Reel templates and shot lists | Partly covered by step 2 (beats per format) |
| 4 | Refine with feedback, and brand voice from approved captions | Done |
| 5 | Vision: the AI looks at the product photo | Built and unit-tested, **not yet verified with a real photo** |

## What each step does

### 1. Product-aware generation
- The owner picks a product from the Luma catalogue (manual, DummyJSON, Shopify or WooCommerce imports)
  or a synced Shopify product.
- The browser sends only a reference (`offering: { source, id }`). `OfferingResolver` loads the name,
  price, variants, tags and description on the server, scoped to the business.
- The prompt says that anything not listed is unknown, so the AI does not invent sourcing,
  materials or offers.

### 2. Content playbooks
- `backend/Luma.Api/Integrations/Ai/Playbooks/playbooks.json` (embedded resource). Playbooks:
  fashion, food, beauty, fitness, services, ecommerce, generic.
- `PlaybookCatalog` suggests one from the business category, then the description, then
  "online store" when Shopify is connected, else generic. Keywords match whole words and plurals.
- `GET /api/ai/playbooks?businessId=` returns the catalogue and the suggestion. Prompt guidance
  stays on the server.
- To add a business type, add an entry to the JSON. No code change.

### 4. Refine and brand voice
- "Not quite right?" panel (`src/components/creative/RefinePanel.tsx`): one-tap changes
  (Shorter, More premium, Hinglish, Punchier hook and others) or a typed request. The current
  version is sent, so the AI edits it instead of starting over. Honesty rules still win.
- Brand voice (`BrandVoice.cs`): up to 3 recent scheduled or published captions for the business
  are style examples. Drafts are never used. Settings has a "Learn my brand voice" toggle.

### 5. Vision
- `ProductImageLoader.cs` accepts a data URL, the user's own upload (`/uploads/{userId}/...`,
  resolved path checked), or a public HTTPS image. Remote fetches use the `ProductImages` HTTP
  client: no proxy, and every connection must reach a public IP (blocks private ranges, loopback,
  link-local and cloud metadata). Bytes are sniffed for JPEG, PNG or WebP, up to 4 MB.
- Gemini gets the photo as inline data. Providers without vision (Groq) get a text-only prompt.
- Responses include `photoNote` (feedback on the photo) and `usedPhoto`.
- UI: "Let AI look at the product photo" checkbox on the selected product, and an
  "About your photo" card in step 2.

## Next steps
1. Verify step 5 end to end: run the API and Vite, add a product with a real JPEG, PNG or WebP
   photo, generate a post, and check that the captions describe only visible details, that
   `photoNote` appears, and that `usedPhoto` is true. Then check the card in the UI.
2. Step 3: richer Reel templates and shot lists, or whatever matters most next.
3. Before real customers: move to paid AI tiers (free tiers have rate limits, change models, and
   Google may use free-tier prompts for training). The credit system already supports passing on cost.

## Known issues (not caused by this work)
- `AiFailureTests` (2 tests) expect no AI keys but read the real keys from `.env`, so each test
  run makes a real Gemini call.
- `src/store/spendCredit.test.ts` sets `authMode` but not `dataMode`, so it fails.
- In offline demo mode only the generic playbook is available and the mock AI ignores refine
  requests and photos.

## Resuming on another machine
1. Check out `ai-playbooks` in both repos.
2. Copy `backend/Luma.Api/.env` (AI keys; not in git) and run `npm install`.
3. Start the API (`backend/Luma.Api`: `dotnet run`) and the frontend (`npm run dev`).
