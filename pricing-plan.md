# Commeta — Pricing Plan Recalculation (Based on Actual Code Logic)

> **Date**: February 2026
> **Recalculated from codebase analysis**, correcting original estimates against real implementation.

---

## ⚠️ Critical Differences from Original Estimates

| Area                                 | Original Assumption      | Actual Code                                                                                    |
| ------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------- |
| **Reply suggestions**                | Gemini 3 Pro             | **Gemini 3 Pro** (`src/lib/gemini/client.ts`) — migrated from OpenAI                           |
| **Post generation input**            | ~350 words (~467 tokens) | **~2,500 words (~3,300 tokens)** (includes 20 example tweets + 20-30 previous posts for dedup) |
| **Image generation**                 | Automatic 1 per 10 posts | **User-controlled** (`generateImages` toggle in stream route)                                  |
| **Dashboard insight**                | Not accounted            | Uses `gemini-2.0-flash` (cheap, negligible)                                                    |
| **Twitter API (check-post-replies)** | Not accounted            | **Runs hourly during active hours** with optimized batching — largest cost driver              |

---

## Token Pricing Reference

### Gemini 3 Pro (Preview)

| Type                     | Price per 1M tokens |
| ------------------------ | ------------------- |
| Text input               | $2.00               |
| Text output              | $12.00              |
| Image output (1024×1024) | $120.00             |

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

### GEMINI TOTAL (Posts + Images + Dashboard)

| Component         | Cost / month |
| ----------------- | ------------ |
| Post generation   | $0.45        |
| Image generation  | $0.81        |
| Dashboard insight | $0.003       |
| **Subtotal**      | **$1.26**    |

Reply suggestion costs are calculated separately in Section B.

---

## B. REPLY SUGGESTION COSTS — `gemini-3-pro-preview`

> **Note**: Reply suggestions were migrated from OpenAI `gpt-4o-mini` to Gemini 3 Pro to eliminate the OpenAI dependency entirely. Cost per token is higher, but absolute cost remains small relative to Twitter API.

### B1. Queue Reply Suggestions

**File**: `src/lib/gemini/client.ts` → `generateReplySuggestions()`
**Trigger**: User views a queue post → `/api/queue/suggestions`

#### Per call:

| Component                               | Tokens   |
| --------------------------------------- | -------- |
| System prompt (custom + best practices) | ~133     |
| User content (post text + instructions) | ~200     |
| **Total input**                         | **~333** |
| Output (JSON with 3 replies)            | **~90**  |

#### Monthly (1,200 calls):

| Metric    | Tokens                | Cost                           |
| --------- | --------------------- | ------------------------------ |
| Input     | 1,200 × 333 = 399,600 | 399,600 / 1M × $2 = **$0.80**  |
| Output    | 1,200 × 90 = 108,000  | 108,000 / 1M × $12 = **$1.30** |
| **Total** |                       | **$2.10 / month**              |

---

### B2. Reply-to-Reply Suggestions

**File**: `src/lib/gemini/client.ts` → `generateReplyToReplySuggestions()`
**Trigger**: User gets replies on published posts → generates response suggestions

- ~100 calls/month (sporadic)
- ~300 input tokens + ~90 output tokens per call
- **≈ $0.17 / month**

---

### REPLY SUGGESTIONS TOTAL

| Component                   | Cost / month |
| --------------------------- | ------------ |
| Queue reply suggestions     | $2.10        |
| Reply-to-reply suggestions  | $0.17        |
| **Total reply suggestions** | **$2.27**    |

vs. previous OpenAI cost of **$0.15** → higher per-token cost, but eliminates OpenAI as a dependency.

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

| Category                                | Cost / month | % of Total |
| --------------------------------------- | ------------ | ---------- |
| **Gemini** (posts + images + dashboard) | $1.26        | 7.8%       |
| **Gemini** (reply suggestions)          | $2.27        | 14.0%      |
| **twitterapi.io** (data fetching)       | $12.72       | 78.2%      |
| **GRAND TOTAL**                         | **$16.25**   | 100%       |

---

## Comparison: Original vs. Recalculated

| Category        | Original Estimate      | Recalculated | Delta     |
| --------------- | ---------------------- | ------------ | --------- |
| Gemini (all AI) | $3.25                  | $3.53        | +9%       |
| twitterapi.io   | (not fully calculated) | $12.72       | ⚠️        |
| **Total**       | **~$3.25**             | **$16.25**   | **+400%** |

The original estimate only accounted for AI generation costs. **Twitter API data fetching is the dominant cost** at ~78% of total spend. All AI now runs on Gemini (no OpenAI dependency).

---

## Projected Costs at Scale

| Users | Gemini (all AI) | twitterapi.io | Total / month |
| ----- | --------------- | ------------- | ------------- |
| 1     | $3.53           | $12.72        | **$16.25**    |
| 100   | $353            | $1,272        | **$1,625**    |
| 1,000 | $3,530          | $12,720       | **$16,250**   |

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
| AI (Gemini — all)  | $3.53                       | $3.53               | —        |
| Other              | $0.19                       | $0.19               | —        |
| **Total**          | **$32.92**                  | **$16.25**          | **-51%** |

### Current projections:

| Users | Total / month |
| ----- | ------------- |
| 1     | ~$16.25       |
| 100   | ~$1,625       |
| 1,000 | ~$16,250      |

### Further potential savings (remaining recommendations #1 + #4):

| Category           | Current    | After #1 + #4 | Savings  |
| ------------------ | ---------- | ------------- | -------- |
| check-post-replies | $8.21      | ~$7.70        | -6%      |
| fetch-posts        | $4.32      | ~$2.16        | -50%     |
| Other              | $3.72      | $3.72         | —        |
| **Total**          | **$16.25** | **~$13.58**   | **-16%** |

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

---

## Per-Plan Cost Breakdown

### ⚠️ Critical Insight: Source Type Is the #1 Cost Variable

From the code (`src/app/api/cron/fetch-posts/route.ts`):

- The cron processes sources in priority order and **stops at the first source that yields results**
- But **within a source, ALL items are fetched** (all communities, all authors)

API calls per cron run by source type:

| Source type         | API calls per run   | Tweets per run | Monthly cost (480 runs) |
| ------------------- | ------------------- | -------------- | ----------------------- |
| **Topics**          | **1** (combined OR) | ~20            | **$1.44**               |
| **Keywords**        | **1** (combined OR) | ~20            | **$1.44**               |
| **Communities** × 3 | 3 (1 per community) | ~45            | **$3.24**               |
| **Authors** × 10    | 10 (1 per author)   | ~150           | **$10.80**              |
| **Authors** × 30    | 30 (1 per author)   | ~450           | **$32.40**              |
| **Authors** × 100   | 100 (1 per author)  | ~1,500         | **$108.00**             |

> Tweets per call average ~15 (not all calls return full 20). Authors source creates a **7-75× cost multiplier** vs topics.

### Unit Costs (reference)

| Operation                 | Model                | Cost per unit  |
| ------------------------- | -------------------- | -------------- |
| Post generation           | gemini-3-pro-preview | $0.0074/post   |
| Post re-generation        | gemini-3-pro-preview | $0.0074/re-gen |
| Image generation          | gemini-3-pro-image   | $0.1346/image  |
| Reply suggestion          | gemini-3-pro-preview | $0.00175/call  |
| Reply-to-reply suggestion | gemini-3-pro-preview | $0.00168/call  |
| Dashboard insight         | gemini-2.0-flash     | $0.0001/call   |
| Twitter tweet fetch       | twitterapi.io        | $0.15/1K       |
| Twitter profile fetch     | twitterapi.io        | $0.18/1K       |

---

### BASIC — Cost by Usage Scenario

**Plan limits:** 10 accounts, 1 source, 60 posts/month, ~30 published, no images, no re-gen, no respond-to-ALL

**Gemini costs (same across scenarios):**

| Component           | Calculation                       | Cost / month |
| ------------------- | --------------------------------- | ------------ |
| Post generation     | 60 × $0.0074                      | $0.45        |
| Reply suggestions   | 600 × $0.00175 (20/day realistic) | $1.05        |
| Reply-to-reply      | 50 × $0.00168                     | $0.08        |
| **Gemini subtotal** |                                   | **$1.58**    |

**Twitter API costs by source type:**

| Component                  | 🟢 Topics (1 call) | 🟡 Communities × 3 | 🔴 Authors × 10 |
| -------------------------- | ------------------ | ------------------ | --------------- |
| fetch-posts                | $1.44              | $3.24              | $10.80          |
| check-replies (user posts) | $2.38              | $2.38              | $2.38           |
| check-replies (to replies) | $1.44              | $1.80              | $1.80           |
| update-analytics           | $0.13              | $0.13              | $0.13           |
| Post gen fetches           | $0.06              | $0.06              | $0.06           |
| **Twitter subtotal**       | **$5.45**          | **$7.61**          | **$15.17**      |

> check-replies assumes 30 published posts, ~5% with new replies per run. Without respond-to-ALL, reply-to-reply checks are minimal.

| Scenario                  | Gemini | Twitter | **Total**  |
| ------------------------- | ------ | ------- | ---------- |
| 🟢 Light (topics)         | $1.58  | $5.45   | **$7.03**  |
| 🟡 Moderate (communities) | $1.58  | $7.61   | **$9.19**  |
| 🔴 Heavy (authors)        | $1.58  | $15.17  | **$16.75** |

---

### PREMIUM — Cost by Usage Scenario

**Plan limits:** 30 accounts, multiple sources, 300 posts/month, ~100 published, images, re-gen, respond-to-ALL

**Gemini costs:**

| Component           | Calculation                 | Cost / month |
| ------------------- | --------------------------- | ------------ |
| Post generation     | 300 × $0.0074               | $2.22        |
| Re-generation       | 90 × $0.0074 (30% of posts) | $0.67        |
| Image generation    | 30 × $0.1346 (1 per 10)     | $4.04        |
| Reply suggestions   | 1,800 × $0.00175 (60/day)   | $3.15        |
| Reply-to-reply      | 200 × $0.00168              | $0.34        |
| Dashboard insight   | 30 × $0.0001                | ~$0.00       |
| **Gemini subtotal** |                             | **$10.42**   |

**Twitter API costs by primary source:**

| Component                  | 🟢 Topics + communities | 🟡 Communities × 5 | 🔴 Authors × 30 |
| -------------------------- | ----------------------- | ------------------ | --------------- |
| fetch-posts                | $2.16                   | $5.40              | $32.40          |
| check-replies (user posts) | $7.20                   | $7.20              | $7.20           |
| check-replies (to replies) | $4.32                   | $5.40              | $7.20           |
| update-analytics           | $0.13                   | $0.13              | $0.13           |
| Post gen fetches           | $0.30                   | $0.30              | $0.30           |
| **Twitter subtotal**       | **$14.11**              | **$18.43**         | **$47.23**      |

> check-replies scales with ~100 published posts (2 batch calls). Respond-to-ALL increases reply-to-reply checks.

| Scenario                        | Gemini | Twitter | **Total**  |
| ------------------------------- | ------ | ------- | ---------- |
| 🟢 Light (topics + communities) | $10.42 | $14.11  | **$24.53** |
| 🟡 Moderate (communities)       | $10.42 | $18.43  | **$28.85** |
| 🔴 Heavy (30 authors)           | $10.42 | $47.23  | **$57.65** |

---

### ENTERPRISE — Cost by Usage Scenario

**Plan limits:** 100 accounts, multiple sources, 1,000 posts/month, ~300 published, images, re-gen, respond-to-ALL, docs

**Gemini costs:**

| Component           | Calculation                  | Cost / month |
| ------------------- | ---------------------------- | ------------ |
| Post generation     | 1,000 × $0.0074              | $7.41        |
| Re-generation       | 300 × $0.0074 (30% of posts) | $2.22        |
| Image generation    | 100 × $0.1346 (1 per 10)     | $13.46       |
| Reply suggestions   | 3,000 × $0.00175 (100/day)   | $5.25        |
| Reply-to-reply      | 400 × $0.00168               | $0.67        |
| Dashboard insight   | 30 × $0.0001                 | ~$0.00       |
| **Gemini subtotal** |                              | **$29.01**   |

**Twitter API costs by primary source:**

| Component                  | 🟢 Topics + communities | 🟡 Communities × 10 | 🔴 Authors × 100 |
| -------------------------- | ----------------------- | ------------------- | ---------------- |
| fetch-posts                | $3.60                   | $10.80              | $108.00          |
| check-replies (user posts) | $21.60                  | $21.60              | $21.60           |
| check-replies (to replies) | $7.20                   | $8.64               | $10.80           |
| update-analytics           | $0.13                   | $0.13               | $0.13            |
| Post gen fetches           | $1.01                   | $1.01               | $1.01            |
| **Twitter subtotal**       | **$33.54**              | **$42.18**          | **$141.54**      |

> check-replies scales with ~300 published posts (6 batch calls). Authors × 100 is extremely expensive — dominates the entire cost.

| Scenario                        | Gemini | Twitter | **Total**   |
| ------------------------------- | ------ | ------- | ----------- |
| 🟢 Light (topics + communities) | $29.01 | $33.54  | **$62.55**  |
| 🟡 Moderate (10 communities)    | $29.01 | $42.18  | **$71.19**  |
| 🔴 Heavy (100 authors)          | $29.01 | $141.54 | **$170.55** |

---

## 💰 Pricing Analysis

### Cost Range Summary

| Plan           | 🟢 Light | 🟡 Moderate | 🔴 Heavy |
| -------------- | -------- | ----------- | -------- |
| **Basic**      | $7       | $9          | $17      |
| **Premium**    | $25      | $29         | $58      |
| **Enterprise** | $63      | $71         | $171     |

### Pricing Option A: Aggressive ($19 / $49 / $149) — competitive kill

| Plan           | Price    | 🟢 Margin | 🟡 Margin | 🔴 Margin |
| -------------- | -------- | --------- | --------- | --------- |
| **Basic**      | **$19**  | 63%       | 53%       | ❌ 11%    |
| **Premium**    | **$49**  | 49%       | 41%       | ❌ -18%   |
| **Enterprise** | **$149** | 58%       | 52%       | ❌ -14%   |

> ⚠️ Only profitable for light users. **Loses money on heavy authors-based users.** Does NOT meet 70% margin at any scenario.

### Pricing Option B: Balanced ($29 / $79 / $199) — competitive with safety

| Plan           | Price    | 🟢 Margin | 🟡 Margin | 🔴 Margin |
| -------------- | -------- | --------- | --------- | --------- |
| **Basic**      | **$29**  | 76%       | 69%       | 41%       |
| **Premium**    | **$79**  | 68%       | 63%       | ❌ 27%    |
| **Enterprise** | **$199** | 69%       | 64%       | ❌ 14%    |

> 70%+ margin only for light Basic users. Still risky on heavy authors usage.

### Pricing Option C: Safe ($49 / $149 / $349) — guaranteed 70%+ on moderate use

| Plan           | Price    | 🟢 Margin | 🟡 Margin | 🔴 Margin |
| -------------- | -------- | --------- | --------- | --------- |
| **Basic**      | **$49**  | 86%       | 81%       | 66%       |
| **Premium**    | **$149** | 84%       | 81%       | 61%       |
| **Enterprise** | **$349** | 82%       | 80%       | 51%       |

> ✅ 70%+ margin on light and moderate users. Heavy authors dip to ~51-66% but still profitable.

### 🎯 Recommendation: Option B + Authors Cost Guard

**Use $29 / $79 / $199 pricing** to be competitive, BUT protect margins by:

1. **Capping authors per fetch-posts run** — e.g., rotate through 5 authors per run instead of fetching all. This would cap authors cost at the communities level regardless of how many accounts the user adds.
2. **Caching author timelines** — skip if fetched within last 2 hours (since authors rarely post hourly).
3. **Implement fetch-posts rec #4** (skip if queue is full) — saves up to 50% of fetch-posts costs.

With these optimizations, even heavy-authors users would land in the 🟡 moderate cost range:

| Plan           | Price    | Cost (optimized) | Margin |
| -------------- | -------- | ---------------- | ------ |
| **Basic**      | **$29**  | ~$8              | 72%    |
| **Premium**    | **$79**  | ~$25             | 68%    |
| **Enterprise** | **$199** | ~$60             | 70%    |

### Annual Pricing (20% discount)

| Plan           | Monthly | Annual (per month) | Annual total |
| -------------- | ------- | ------------------ | ------------ |
| **Basic**      | $29     | **$23/mo**         | $276/yr      |
| **Premium**    | $79     | **$63/mo**         | $756/yr      |
| **Enterprise** | $199    | **$159/mo**        | $1,908/yr    |

### Revenue Projections (Option B)

| Users per plan | Basic ($29) | Premium ($79) | Enterprise ($199) |
| -------------- | ----------- | ------------- | ----------------- |
| 10             | $290/mo     | $790/mo       | $1,990/mo         |
| 50             | $1,450/mo   | $3,950/mo     | $9,950/mo         |
| 100            | $2,900/mo   | $7,900/mo     | $19,900/mo        |
| 500            | $14,500/mo  | $39,500/mo    | $99,500/mo        |

### ⚠️ Key Risk & Mitigation

The **single biggest risk** is users with many authors as their primary source. One Enterprise user with 100 authors and no optimizations costs ~$171/mo — **nearly the plan price**.

**Mitigations (ranked by impact):**

1. 🔴 **Cap authors per fetch-posts run** (rotate 5-10 at a time) — cuts authors cost 80-90%. **Highest priority.**
2. 🟡 **Implement 30-day limit on check-replies** (Rec #1) — caps post-accumulation growth
3. 🟡 **Skip fetch-posts if queue full** (Rec #4) — saves up to 50% of fetch-posts
4. 🟢 **Cache author timelines** for 2h — reduces redundant fetches
