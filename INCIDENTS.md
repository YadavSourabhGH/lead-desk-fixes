# Incidents

The six reported problems, in the order of the brief. Each fix is its own commit, with tests that failed on the original code and pass now.

## 1. Late-night leads missing from the morning summary

**How it was found.** `digestWindow` in `server/lib/digest.js` gave the end of the day an explicit `+05:30` offset but not the start. A comment said the server's local midnight is IST midnight, because it runs in Mumbai. [AWS documents](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars.html) that Lambda's time zone defaults to UTC, whatever the region.

**Cause.** On a UTC server the day started at 00:00 UTC, which is 05:30 IST. Leads that arrived between midnight and 05:30 IST were in no summary at all. On a laptop set to IST the bug does not show.

**Fix.** The start of the day now has the `+05:30` offset too. The README said the server clock is in IST, so that line is corrected.

**Test.** `test/digest.test.js` sets the process to UTC, so it fails on the old code even on a laptop in India.

## 2. "Leads today" drops back to zero

**How it was found.** `/api/stats` returned a variable inside `createApp`. The README says Lambda runs several copies of the API and shuts idle ones down.

**Cause.** Each copy had its own counter, starting at zero. The number depended on which copy answered. A laptop runs one long-lived process, so it looked fine there. The counter also reset at the server's midnight, not at midnight IST.

**Fix.** The counter is gone. `/api/stats` counts today's leads in the database, from midnight IST. The IST date code is shared with the summary in `server/lib/ist.js`.

**Test.** `test/stats.test.js` starts two copies of the API on one database and checks that the second reports a lead sent to the first. Another test checks the midnight IST boundary.

## 3. Leads list takes several seconds

**How it was found.** `GET /api/leads` ran extra queries inside a loop over the leads. Counting them on the sample data gave 669 queries for 400 leads. With a simulated 10 ms per query, as in the README, the request took 8.4 seconds.

**Cause.** One query per lead for the notes count, and another for the owner's name (an N+1 query). Locally each query is almost free, so it only hurts in production.

**Fix.** One query with joins returns the leads, owner names and notes counts. The request now makes 2 queries, including the user lookup, and took 0.06 seconds in the same simulation. The response has the same fields.

**Test.** `test/lead-list.test.js` checks that 2 leads and 50 leads take the same number of queries. It counts queries rather than time, so it does not depend on the machine.

## 4. Sales manager can see Accounts leads

**How it was found.** The comment in `server/lib/access.js` says a manager sees their own team, but the code treated managers like admins. Checking the other lead routes showed that opening a lead and adding a note did not check access at all.

**Cause.** `leadScope` returned "every lead" for managers. Separately, `GET /api/leads/:id` and `POST /api/leads/:id/notes` looked up the lead by id only, so any user could read or add notes to any lead by changing the id.

**Fix.** Managers are limited to their team, and both id routes use the same scope as the list. They answer 404 rather than 403, so they do not reveal that the lead exists.

**Test.** `test/access.test.js` covers the list, opening a lead by id and adding a note, and checks that admins still see everything.

## 5. Notes empty after the migration

**How it was found.** The API reads `notes.content`, which migration `003` was meant to fill from `body`.

**Cause.** `003` copied the text `WHERE content IS NOT NULL`. The column had just been added, so it was null on every row and nothing was copied. The original text is still in `body`, so nothing was lost.

**Fix.** A new migration, `004`, copies `body` to `content` where `content` is null. `003` has already run in production, so editing it would have no effect there. The seed script also wrote only `body`, so sample notes were empty for a second reason; it now writes both.

**Test.** `test/migrations.test.js` creates a note before `003`, runs the remaining migrations and checks that the text is there.

## 6. Duplicate leads and thank-you messages

**How it was found.** The README says mobile users tap Send more than once. The form already sends the same `submission_id` for repeat taps, and the API saved it but never checked it.

**Cause.** Nothing stopped two requests with the same `submission_id` from both sending an email and inserting a lead.

**Fix.** Migration `005` adds a unique index on `submission_id`. The API inserts the lead first and sends the email only if a row was added. A repeat gets a 200 with the id of the existing lead. Checking for the id in code first would not be enough, because two Lambda copies could both check before either one inserts.

**Test.** `test/duplicates.test.js` sends the same enquiry twice at once and once again later, and expects one lead and one email. It also checks that enquiries with a blank or missing id are all kept. A test in `test/migrations.test.js` covers a database that already has duplicates.

**Trade-offs.**

- Duplicates already in production stay in the list. `005` only clears the repeated `submission_id`, because the copies may have their own notes or owner. The team should decide whether to merge them.
- The lead is now saved before the email is sent. If the email fails, the lead is safe, but a retry will not send the email again. Fixing that needs a proper email queue.

## Also noticed

- **Fixed:** `npm test` failed on Node 22.24 before any change, because `node --test test/` no longer accepts a folder. The script now uses a file pattern.
- **Not fixed:** `POST /api/internal/digest` has no authentication, and its response includes lead names and emails. The dashboard button uses it as well as the scheduler, so protecting it needs a decision on who may call it.
- **Not fixed:** users are identified only by the `x-user-id` header, which anyone can set. The README describes this as intended for the demo, but the access rules in problem 4 need a real login to be secure.
