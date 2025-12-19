# X Growth AI

A personal X (Twitter) growth assistant that analyzes external posts, generates persona-aligned content suggestions, manages engagement, and provides daily action plans.

## Features

- **Google OAuth Authentication** via Supabase
- **Onboarding Flow**: Keywords setup, category creation, follower assignment, daily preferences, Twitter API configuration
- **Dashboard**: Activity stats, daily checklist, streak tracking
- **Content Generation**: AI-powered post generation using trending posts and followed accounts as context
- **Post Replies**: Tinder-like system for engaging with posts, AI-generated reply suggestions
- **Settings**: Manage keywords, API keys, daily limits, and AI prompts

## Tech Stack

- **Frontend**: Next.js 14 (App Router), TypeScript, TailwindCSS, shadcn/ui
- **Backend**: Next.js API Routes, Supabase
- **Database**: Supabase PostgreSQL
- **Auth**: Supabase Google OAuth
- **AI**: OpenAI GPT-4o-mini
- **Twitter API**: twitterapi.io
- **Email**: Resend

## Setup

### 1. Clone and Install

```bash
git clone <repo-url>
cd x_growth_ai
npm install
```

### 2. Environment Variables

Copy `.env.local.example` to `.env.local` and fill in your values:

```bash
cp .env.local.example .env.local
```

Required variables:

- `NEXT_PUBLIC_SUPABASE_URL` - Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Your Supabase anon key
- `OPENAI_API_KEY` - Your OpenAI API key
- `RESEND_API_KEY` - Your Resend API key
- `NEXT_PUBLIC_APP_URL` - Your app URL (http://localhost:3000 for dev)

### 3. Configure Supabase Auth

1. Go to your Supabase dashboard > Authentication > Providers
2. Enable Google provider
3. Add your Google OAuth credentials
4. Add redirect URL: `http://localhost:3000/auth/callback`

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (dashboard)/        # Protected dashboard pages
│   ├── api/                # API routes
│   ├── auth/               # Auth callback
│   ├── login/              # Login page
│   └── onboarding/         # Onboarding flow
├── components/             # React components
│   ├── ui/                 # shadcn/ui components
│   ├── dashboard/          # Dashboard components
│   ├── onboarding/         # Onboarding steps
│   ├── content/            # Content posting components
│   ├── replies/            # Post replies components
│   ├── settings/           # Settings components
│   └── layout/             # Layout components
├── lib/
│   ├── supabase/           # Supabase clients and queries
│   ├── twitter/            # Twitter API wrapper
│   ├── openai/             # OpenAI utilities
│   └── resend/             # Email utilities
└── types/                  # TypeScript types
```

## Database Schema

- `users` - Extended user profiles
- `user_settings` - Daily limits, prompts
- `keywords` - User keywords for discovery
- `categories` - Content categories
- `category_keywords` - Category ↔ keyword junction
- `category_followers` - Category ↔ followed accounts
- `post_generations` - Batch generation jobs
- `generated_posts` - AI-generated posts
- `post_queue` - Posts for Tinder-like reactions
- `user_activities` - Activity tracking for stats
- `streaks` - Daily streak tracking
- `seen_posts` - Duplicate prevention

## Deploy on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/your-repo)

1. Connect your GitHub repository
2. Add environment variables
3. Deploy

## License

MIT
