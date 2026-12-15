# FitBox product requirements

**December 2026 · [Live app](https://fitbox-cto.pages.dev/) · [Project overview](FitBox_Synopsis.md)**

## What people should be able to do

A new visitor should be able to pick a muscle, find an exercise they can do with the equipment they have, and finish a workout without creating an account. A returning member should be able to sign in, find their own training data and plan a session with a partner. Meal planning should work with foods people eat in India.

## Getting started

| Situation | Expected experience |
| --- | --- |
| First visit | Show Sign In, Sign Up and Continue as Guest together. Keep chat buttons off the account screens. The form must work on phones and desktops. |
| Create an account | Ask for email, full name, username and password. Explain the username and password rules. Allow the password to be shown or hidden. |
| Registration succeeds | Open the requested page once the profile is ready. When email confirmation is needed, explain how to finish and return to sign-in. |
| Sign in fails | Explain what the person can try next. Keep an account error separate from a profile loading problem. |
| Profile cannot load | Offer Retry and Sign Out. Never save a workout against a guessed profile. |
| Open a shared link | After entry, return to the requested FitBox page with its filters and section intact. Default to the muscle map. |
| Recover access | Email a link to the reset page. Require a recovery session and matching passwords. Explain invalid or expired links. |
| Switch accounts | Allow guests to open sign-in. Keep the previous user's unfinished workout out of the next session. |

## Training and nutrition

**Find an exercise.** Select a muscle on the front or back of the body map. Narrow the results by available equipment. Exercise details should remain readable if a demonstration video fails.

**Plan and log a session.** Start an empty workout, use a template, or follow a routine. Record weight and repetitions and mark completed sets. Refreshing the same session should restore the active workout. A failed save should leave the workout available for another attempt.

**Keep ownership clear.** Save completed member workouts to the member's profile. The browser keeps up to 20 completed guest workouts. Guest history can remain on a shared device. Joining FitBox does not import that history.

**Plan meals.** Use goals, activity and diet preferences to estimate calories and nutrients, show Indian food choices and compare alternatives. Apply saved allergy preferences when the person opts in. Present estimates as guidance. Include calculators, stretches and training articles for follow-up.

## GymBuddy

A member who trains before work should be able to find someone nearby with a compatible schedule.

1. Set up a training profile and choose visibility in Settings. Keep GymBuddy profile removal separate from FitBox account removal.
2. Search by name or gym area. Combine goals, experience, preferred time and workout split. Include flexible schedules when filtering by time. Preserve the current ranking.
3. Compare profile cards, save people for later, skip or connect. Make the shortlist and search results accessible on smaller screens. Offer a way to clear filters when results are empty.
4. A member connection becomes a match when both people choose each other. Open Matches to chat, react or log a shared session.
5. **Plan workout** should prepare a draft with a workout, place and future date and time. The sender can edit it before sending. An invitation alone must never log a completed session.

Guests should see a clearly marked demo with fictional partners. A demo connection opens a local match. Repeating it should preserve the same conversation. Restoring skipped profiles should keep existing matches. Demo messages must stay on the device.

## Help inside the app

The fitness coach answers training and nutrition questions. Local Trainer covers basic questions in the browser. The project assistant explains FitBox. Keep these controls clear of GymBuddy navigation, profile actions and the message box.

## Release checks

- Try registration, sign-in, refresh, sign-out, guest access and a direct link on both wide and narrow screens.
- Test email recovery with a dedicated account. Verify the destination, password change, fresh login and rejection of an invalid link.
- Change identities during an unfinished workout. Confirm that only the original session restores it.
- Try demo search, a saved profile, a match and an invitation. Use two consenting test members to verify real matching, visibility and message delivery separately.
- Check the production site after publishing. Record what was tested live and what used sample data.

The [earlier planning document](https://github.com/AradhyaMalaviya/FitBox/blob/bd2248576543cc0e9cf890d7016447a55252ed60/FitBox_PRD.md) retains the original scenarios, design notes and longer-term ideas, including wearable support. Those ideas are outside the current release criteria.
