# Install & Engagement Analytics (`app_events`)

This is what powers "who installed the app" tracking. Every row in Supabase's
`public.app_events` table is one event fired by a device.

## How it works

1. **Frontend fires events** — `src/lib/trackEvent.ts` sends a beacon/fetch
   to `POST /api/track` whenever something in the install funnel happens.
2. **Backend validates + inserts** — `api/track.py` checks the event is one
   of the allowed types, sanitizes `platform`/`locale`/`display_mode`, and
   inserts a row into `app_events` via the Supabase REST API.
3. **Device identity** — `src/lib/deviceId.ts` generates a random UUID once
   per browser (stored in `localStorage`) so you can tell "new device" from
   "same device came back," with no personal data attached.

## The 19 event types

| event_type                  | Fired when |
|------------------------------|------------|
| `install_prompt_available`  | Chrome/Edge offered the native install prompt (`beforeinstallprompt`) |
| `install_accepted`          | User tapped "Install" in that native prompt |
| `install_dismissed`         | User dismissed that native prompt |
| `installed`                 | Browser confirms the install (`appinstalled` event) |
| `manual_instructions_shown` | No native prompt available (mainly iOS/Safari) — we showed manual "Add to Home Screen" steps instead |
| `manual_install_confirmed`  | User tapped "Done, I installed it" at the end of the manual steps sheet (self-reported — there's no browser confirmation on iOS, so treat this as a signal, not a hard fact) |
| `standalone_session`        | Daily heartbeat: the installed app was opened today |
| `share_native`               | User completed a single-product share via the OS share sheet (`ProductCard`'s share button) |
| `share_link_copied`          | OS share sheet unavailable (mainly desktop) — product link copied to clipboard instead |
| `share_landing_view`         | Someone opened a shared product link and landed on the `/go` interstitial |
| `share_landing_install_click`| On `/go`, the recipient tapped "Try the app" |
| `share_landing_skip_click`   | On `/go`, the recipient tapped "Skip, just show me the product" |
| `share_winner_native`        | User shared a Showdown winner (their final pick) via the OS share sheet |
| `share_winner_copied`        | OS share sheet unavailable — winner link copied to clipboard instead |
| `share_collection_native`    | User shared a whole saved group/collection via the OS share sheet |
| `share_collection_copied`    | OS share sheet unavailable — collection link copied to clipboard instead |
| `collection_landing_view`    | Someone opened a shared collection link and landed on the `/go/collection` interstitial |
| `collection_landing_install_click` | On `/go/collection`, the recipient tapped "Try the app" |
| `collection_landing_item_click`    | On `/go/collection`, the recipient tapped an individual product to view it |

> **Note:** if `app_events.event_type` has a Postgres `CHECK` constraint in
> Supabase mirroring `ALLOWED_EVENT_TYPES`, that constraint needs to be
> updated too (outside this repo) or inserts for the newer event types above
> will fail silently (logged server-side, never shown to the user).

## Reading installs vs. uninstalls

- **Installs**: count rows where `event_type = 'installed'` (Android/desktop)
  or `manual_instructions_shown` (rough proxy for iOS, since Safari never
  fires a real install confirmation).
- **Uninstalls**: there's no browser event for this on any platform. The
  proxy used here is `standalone_session` — every open of the installed app
  pings once per day (`useSessionPing.ts`). If a `device_id` had regular
  pings and then goes quiet for a while, that's the closest available signal
  that the app was removed. It's an inference, not a hard measurement.

## Example queries (Supabase SQL editor)

```sql
-- Installs per day, last 30 days
select date_trunc('day', created_at) as day, count(*)
from app_events
where event_type = 'installed'
  and created_at > now() - interval '30 days'
group by 1 order by 1;

-- Devices likely still active (pinged in the last 7 days)
select count(distinct device_id)
from app_events
where event_type = 'standalone_session'
  and created_at > now() - interval '7 days';

-- Install funnel drop-off (prompt shown -> accepted vs dismissed)
select event_type, count(*)
from app_events
where event_type in ('install_prompt_available','install_accepted','install_dismissed')
group by 1;
```

## Notes

- `device_id` must match `^[0-9a-fA-F-]{8,64}$` (it's always a
  `crypto.randomUUID()` from the client) — anything else is rejected before
  it reaches the database.
- `platform`, `locale`, and `display_mode` are validated against small
  allow-lists/patterns server-side, so malformed or oversized values are
  dropped rather than stored.
- This endpoint always returns success to the frontend even if the Supabase
  write fails — tracking must never break or slow down the app for the user.