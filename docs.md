X Growth AI Tool

Build a personal X (Twitter) growth assistant. The system analyzes external posts and my follows, generates persona-aligned content suggestions, manages engagement, and provides daily action plans.

User management:
Default google auth based authentication via supabase integration

Onboarding:

- User selects from pregenerated or creates his own keywords (use openai to generate X keyword suggestion based on X profile description)
- User creates >= 1 categories, and assigns >=1 of their followers to this category.
- User assigns >=1 keywords selected from previous step to their category (e.g. caterogry "startup", tags "saas", "startup", "founders")
- User is asked for their daily activity preference: amount of likes/dislikes (1 pref for both), amount of comments, amount of posts to be recommended to add per day to keep up with their profile activity needs
- User is asked for their Twitter API key (https://docs.twitterapi.io)

Available pages:

- Main page. Shows general statistics: total posts liked (via dashboard interactions like button only, no general acc activity), total posts disliked (via dashboard interactions dislike button only, no general acc activity), total comments left (via dashboard interactions comment button only, no general acc activity), most liked tags (posts that i like most with according tags), total posts published (via dashboard interactions content posting page, no general acc activity). You can position them however you want, BUT:
  at the top right, there must be a checklist with: likes/dislikes to leave for today, comments to leave for today, posts to leave for today. Finishing ALL of your daily tasks every day shows you "streak" from day one, if you don't finish them, the streak disappears and will be 0 again. The things done for today get filled based on user actions via the dashboard (if they post an article they generated, if they like a post suggested in the dashgboard, etc). User can not mark it manually. User can only tweak limits in settings

- Content posting. The page will have a button to generate X (twitter) posts. Before generating, it will show a popup and ask for

1. select category
2. the amount of posts to generate with openai (default 15).

OpenAI will generate posts by following logic:

1. It will look up the most trending X posts according to the keywords assigned to that category (50%)
2. It will look up at the 5 recent posts of followed accounts that relate to that keyword (50%)

Together, 1 & 2 will be used to form a prompt for openai model with those posts as context/examples to generate the queued 15 posts. The basic prompt for any category is the same for all users and should include X posting best practices. The basic prompt for content posting can be edited on "Settings" page (Prompts tab). For each article, generate a title property using openai to understand the whole context of it when article is generated

When submitted, the dialog will close and 15 posts will be scheduled to be generated as a seperate row in the list of all generations with 2 columns: category & date. On top of the list there will 2 filters for category and date; at the top right user will have generate posts button accrodingly as described from start. A row is not clickable until all 15 posts are generated, at the row, show Generating "2 out of 15.." kind of text to understand when it will be finished. When all generated, row is clickable. On click, open page with all 15 (or whatever user provided amount) posts as a list, in row display the title of that post. When clicking on post row, a dialog will open in which you can edit the post as you like. It will have the same keywords (tags) initially as that category, but you can add your own or remove some for that specific post. The dialog will have publish button and close button. Publishing post will publish the post instead of user using twitter api mentioned on onboarding step

- Post replies. Shows tinder-like system of X (twitter) post cards.

Cards are shown: 50% of cards are trending posts fetched based on a randomly picked keyword from all user keywords, 50% of cards are most trending post(-s) of the accounts the user follows. Reaction (like/dislike) is mandatory for next card to pop like in tinder, but leaving a comment reply is not mandatory.

Amount of posts: post should be added to the list of posts to react as soon as a new post appears by my tag, or as soon as my follower publishes a post. As soon as post appears in our system, send an email that new post has appeared and in email provide a link in our dashboard that will open this exact post seperately to like/dislike or reply). Tomorrow, the link will be expired so show reply time is expired on dashboard if we reopen the link tomorrow. The queue of posts is always {daily_quota_reactions} posts per queue (so if we set like/dislike quota to 30, the posts for queue will be 30 and no more posts are fetched until we have emptied all queue. When we emptied the queue of 30 posts, new queue of {daily_quota_reactions} posts is fetched from twitter api (must ensure no duplicated posts from previous queue!!!!). When we ha

You can press like/dislike buttons. It will record as activity to the todo list accordingly.

Below each card, openai will generate 3 possible replies to that post (can be configured in settings). You can click on each reply and popup will open so you can edit it in text area, with cancel/reply buttons below. Confirming a reply, or liking/disliking will do according actions on user account using twitter api mentioned on onboarding step. also this activity will be recorded as a part of user's daily activity goals.

- Settings. Allows to configure keywords, change API key (general tab). limits tab allows you to configure limits for generations as described above (limits and data tab). In a seperate Prompts tab, allow editing of default prompts for:

1. generation of posts
2. generation of comment reply suggestions for posts
