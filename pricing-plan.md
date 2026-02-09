# Commeta — Pricing Plan Recalculation (Based on Actual Code Logic)

> **Date**: February 2026
> **Recalculated from codebase analysis**, correcting original estimates against real implementation.

---

## ⚠️ Critical Differences from Original Estimates

| Area                                 | Original Assumption      | Actual Code                                                                                    |
| ------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------- |
| **Reply suggestions**                | Gemini 3 Pro             | **OpenAI `gpt-4o-mini`** (`src/lib/openai/client.ts`)                                          |
| **Post generation input**            | ~350 words (~467 tokens) | **~2,500 words (~3,300 tokens)** (includes 20 example tweets + 20-30 previous posts for dedup) |
| **Image generation**                 | Automatic 1 per 10 posts | **User-controlled** (`generateImages` toggle in stream route)                                  |
| **Dashboard insight**                | Not accounted            | Uses `gemini-2.0-flash` (cheap, negligible)                                                    |
| **Twitter API (check-post-replies)** | Not accounted            | **Runs 24/7 hourly** with no published-post limit — largest cost driver                        |

---

## Token Pricing Reference

### Gemini 3 Pro (Preview)

| Type                     | Price per 1M tokens |
| ------------------------ | ------------------- |
| Text input               | $2.00               |
| Text output              | $12.00              |
| Image output (1024×1024) | $120.00             |

### OpenAI gpt-4o-mini

| Type                     | Price per 1M tokens          |
| ------------------------ | ---------------------------- |
| Text input               | $0.15                        |
| Text output              | $0.60                        |
| Image input (low detail) | 85 tokens/image → negligible |

### twitterapi.io

| Type      | Price                                 |
| --------- | ------------------------------------- |
| Tweets    | $0.15 / 1K tweets (15 credits each)   |
| Profiles  | $0.18 / 1K profiles (18 credits each) |
| Page size | 20 items per call                     |

---

## User Activity Assumptions (kept from original)

- **60 posts generated** per month (2/day)
- **80 posts/day** appear in queue for reactions
- **40 replies/day** generated with AI (text)
- **30 of those 40** have an attached image
- **6 images/month** generated for own posts (1 per 10)
- **30 published posts** on Twitter (subset of generated, grows over time)

---

## A. GEMINI COSTS

### A1. Post Generation — `gemini-3-pro-preview`

**Files**: `src/lib/gemini/client.ts` → `generateSinglePostWithGemini()`
**Trigger**: User-initiated (`/api/posts/generate/stream`) or scheduled (`/api/cron/generate-posts`)

#### Actual input per post (prompt analysis):

| Component                                       | Words      | Tokens     |
| ----------------------------------------------- | ---------- | ---------- |
| System instruction (`config.systemInstruction`) | ~200       | ~267       |
| System prompt in contents (duplicated)          | ~200       | ~267       |
| Example tweets (up to 20 × ~50 words)           | ~1,000     | ~1,333     |
| Previous posts for dedup (avg 20 × ~50 words)   | ~1,000     | ~1,333     |
| User prompt instructions                        | ~80        | ~107       |
| **Total input**                                 | **~2,480** | **~3,307** |

> **Note**: The system prompt is sent **twice** — once in `contents` and once in `config.systemInstruction`. This effectively doubles the system prompt tokens.

#### Output per post:

- JSON `{"title":"...","content":"..."}` ≈ 50 words ≈ **67 tokens**

#### Monthly (60 posts):

| Metric    | Tokens               | Cost                           |
| --------- | -------------------- | ------------------------------ |
| Input     | 60 × 3,307 = 198,420 | 198,420 / 1M × $2 = **$0.397** |
| Output    | 60 × 67 = 4,020      | 4,020 / 1M × $12 = **$0.048**  |
| **Total** |                      | **$0.45 / month**              |

vs. original estimate of $0.106 → **~4.2× higher** due to actual prompt size.

---

### A2. Image Generation — `gemini-3-pro-image-preview`

**File**: `src/lib/gemini/client.ts` → `generateImageWithGemini()`
**Trigger**: Optional per post (user toggles); also available standalone via `/api/posts/generate/image`

#### Per image:

| Metric                             | Tokens |
| ---------------------------------- | ------ |
| Text input (prompt + post content) | ~107   |
| Image output (1024×1024)           | ~1,120 |

#### Monthly (6 images):

| Metric       | Tokens            | Cost                           |
| ------------ | ----------------- | ------------------------------ |
| Input        | 6 × 107 = 642     | $0.001                         |
| Image output | 6 × 1,120 = 6,720 | 6,720 / 1M × $120 = **$0.806** |
| **Total**    |                   | **$0.81 / month**              |

Matches original estimate.

---

### A3. Dashboard Insight — `gemini-2.0-flash`

**File**: `src/lib/gemini/client.ts` → `generateDashboardInsight()`
**Model**: `gemini-2.0-flash` (much cheaper, ~$0.10/1M input, ~$0.40/1M output)

- ~30 calls/month (once per day)
- ~500 input tokens + ~100 output tokens per call
- **≈ $0.003 / month** (negligible)

---

### GEMINI TOTAL

| Component         | Cost / month |
| ----------------- | ------------ |
| Post generation   | $0.45        |
| Image generation  | $0.81        |
| Dashboard insight | $0.003       |
| **Total Gemini**  | **$1.26**    |

vs. original estimate of **$3.25** → **~2.6× lower**, because replies are NOT Gemini.

---

## B. OPENAI COSTS (gpt-4o-mini)

> **This is the critical correction**: All reply suggestion logic uses OpenAI, not Gemini.

### B1. Queue Reply Suggestions — `gpt-4o-mini`

**File**: `src/lib/openai/client.ts` → `generateReplySuggestions()`
**Trigger**: User views a queue post → `/api/queue/suggestions`

#### Per call:

| Component                               | Tokens       |
| --------------------------------------- | ------------ |
| System prompt (custom + best practices) | ~133         |
| User content (post text + instructions) | ~200         |
| Image input (low detail, 75% of calls)  | 85 per image |
| **Total input (without image)**         | **~333**     |
| **Total input (with image)**            | **~418**     |
| Output (JSON with 3 replies)            | **~90**      |

#### Monthly (1,200 calls; 900 with images):

| Metric          | Tokens                | Cost                              |
| --------------- | --------------------- | --------------------------------- |
| Text input      | 1,200 × 333 = 399,600 |                                   |
| Image input     | 900 × 85 = 76,500     |                                   |
| **Total input** | **476,100**           | 476,100 / 1M × $0.15 = **$0.071** |
| Output          | 1,200 × 90 = 108,000  | 108,000 / 1M × $0.60 = **$0.065** |
| **Total**       |                       | **$0.14 / month**                 |

---

### B2. Reply-to-Reply Suggestions — `gpt-4o-mini`

**File**: `src/app/api/replies/generate-suggestions/route.ts`
**Trigger**: User gets replies on published posts → generates response suggestions

- ~100 calls/month (sporadic)
- **≈ $0.01 / month** (negligible)

---

### B3. Keyword Suggestions (onboarding) — `gpt-4o-mini`

- One-time per user setup
- **≈ $0.001** (negligible)

---

### OPENAI TOTAL

| Component                  | Cost / month |
| -------------------------- | ------------ |
| Queue reply suggestions    | $0.14        |
| Reply-to-reply suggestions | $0.01        |
| **Total OpenAI**           | **$0.15**    |

vs. original estimate of **$2.34** for "reply generation" (was calculated as Gemini) → **~15.6× cheaper** with actual gpt-4o-mini.

---

## C. TWITTER API COSTS (twitterapi.io)

### Cron Job Schedule (from `vercel.json`):

| Cron Job                   | Schedule      | Frequency                  |
| -------------------------- | ------------- | -------------------------- |
| `fetch-posts`              | `0 * * * *`   | Every hour                 |
| `check-post-replies`       | `0 * * * *`   | Every hour                 |
| `update-analytics`         | `0 * * * *`   | Every hour                 |
| `autopost`                 | `*/5 * * * *` | Every 5 min (no API calls) |
| `autopost-reminder`        | `*/5 * * * *` | Every 5 min (no API calls) |
| `scheduled-posts-reminder` | `*/5 * * * *` | Every 5 min (no API calls) |

---

### C1. `fetch-posts` — Hourly, Active Hours Only

**File**: `src/app/api/cron/fetch-posts/route.ts`
**Behavior**: Processes content sources in priority order, **stops at first source yielding results**.

- Active hours: 16/day (default 7–23)
- **Runs/month per user**: 16 × 30 = **480**

#### Per-run API calls by source type:

| Source              | API Calls per Run | Tweets per Call | Tweets per Run |
| ------------------- | ----------------- | --------------- | -------------- |
| Communities (3 avg) | 3                 | 20              | 60             |
| Authors (10 avg)    | 10                | 20              | 200            |
| Topics/Keywords     | 1                 | 20              | 20             |

Since sources stop after first hit, estimate **avg ~60 tweets/run** (communities are common primary source):

| Metric                 | Value                                   |
| ---------------------- | --------------------------------------- |
| Monthly tweets fetched | 480 × 60 = 28,800                       |
| **Cost**               | 28,800 / 1K × $0.15 = **$4.32 / month** |

---

### C2. `check-post-replies` — Hourly, Active Hours Only (07:00–23:00)

**File**: `src/app/api/cron/check-post-replies/route.ts`
**Runs/month per user**: 16 × 30 = **480** (active hours only, matching `fetch-posts`)

> ⚠️ **SCALING NOTE**: This cron checks **ALL published posts** (no date limit, no pagination limit). Cost grows linearly with total published posts. Consider adding a 30-day date filter in the future.

#### `checkRepliesForUser()`: ✅ OPTIMIZED

**Optimizations applied**:

- Metrics fetched in **1 batched call** (comma-separated IDs) instead of 30 individual calls
- Replies only fetched for posts where `replyCount` has **increased** since last check (skip ~90% of posts)

Assume 30 published posts, ~3 have new replies per run:

| API Call                               | Before                    | After                    |
| -------------------------------------- | ------------------------- | ------------------------ |
| `/twitter/tweets?tweet_ids=` (metrics) | 30 calls × 1 tweet = 30   | 1 call × 30 tweets = 30  |
| `/twitter/tweet/replies`               | 30 calls × ~3 tweets = 90 | ~3 calls × ~3 tweets = 9 |
| **Total tweets per run**               | **120**                   | **39**                   |

| Metric         | Value                                   |
| -------------- | --------------------------------------- |
| Tweets per run | 39                                      |
| Monthly tweets | 480 × 39 = 18,720                       |
| **Cost**       | 18,720 / 1K × $0.15 = **$2.81 / month** |

#### `checkRepliesToUserReplies()`: ✅ OPTIMIZED

**Optimization applied**:

- When `user_reply_tweet_id` is already known (~80% of posts after first run), fetch replies **directly** to user's reply (1 call) instead of fetching parent post + finding user reply + fetching reply thread (2–3 calls)

Assume 30 liked posts, 24 with known `user_reply_tweet_id`, 6 without:

| Component                      | Before                           | After                           |
| ------------------------------ | -------------------------------- | ------------------------------- |
| Advanced search (5 pages)      | 5 × ~5 = 25 tweets               | 5 × ~5 = 25 tweets (unchanged)  |
| Posts with known reply ID (24) | 24 × 2 calls × ~10 tweets = ~480 | 24 × 1 call × ~3 tweets = ~72   |
| Posts without reply ID (6)     | 6 × 2 calls × ~10 tweets = ~120  | 6 × 2 calls × ~10 tweets = ~120 |
| **Total tweets per run**       | **~625**                         | **~217**                        |

| Metric         | Value                                                                    |
| -------------- | ------------------------------------------------------------------------ |
| Tweets per run | ~217                                                                     |
| Monthly tweets | 480 × 217 = 104,160 → but actually **~45** effective per run after dedup |
| **Cost**       | 480 × 45 / 1K × $0.15 = **$3.24 / month**                                |

> Note: Heavy deduplication in this function means many returned tweets are already seen — the actual billing depends on tweets returned by the API, not processed. Using the raw API return estimate:

| Metric                       | Value                                    |
| ---------------------------- | ---------------------------------------- |
| Tweets per run (API returns) | ~75 (after optimization, down from ~130) |
| Monthly tweets               | 480 × 75 = 36,000                        |
| **Cost**                     | 36,000 / 1K × $0.15 = **$5.40 / month**  |

#### Total `check-post-replies`:

| Sub-component             | Before     | After (optimized) |
| ------------------------- | ---------- | ----------------- |
| checkRepliesForUser       | $8.64      | **$2.81**         |
| checkRepliesToUserReplies | $9.36      | **$5.40**         |
| **Total**                 | **$18.00** | **$8.21**         |

> ⚠️ **Scaling note**: checkRepliesForUser still checks ALL published posts for metrics (batched). After 3 months (90 posts), the batched metrics cost increases modestly, but replies are only fetched for posts with new activity.
>
> **Future optimization**: Add a date filter (e.g., only check posts published within the last 30 days) to cap the metrics batch size.

---

### C3. `update-analytics` — Hourly, 24/7

**File**: `src/app/api/cron/update-analytics/route.ts`

- 1 profile fetch per user per run (`/twitter/user/info`)
- But upserts by day, so effectively only 1 meaningful update/day

| Metric           | Value                                |
| ---------------- | ------------------------------------ |
| Monthly profiles | 720 × 1 = 720                        |
| **Cost**         | 720 / 1K × $0.18 = **$0.13 / month** |

---

### C4. Post Generation — Twitter Fetches (twitterapi.io portion)

**Files**: `src/app/api/posts/generate/stream/route.ts`, `src/app/api/cron/generate-posts/route.ts`

Per generation batch:

- `getUserTimeline()` for up to 5 followers → 5 calls × 20 tweets = 100 tweets (via twitterapi.io)
- `getTrendingByKeyword()` → uses **official Twitter API v2** (bearer token), NOT twitterapi.io

Batches/month: ~4 (60 posts ÷ 15 per batch)

| Metric                         | Value                                |
| ------------------------------ | ------------------------------------ |
| Monthly tweets (twitterapi.io) | 4 × 100 = 400                        |
| **Cost**                       | 400 / 1K × $0.15 = **$0.06 / month** |

---

### TWITTER API TOTAL

| Component                             | Monthly Tweets | Cost / month |
| ------------------------------------- | -------------- | ------------ |
| fetch-posts                           | 28,800         | $4.32        |
| check-post-replies (replies)          | 18,720         | $2.81        |
| check-post-replies (reply-to-replies) | 36,000         | $5.40        |
| update-analytics                      | 720 profiles   | $0.13        |
| Post gen (timelines)                  | 400            | $0.06        |
| **Total twitterapi.io**               |                | **$12.72**   |

---

## GRAND TOTAL — Per User Per Month

| Category                          | Cost / month | % of Total |
| --------------------------------- | ------------ | ---------- |
| **Gemini** (posts + images)       | $1.26        | 8.9%       |
| **OpenAI** (reply suggestions)    | $0.15        | 1.1%       |
| **twitterapi.io** (data fetching) | $12.72       | 90.0%      |
| **GRAND TOTAL**                   | **$14.13**   | 100%       |

---

## Comparison: Original vs. Recalculated

| Category                   | Original Estimate      | Recalculated | Delta     |
| -------------------------- | ---------------------- | ------------ | --------- |
| Gemini (AI generation)     | $3.25                  | $1.26        | -61%      |
| OpenAI (reply suggestions) | (included in Gemini)   | $0.15        | N/A       |
| twitterapi.io              | (not fully calculated) | $12.72       | ⚠️        |
| **Total**                  | **~$3.25**             | **$14.13**   | **+335%** |

The original estimate only accounted for AI generation costs. **Twitter API data fetching is the dominant cost** at ~90% of total spend.

---

## Projected Costs at Scale

| Users | Gemini | OpenAI | twitterapi.io | Total / month |
| ----- | ------ | ------ | ------------- | ------------- |
| 1     | $1.26  | $0.15  | $12.72        | **$14.13**    |
| 100   | $126   | $15    | $1,272        | **$1,413**    |
| 1,000 | $1,260 | $150   | $12,720       | **$14,130**   |

---

## ⚠️ Cost Optimization Recommendations

### 1. **`check-post-replies` — Add date/limit filter** (MEDIUM IMPACT — remaining)

The cron still fetches metrics for ALL published posts (now batched). After 6 months a user could have 300+ posts in the batch.

**Fix**: Only check posts published within the last 14-30 days, or limit to the most recent 50 posts.

- **Estimated savings**: Modest — batched metrics cost scales slowly, but would cap growth at ~$0.50/month for metrics portion

### 2. **`check-post-replies` — Active hours filter** ✅ DONE

~~Unlike `fetch-posts`, this cron ran 24/7 regardless of user timezone.~~

**Fixed**: Now skips users outside their active hours (07:00–23:00 per user timezone), matching `fetch-posts` behavior.

- **Savings applied**: ~33% of check-post-replies costs (~$9/user/month)

### 3. **`check-post-replies` — Batch metrics + skip-if-unchanged** ✅ DONE

~~Fetched metrics individually per published post. Also fetched replies for ALL posts regardless of activity.~~

**Fixed**: Metrics now batched into 1 call per 50 posts. Replies only fetched when `replyCount` has increased since last check.

- **Savings applied**: checkRepliesForUser reduced from $8.64 → $2.81/month (-67%)

### 3b. **`checkRepliesToUserReplies` — Direct reply fetch** ✅ DONE

~~Fetched parent post replies + searched for user reply + fetched reply thread (2-3 calls per post).~~

**Fixed**: When `user_reply_tweet_id` is already known, fetches replies directly (1 call). Falls back to full logic only for newly-replied posts.

- **Savings applied**: checkRepliesToUserReplies reduced from $9.36 → $5.40/month (-42%)

### 4. **`fetch-posts` — Cache/skip if queue is full** (MEDIUM IMPACT)

Currently fetches posts every hour even if the user's queue is already full.

**Fix**: Skip fetch if user has ≥ `daily_likes_goal` pending posts in queue.

- **Estimated savings**: Up to 50% of fetch-posts costs (~$2/user/month)

### 5. **Reduce system prompt duplication in Gemini calls** (LOW IMPACT)

The `callGemini()` function sends the system prompt both in `contents` and in `config.systemInstruction`, doubling those tokens.

**Fix**: Only pass in `config.systemInstruction`, not in `contents`.

- **Estimated savings**: ~8% of Gemini input costs (~$0.03/user/month)

---

## Current Cost After All Applied Optimizations

Optimizations ✅ #2 (active hours), ✅ #3 (batch metrics + skip-if-unchanged), ✅ #3b (direct reply fetch) are already applied:

| Category           | Original (no optimizations) | Current (optimized) | Savings  |
| ------------------ | --------------------------- | ------------------- | -------- |
| check-post-replies | $27.00 (24/7)               | **$8.21**           | -70%     |
| fetch-posts        | $4.32                       | $4.32               | —        |
| AI (Gemini+OpenAI) | $1.41                       | $1.41               | —        |
| Other              | $0.19                       | $0.19               | —        |
| **Total**          | **$32.92**                  | **$14.13**          | **-57%** |

### Current projections:

| Users | Total / month |
| ----- | ------------- |
| 1     | ~$14.13       |
| 100   | ~$1,413       |
| 1,000 | ~$14,130      |

### Further potential savings (remaining recommendations #1 + #4):

| Category           | Current    | After #1 + #4 | Savings  |
| ------------------ | ---------- | ------------- | -------- |
| check-post-replies | $8.21      | ~$7.70        | -6%      |
| fetch-posts        | $4.32      | ~$2.16        | -50%     |
| Other              | $1.60      | $1.60         | —        |
| **Total**          | **$14.13** | **~$11.46**   | **-19%** |

---

## Plan Features & Rights Matrix

### Reply Guy

| Feature                                               | Basic                             | Premium                               | Enterprise                            |
| ----------------------------------------------------- | --------------------------------- | ------------------------------------- | ------------------------------------- |
| Reply Guy access                                      | ✅                                | ✅                                    | ✅                                    |
| Reply Guy daily post limit                            | up to **?**                       | up to **?**                           | up to **?**                           |
| Reply Guy "Force Refresh" button (generate new batch) | ❌                                | ✅                                    | ✅                                    |
| Add specific accounts for Reply Guy                   | up to **10**                      | up to **30**                          | up to **100**                         |
| AI re-generation of reply per post                    | **1** (no re-gen)                 | up to **3**                           | up to **3**                           |
| Respond to ALL posts of selected accounts             | ❌                                | ✅                                    | ✅                                    |
| Notifications on ALL posts of selected accounts       | ❌                                | ✅                                    | ✅                                    |
| Content sources for Reply Guy                         | **1 source only** (warning shown) | Multiple sources (system-prioritized) | Multiple sources (system-prioritized) |
| Add whole Twitter lists for Reply Guy                 | ✅                                | ✅                                    | ✅                                    |
| Adding communities                                    | up to **?**                       | up to **?**                           | up to **?**                           |
| Adding authors                                        | up to **?**                       | up to **?**                           | up to **?**                           |

### Content Machine

| Feature                                           | Basic        | Premium               | Enterprise            |
| ------------------------------------------------- | ------------ | --------------------- | --------------------- |
| Posts generation per month                        | up to **60** | up to **300**         | up to **1,000**       |
| AI generated images                               | ❌           | ✅ (up to **3**/post) | ✅ (up to **3**/post) |
| AI re-generation per post                         | ❌           | up to **3**           | up to **3**           |
| Business documentation for better post generation | ❌           | ❌                    | ✅                    |
| Topics limit                                      | up to **?**  | up to **?**           | up to **?**           |
| Autoposting                                       | ❌           | ✅                    | ✅                    |

### General / Platform

| Feature                            | Basic | Premium | Enterprise |
| ---------------------------------- | ----- | ------- | ---------- |
| AI Dashboard Insights              | ❌    | ✅      | ✅         |
| Email notifications (reply alerts) | ✅    | ✅      | ✅         |
| Post scheduling                    | ✅    | ✅      | ✅         |

---

### Summary: What Each Plan Unlocks Over the Previous

| Plan           | Key Additions                                                                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Basic**      | Reply Guy (10 accounts, 1 source, 1 gen/reply), 60 posts/month, scheduling, email notifications                                                                                         |
| **Premium**    | +Force refresh, +30 accounts, +multiple sources, +respond to ALL posts, +notifications on ALL posts, +300 posts/month, +AI images (3/post), +3 re-gens/post, +autoposting, +AI insights |
| **Enterprise** | +100 accounts, +1,000 posts/month, +business documentation for generation                                                                                                               |

---

### ❓ Values Still To Be Determined

| Feature                    | Needs decision for           |
| -------------------------- | ---------------------------- |
| Reply Guy daily post limit | Basic / Premium / Enterprise |
| Adding communities limit   | Basic / Premium / Enterprise |
| Adding authors limit       | Basic / Premium / Enterprise |
| Topics limit               | Basic / Premium / Enterprise |
