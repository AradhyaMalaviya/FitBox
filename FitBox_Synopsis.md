# FitBox project synopsis

[Open FitBox](https://fitbox-cto.pages.dev/) · [Try a workout](README.md#try-your-first-workout) · [Product requirements](FitBox_PRD.md)

## What FitBox does

FitBox brings exercise selection, workout tracking, Indian meal planning and training partners into one place. Someone with a pair of dumbbells can start at the muscle map and find an exercise. Someone with a weekly routine can go straight to a saved workout link and start logging sets.

## A first visit

The opening screen combines a gym photograph with a compact account form. Pick **Sign In**, **Sign Up** or **Continue as Guest**. On a phone, the form comes first under a small FitBox banner. The coach and project assistant appear after entry, leaving the account controls clear.

A guest can try the app with a display name. A member can save workouts to a profile and meet real training partners. Opening a workout link before signing in takes you back to that workout page after entry.

## An example training day

1. **Choose a movement.** Tap chest on the body map, filter for dumbbells and check the exercise instructions. A missing clip leaves the rest of the page usable.
2. **Track the workout.** Choose a template or build a session. Log each completed set. A refresh restores the active workout for the same account or guest session.
3. **Plan a meal.** Compare familiar foods such as dal, paneer or soya chunks against your goals. You can ask the coach about alternatives and review your saved dietary preferences.
4. **Find a partner.** In GymBuddy, search by name or area and narrow the list by goals, experience, schedule and training split. Save a profile to consider later or choose Connect.
5. **Agree on a time.** After a mutual match, open chat and choose Plan workout. Edit the proposed time, place and workout before sending. Log the session separately once you train together.

## What stays on this device?

| Feature | Guest | Member |
| --- | --- | --- |
| Active workout | Stored for this guest session | Stored locally for this account |
| Completed workouts | Up to 20 in the browser | Saved to the member profile |
| GymBuddy | Fictional profiles and local conversations | Member discovery, mutual matches and chat |
| Recovery | A guest has no password | Email a reset link from Sign In |

A browser used by several people may retain guest history and demo conversations. Signing in starts a separate member experience. Older unfinished workouts with no recorded owner stay outside the new account-specific view.

## What changed in December 2026

- Registration now creates one linked profile per account. An account waiting for confirmation gets an email prompt. A profile that fails to load gets a retry option.
- The production site accepts the FitBox sign-in and password reset callbacks. Recovery uses a link from the inbox and checks the session before showing the form.
- GymBuddy now has dedicated Discover, Matches, Profile and Settings navigation, a searchable shortlist, profile photos, clearer empty results and workout invitation drafts.
- The guest demo keeps sample partners separate from members. You can revisit skipped profiles without losing a demo conversation.

## How it runs

Cloudflare Pages serves the website. Supabase handles accounts, saved records, media and live chat updates. The blue coach helps with exercise and nutrition. The orange project assistant uses a summary generated from this repository. See the [setup guide](requirements.md) for local development and [AGENTS.md](AGENTS.md) for maintenance.

The [previous technical synopsis](https://github.com/AradhyaMalaviya/FitBox/blob/bd2248576543cc0e9cf890d7016447a55252ed60/FitBox_Synopsis.md) preserves background on earlier designs.
