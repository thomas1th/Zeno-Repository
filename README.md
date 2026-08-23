<div align="center">
  <img src="icons/icon-192.png" alt="Zeno icon" width="80" height="80" />
  <h1>Zeno</h1>
  <p><strong>Visual fashion discovery for Egyptian stores</strong></p>
  <p>Search for the piece, not the words.</p>
</div>

<p align="center">
  <a href="https://shopzeno.vercel.app/"><img alt="Open the live app" src="https://img.shields.io/badge/Open%20app-FF7A59?style=flat-square" /></a>
  <a href="https://github.com/thomas1th/Zeno-PWA/issues"><img alt="Report an issue" src="https://img.shields.io/badge/Issues-GitHub-24292F?style=flat-square&logo=github&logoColor=white" /></a>
  <a href="ANALYTICS.md"><img alt="Read analytics notes" src="https://img.shields.io/badge/Analytics-Notes-10B981?style=flat-square" /></a>
</p>

<p align="center">
  <img alt="Progressive web app" src="https://img.shields.io/badge/PWA-installable-5B6CFF?style=flat-square" />
  <img alt="Bilingual support" src="https://img.shields.io/badge/Languages-English%20%2B%20Arabic-5B6CFF?style=flat-square" />
  <img alt="Visual product search" src="https://img.shields.io/badge/Search-visual-5B6CFF?style=flat-square" />
</p>

Zeno is a visual shopping assistant for discovering clothing across Egyptian stores. Take a photo, upload an outfit, or share an image with the PWA. Zeno combines visual embeddings, color science, and category signals to surface close matches with prices and store links.

<p align="center">
  <a href="#why-zeno">Product</a>
  &nbsp;&nbsp;•&nbsp;&nbsp;
  <a href="#how-matching-works">How it works</a>
  &nbsp;&nbsp;•&nbsp;&nbsp;
  <a href="#development-setup">Development</a>
</p>

<p align="center">
  <img src="docs/screenshots/visual-search-1.jpg" alt="Zeno visual search capture screen" width="260" />
  <img src="docs/screenshots/search-results-1.jpg" alt="Zeno visual search results" width="260" />
  <img src="docs/screenshots/search-results-2.jpg" alt="Zeno additional product results" width="260" />
</p>

<p align="center">
  <img src="docs/screenshots/visual-search-2.jpg" alt="Zeno warm-toned visual search capture screen" width="260" />
  <img src="docs/screenshots/search-results-3.jpg" alt="Zeno warm-toned search results" width="260" />
  <img src="docs/screenshots/search-results-4.jpg" alt="Zeno additional warm-toned product results" width="260" />
</p>

## Why Zeno

Keyword search is a poor fit when the thing you want is visual. Zeno turns a reference image into a ranked, shoppable shortlist. The experience is designed for quick discovery on mobile, with bilingual English and Arabic support, RTL layout, and installable PWA behavior.

## Product Surface

|  | Capability | What it enables |
| --- | --- | --- |
| ◉ | **Image input** | Capture, upload, or search from a shared image. |
| ⌕ | **Visual matching** | Find closely related products across indexed stores. |
| ◐ | **Focused results** | Refine searches by Men, Women, or All. |
| ♡ | **Save & compare** | Bookmark products and use Showdown mode to choose. |
| ↗ | **Sharing** | Share a product, winner, or saved collection. |
| ↓ | **PWA experience** | Install Zeno and return with offline-capable caching. |

## How Matching Works

```text
Image
  -> foreground detection
  -> semantic embedding + color palette
  -> Supabase pgvector candidates
  -> hybrid reranking
  -> deduplicated product results
```

The ranking combines semantic similarity (55%), perceptual color similarity using CIEDE2000 (25%), and category prediction (20%). Palette extraction uses K-means in LAB color space; vector search uses pgvector with HNSW indexing.

## Architecture

| Layer | Responsibility | Location |
| --- | --- | --- |
| Next.js PWA | App routes, UI, locale handling, install/share flows | `src/` |
| Vercel Functions | Search, feedback, and analytics APIs | `api/` |
| Image intelligence | Embeddings and palette extraction | Hugging Face endpoint |
| Search store | Product metadata and vector similarity | Supabase PostgreSQL + pgvector |
| Delivery | Web app, serverless APIs, and caching | Vercel + Serwist |

### API surface

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/search` | Process an image and return ranked products |
| `POST` | `/api/feedback` | Store product feedback |
| `POST` | `/api/track` | Record install and engagement events |

## Repository Map

```text
Zeno-PWA/
├── api/                  # Vercel Python serverless functions
├── docs/                 # Product screenshots and project notes
├── public/               # PWA manifest, icons, robots.txt, generated SW
├── src/app/              # Next.js routes, metadata, and global styles
├── src/components/       # Capture, results, saved, share, and feedback UI
├── src/hooks/            # Search, install, sharing, and persistence behavior
├── src/lib/              # Locale, analytics, sharing, URL, and image utilities
├── src/types/            # Shared TypeScript types
├── ANALYTICS.md          # Event model and Supabase query notes
├── next.config.ts        # Next.js and Serwist configuration
├── package.json          # Frontend scripts and dependencies
├── pyproject.toml        # Python/Vercel project metadata
├── requirements.txt      # Python runtime dependencies
└── vercel.json           # Function limits and response headers
```

## Development Setup

### Requirements

- Node.js 18 or newer
- Python 3.12
- npm

### Install

```bash
git clone https://github.com/thomas1th/Zeno-PWA.git
cd Zeno-PWA
npm install
python -m pip install -r requirements.txt
```

Create `.env.local` from `.env.example` and provide credentials for Supabase, Hugging Face, and the Zeno API secret. Never commit real credentials.

### Available Commands

```bash
npm run dev      # Start the Next.js development server
npm run build    # Create a production build
npm start        # Serve the production build
npm run lint     # Run the configured linter
```

The frontend and Python functions are deployed together through Vercel. Environment variables must be configured in the Vercel project for deployed search and analytics to work.

## Contributing

Small, focused changes are welcome. Before opening a pull request:

1. Explain the user-visible problem or improvement.
2. Keep secrets, generated build output, and unrelated refactors out of the change.
3. Update documentation or screenshots when the product surface changes.
4. Run the relevant checks locally and describe the result in the pull request.

Bug reports and product ideas can be opened through the repository issue templates.

## Privacy and Security

Zeno uses an anonymous browser device ID for install and engagement analytics. It is not intended to identify a person. Search images are sent to the configured image-processing service so visual matching can be performed; configure and operate those services according to your own privacy requirements.

Please do not publish credentials or sensitive user data in issues. For a suspected vulnerability, see [SECURITY.md](SECURITY.md).

## Roadmap

- Style DNA and personal preference insights
- More clothing categories and Egyptian store coverage
- Optional cross-device accounts and saved-item sync
- Price history and richer product filters
- Image quality feedback and batch search

## License

No open-source license has been declared yet. Until one is added, the repository should be treated as source-available for review and portfolio purposes rather than as software granted for redistribution.

---

<p align="center">
  <sub>Built with Next.js, React, TypeScript, Python, Supabase, and a little visual curiosity.</sub>
</p>
