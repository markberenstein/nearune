// Nearune — client page template, parameterized per room.

const RAW = String.raw`<!doctype html>
<html>
<head>
<meta charset="utf-8">
<!-- user-scalable is off on purpose: the puzzle photo (puzzleZoomableGrid
     below) implements its own pinch-to-zoom/pan in JS via touch-action:none
     on .puzzle-grid-wrap. Leaving the native page pinch-zoom enabled too
     made the two fight over the same two-finger gesture — on iOS/WebKit a
     pinch can zoom the whole page instead of (or along with) shrinking the
     photo, since WebKit's native pinch-zoom isn't fully suppressed by
     touch-action or preventDefault() alone. Disabling page-level zoom
     leaves the custom pinch handler as the only thing listening. -->
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>Nearune</title>
<meta name="description" content="A private daily-question ritual for two people who live apart — one shared question a day, and a photo puzzle that slowly reveals itself as you keep your streak going.">
<link rel="icon" type="image/png" href="/favicon.png?v=__ICON_V__">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=__ICON_V__">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>
  :root {
    color-scheme: light;
    --bg: #FBF3EC;
    --surface: #FFFFFF;
    --surface-2: #F3E4D6;
    --ink: #2B211B;
    --ink-soft: #6F6054;
    --line: #E8D9C8;
    --accent: #A9532B;
    --accent-ink: #8A4A2B;
    --accent-2: #B98A52;
    --on-accent: #FFF8F1;
    --good: #7C8F63;
    --shadow: rgba(43,33,25,.10);
    --radius: 18px;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      color-scheme: dark;
      --bg: #14171F;
      --surface: #1D2130;
      --surface-2: #2B3040;
      --ink: #F2EFE9;
      --ink-soft: #A9AAB8;
      --line: #2B3040;
      --accent: #E8B75A;
      --accent-ink: #E8B75A;
      --accent-2: #9576BE;
      --on-accent: #1D2130;
      --good: #9FB77E;
      --shadow: rgba(0,0,0,.45);
    }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  /* Larger type on tablets (iPad): every rem-based size scales with this. */
  @media (min-width: 700px) { html { font-size: 112.5%; } }

  body {
    background: var(--bg);
    color: var(--ink);
    font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    padding: max(28px, calc(env(safe-area-inset-top, 0px) + 14px)) 16px calc(48px + env(safe-area-inset-bottom, 0px));
    display: flex;
    justify-content: center;
  }
  #app { width: 100%; max-width: 560px; display: flex; flex-direction: column; gap: 20px; }

  .wordmark {
    display: flex; align-items: center; justify-content: center; gap: 10px;
    font-family: 'Manrope', sans-serif; font-weight: 800;
    font-size: 1.7rem; letter-spacing: 0.01em; color: var(--accent);
  }
  .wordmark svg { width: 42px; height: 42px; flex: none; }
  .room-code { text-align: center; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; color: var(--ink-soft); margin: 2px 0 10px; cursor: pointer; }
  body.weather-active .room-code { color: var(--weather-ink, #2B211B); }

  .clocks {
    display: flex; align-items: center; justify-content: center; gap: 8px;
    background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius);
    padding: 14px 10px; box-shadow: 0 1px 2px var(--shadow); flex-wrap: nowrap;
  }
  .clock-block { text-align: center; min-width: 0; flex: 0 1 auto; }
  .clock-block.clock-me { border: 2px solid #8C6FA8; border-radius: 6px; padding: 6px 8px; }
  .clock-city { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-soft); white-space: nowrap; }
  .clock-time { font-variant-numeric: tabular-nums; font-size: 1.15rem; font-weight: 700; }
  .clock-divider { flex: none; color: var(--accent); opacity: 0.7; }
  .clock-divider svg { width: 18px; height: 18px; display: block; transform: rotate(20deg); }
  /* SANDBOX EXPERIMENT: the weather badge — the partner's current weather
     as a colored tile (like a native Home Screen weather widget) rather
     than a plain pill button, sitting side by side with the
     why-is-the-background-doing-this blurb. Tap the tile to expand a
     detail card (full width, below the row) with the place name, full
     condition, and a last-6-hours trend. Sits inline in the main app flow
     (built in renderApp(), where the "next question" countdown used to
     be) rather than as a fixed overlay. */
  #weather-widget { display: flex; flex-direction: column; gap: 10px; }
  .weather-widget-row { display: flex; flex-direction: row; align-items: center; gap: 14px; }
  .weather-widget-tile {
    display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between;
    flex: none; width: 104px; min-height: 104px; height: auto; gap: 6px; border-radius: 20px; padding: 10px 12px;
    border: none; cursor: pointer; box-shadow: inset 0 0 0 200px rgba(0,0,0,0.32), 0 4px 14px var(--shadow);
    color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,0.55); text-align: left; overflow-wrap: anywhere;
  }
  .weather-widget-open { box-shadow: inset 0 0 0 200px rgba(0,0,0,0.32), 0 4px 14px var(--shadow), 0 0 0 2px var(--accent); }
  .weather-widget-tile-icon { line-height: 1; }
  .weather-widget-tile-icon svg { width: 22px; height: 22px; display: block; }
  .weather-widget-tile-temp-wrap { display: flex; flex-direction: column; gap: 1px; }
  /* Apple's own Weather app renders the current temp in an ultra-light
     weight, not bold — bold read as a generic weather-widget look rather
     than anything resembling the real app. */
  .weather-widget-tile-temp { font-size: 1.55rem; font-weight: 300; line-height: 1; letter-spacing: -0.01em; }
  .weather-widget-tile-temp-secondary { font-size: 0.8rem; font-weight: 500; line-height: 1; opacity: 1; }
  .weather-widget-tile-humidity { font-size: 0.8rem; font-weight: 500; line-height: 1; opacity: 1; margin-top: 2px; }
  .weather-widget-tile-label { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; line-height: 1.2; opacity: 1; }
  .weather-widget-detail {
    padding: 10px 14px; background: var(--surface); border: 1px solid var(--line);
    border-radius: 12px; font-size: 0.8rem; color: var(--ink-soft); box-shadow: 0 2px 8px var(--shadow);
    max-width: 320px;
  }
  .weather-widget-detail-place { font-weight: 700; color: var(--ink); font-size: 0.88rem; margin-bottom: 2px; }
  .weather-widget-detail-sub { margin-top: 4px; font-style: italic; }
  .weather-widget-trend-label { margin-top: 10px; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--ink-soft); }
  .trend-bars { display: flex; align-items: flex-end; gap: 5px; height: 76px; margin-top: 6px; }
  .trend-bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; }
  .trend-bar-temp { font-size: 0.8rem; font-weight: 700; color: var(--ink); margin-bottom: 2px; white-space: nowrap; }
  .trend-bar-fill { width: 100%; max-width: 14px; background: var(--accent); border-radius: 4px 4px 2px 2px; opacity: 0.75; }
  .trend-bar-hour { font-size: 0.8rem; color: var(--ink-soft); margin-top: 3px; }
  .trend-bar-hum { font-size: 0.8rem; color: var(--ink-soft); margin-top: 1px; white-space: nowrap; }
  /* Sits beside the weather tile, so left-aligned rather than the old
     full-width centered line under the clocks. */
  .weather-attribution { display: block; text-align: right; margin: 4px 6px 0 0; font-size: 0.72rem; color: inherit; opacity: 0.7; text-decoration: none; }
  .weather-attribution:hover { text-decoration: underline; }
  .sky-line {
    text-align: left; font-style: italic; color: var(--ink-soft);
    font-size: 0.8rem; line-height: 1.4; margin: 0; flex: 1 1 auto; min-width: 0; text-wrap: balance;
  }

  /* SANDBOX EXPERIMENT: a fixed sky wash behind the whole page, tinted by
     the other person's current weather. Sits behind #app (negative
     z-index) and fades in/out via its own transition. Runs the full page
     height (not just a fading sliver at top) so it reads clearly as "the
     sky changed" rather than a faint smudge — see applyWeatherSky(). */
  #weather-sky {
    position: fixed; inset: 0; z-index: -1; pointer-events: none;
    transition: background 1.4s ease;
  }
  /* When weather is showing, wash the same tint faintly into the card
     surfaces too so it isn't only visible in the page margins. */
  body.weather-active .card,
  body.weather-active .clocks,
  body.weather-active .status-chip,
  body.weather-active .streak-card,
  body.weather-active .top-action-row {
    background: color-mix(in srgb, var(--surface) 86%, var(--weather-tint, transparent) 14%);
    transition: background 1.4s ease;
  }
  /* Text that sits directly on the weather-sky gradient (not inside one of
     the surface cards above) stays readable against it: pinned to a solid
     ink color rather than var(--ink)/var(--ink-soft), which flip to a pale
     color in dark mode and nearly disappear against the bright sky wash.
     --weather-ink is set per-render by applyWeatherSky() to dark ink for a
     bright (daytime) sky gradient or pale ink for a near-black (nighttime)
     one — a single hardcoded dark color used to go nearly invisible against
     a night sky's near-black gradient. switch-row links inside
     .top-action-row are excluded — those sit on a card surface and already
     get good contrast from var(--ink). */
  body.weather-active .translate-inline,
  body.weather-active .sky-line,
  body.weather-active .sky-line strong,
  body.weather-active .cdt,
  body.weather-active .news-line,
  body.weather-active .music-line,
  body.weather-active .theme-song-label,
  body.weather-active .theme-song-reason,
  body.weather-active .theme-song-alba a,
  body.weather-active .movie-line,
  body.weather-active .chart-list .chart-rank,
  body.weather-active .chart-list .chart-title,
  body.weather-active .switch-row:not(.top-action-row) .switch-link {
    color: var(--weather-ink, #2B211B);
  }

  /* Past-days journal sits directly on the sky (not in a card), so its text and
     lines use the sky ink too — plain --ink is dark in light mode and vanished on a night sky. */
  body.weather-active .journal-toggle,
  body.weather-active .journal-date,
  body.weather-active .journal-q,
  body.weather-active .journal-a,
  body.weather-active .journal-a b,
  body.weather-active .journal-empty,
  body.weather-active .journal-entry .comment,
  body.weather-active .journal-entry .comment-name { color: var(--weather-ink, #2B211B); }
  body.weather-active .journal-entry { border-left-color: color-mix(in srgb, var(--weather-ink, #2B211B) 55%, transparent); }
  body.weather-active .journal-entry .comments { border-top-color: color-mix(in srgb, var(--weather-ink, #2B211B) 40%, transparent); }
  body.weather-active .translate-inline { border-left-color: var(--weather-ink, #2B211B); }
  body.weather-active .eyebrow, body.weather-active .voice-card-prompt { color: var(--weather-ink, #2B211B); }
  /* Inside a card surface (white in light mode) the sky ink can be pale at
     night, which made Hindi translations and eyebrows near-invisible. Use the
     normal soft ink on card surfaces. */
  body.weather-active .card .translate-inline,
  body.weather-active .puzzle-card .translate-inline,
  body.weather-active .streak-card .translate-inline,
  body.weather-active .voice-card .translate-inline,
  body.weather-active .status-chip .translate-inline { color: var(--ink-soft); border-left-color: var(--line); }
  body.weather-active .card .eyebrow,
  body.weather-active .streak-card .eyebrow { color: var(--ink-soft); }
  .status-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .status-chip {
    flex: 1 1 220px; display: flex; align-items: center; gap: 8px;
    background: var(--surface); border: 1px solid var(--line); border-radius: 999px;
    padding: 8px 14px; font-size: 0.82rem;
  }
  .status-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .status-travel-flag { font-size: 0.8rem; line-height: 1; flex: none; }
  .status-chip input { border: none; background: transparent; color: var(--ink); font: inherit; flex: 1; min-width: 0; outline: none; }
  .status-chip input { text-overflow: ellipsis; }
  .status-chip input::placeholder { color: var(--ink-soft); text-overflow: ellipsis; }
  /* iOS dims disabled inputs (the partner's chip) and placeholders to a pale
     grey; force full-strength text so they stay readable. */
  .status-chip input, .status-chip input:disabled, .status-chip input:read-only { opacity: 1; -webkit-text-fill-color: var(--ink); color: var(--ink); }
  .status-chip input::placeholder { opacity: 1; -webkit-text-fill-color: var(--ink-soft); color: var(--ink-soft); }
  /* Links that sit directly on the weather sky (news / music / movies /
     "show top 5") use the sky ink, not the brown accent, which is nearly
     invisible on a night-blue sky. */
  body.weather-active .news-line .news-link,
  body.weather-active .music-line .music-link,
  body.weather-active .movie-line .movie-link,
  body.weather-active .chart-expand-btn { color: var(--weather-ink, #2B211B); font-weight: 700; text-decoration: underline; }
  /* SANDBOX EXPERIMENT: the partner's chip is tappable to preview their
     home screen's background — a subtle affordance, not a full button. */
  .status-chip-preview:hover { border-color: var(--accent); }
  .status-chip-active { border: 4px double var(--accent); padding: 6px 12px; background: color-mix(in srgb, var(--accent) 10%, var(--surface)); }
  .status-edit-btn { flex: none; background: none; border: none; color: var(--ink-soft); cursor: pointer; font-size: 0.95rem; line-height: 1; padding: 2px 4px; }

  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 26px 24px; box-shadow: 0 2px 10px var(--shadow); }
  .eyebrow { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-soft); display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
  .question { font-family: 'Manrope', sans-serif; font-weight: 700; font-size: 1.5rem; line-height: 1.3; text-wrap: balance; margin: 0 0 22px; }

  .answer-form { display: flex; flex-direction: column; gap: 10px; }
  textarea {
    width: 100%; resize: vertical; min-height: 84px; background: var(--surface-2);
    border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; color: var(--ink);
    font: inherit; font-size: 0.95rem; line-height: 1.5;
  }
  textarea:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .send-btn {
    align-self: flex-end; background: var(--accent); color: var(--on-accent); border: none;
    border-radius: 999px; padding: 10px 22px; font: inherit; font-weight: 700; font-size: 0.9rem; cursor: pointer;
  }
  .send-btn:hover { filter: brightness(1.05); }
  .send-btn:disabled { opacity: 0.55; cursor: default; }

  .waiting { display: flex; align-items: center; gap: 10px; color: var(--ink-soft); font-size: 0.9rem; padding: 6px 2px; }
  .waiting svg { width: 18px; height: 18px; flex: none; animation: drift 2.6s ease-in-out infinite; }
  @keyframes drift { 0%, 100% { transform: translateX(0) rotate(0deg); } 50% { transform: translateX(4px) rotate(6deg); } }
  @media (prefers-reduced-motion: reduce) { .waiting svg { animation: none; } }

  .answers-reveal { display: flex; flex-direction: column; gap: 14px; }
  .answer-bubble { border-radius: 14px; padding: 14px 16px; border: 1px solid var(--line); }
  .answer-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; }
  .answer-name { font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; }
  .answer-text { font-size: 0.98rem; line-height: 1.5; white-space: pre-wrap; margin: 0; }
  .translate-inline { display: block; margin-top: 6px; font-size: 0.88rem; font-style: italic; color: var(--ink-soft); border-left: 2px solid var(--line); padding-left: 8px; }
  .translate-inline-row { display: flex; align-items: baseline; gap: 6px; }
  .listen-inline { display: flex; align-items: center; gap: 6px; margin-top: 6px; font-size: 0.85rem; color: var(--ink-soft); }
  body.weather-active .listen-inline { color: inherit; opacity: 0.85; }
  .speak-btn { background: none; border: none; color: inherit; opacity: 0.6; cursor: pointer; padding: 0; line-height: 1; font-size: 0.92rem; flex: none; }
  .speak-btn:hover { opacity: 1; }
  .speak-btn:disabled { opacity: 0.3; cursor: default; }

  .voice-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
  .voice-card-title { font-family: 'Manrope', sans-serif; font-weight: 700; font-size: 0.92rem; }
  .voice-card-desc { font-size: 0.82rem; color: var(--ink-soft); margin: 0; line-height: 1.4; }
  .voice-card-error { font-size: 0.8rem; color: var(--bad, #B3261E); margin: 0; }
  .voice-card-prompt { font-size: 0.82rem; font-style: italic; color: var(--ink-soft); margin: 2px 0 0; }
  .voice-card-status-text { font-size: 0.8rem; color: var(--ink-soft); margin: 0; }
  .voice-card-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .voice-card-actions .mini-btn { border-radius: 16px; line-height: 1.25; padding: 9px 14px; }
  .voice-card-howto { margin: 2px 0 0; }
  .voice-card-howto summary {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    font-size: 0.82rem; font-weight: 600; color: var(--ink);
    cursor: pointer; list-style: none;
    background: var(--bg); border: 1px solid var(--line); border-radius: 10px;
    padding: 9px 12px;
  }
  .voice-card-howto summary::-webkit-details-marker { display: none; }
  .voice-card-howto summary::marker { content: ""; }
  /* A CSS-drawn chevron (two rotated borders) rather than a text glyph —
     a Unicode arrow character here previously got mangled into its escape
     name ("u25B8") somewhere in the Windows/git round trip, so this avoids
     non-ASCII source entirely and still reads as a standard expander bar. */
  .voice-card-howto-chevron {
    width: 7px; height: 7px; flex-shrink: 0;
    border-right: 2px solid var(--ink-soft); border-bottom: 2px solid var(--ink-soft);
    transform: rotate(-45deg);
    transition: transform 0.15s ease;
  }
  .voice-card-howto[open] summary .voice-card-howto-chevron { transform: rotate(45deg); margin-top: -3px; }
  .voice-card-howto .voice-card-prompt { margin: 8px 2px 0; }
  .voice-card-howto-app { display: flex; align-items: center; gap: 8px; margin: 8px 2px 0; font-size: 0.82rem; color: var(--ink-soft); }
  .voice-card-howto-icon { width: 30px; height: 30px; border-radius: 7px; flex-shrink: 0; }
  .voice-card-howto-steps { margin: 8px 0 0; padding-left: 20px; font-size: 0.82rem; color: var(--ink-soft); line-height: 1.5; }
  .voice-card-howto-steps li { margin: 0 0 6px; }
  .voice-card-howto-steps li:last-child { margin-bottom: 0; }

  .edit-btn { background: none; border: none; color: inherit; opacity: 0.65; cursor: pointer; font-size: 0.8rem; text-decoration: underline; padding: 0; font-family: inherit; }
  .edit-btn:hover { opacity: 1; }
  .edit-form { display: flex; flex-direction: column; gap: 8px; }
  .edit-form textarea { min-height: 64px; }
  /* The travel form sits at the top, over the sky wash, so it gets a solid card (same as the pill above it) to stay readable at night. */
  .travel-card { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 14px 16px; margin: 0 0 12px; }
  .edit-actions { display: flex; gap: 8px; justify-content: flex-end; }
  .mini-btn { border: none; border-radius: 999px; padding: 6px 14px; font: inherit; font-size: 0.8rem; font-weight: 700; cursor: pointer; }
  .mini-btn.primary { background: var(--accent); color: var(--on-accent); }
  .mini-btn.ghost { background: var(--surface-2); color: var(--ink); }
  .own-answer-visible { display: flex; flex-direction: column; gap: 8px; padding: 4px 2px 2px; }

  .comments { margin-top: 16px; padding-top: 14px; border-top: 1px dashed var(--line); display: flex; flex-direction: column; gap: 10px; }
  .journal-entry .comments { margin-top: 10px; padding-top: 10px; }
  .comment { display: flex; gap: 6px; font-size: 0.85rem; line-height: 1.4; }
  .comment-name { font-weight: 700; flex: none; }
  .comment-form { display: flex; gap: 8px; }
  .comment-form input { flex: 1; min-width: 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 8px 14px; color: var(--ink); font: inherit; font-size: 0.85rem; outline: none; }
  .comment-form input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .comment-send { background: var(--accent-ink); color: #fff; border: none; border-radius: 999px; padding: 8px 16px; font: inherit; font-size: 0.8rem; font-weight: 700; cursor: pointer; flex: none; }
  .comment-send:disabled, .comment-form input:disabled { opacity: 0.55; }

  .friend-ask-t { font-weight: 800; font-size: 1.05rem; margin: 0 0 6px; }
  .friend-ask-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .friend-ask-row .picker-btn { flex: 1; }
  .friend-ask-row .picker-btn.friend-yes { background: var(--accent); color: var(--on-accent, #fff); border-color: var(--accent); }
  .friend-ask-inline { margin: 4px 0 10px; }
  .share-card { text-align: center; }
  .share-prev { width: 100%; max-width: 260px; border-radius: 16px; margin: 6px auto 10px; display: block; box-shadow: 0 6px 18px rgba(120,60,30,0.15); }
  .share-msg { font-size: 0.92rem; opacity: 0.8; margin: 0 0 12px; }
  .share-row { display: flex; justify-content: center; gap: 12px; margin: 4px 0 8px; }
  .share-opt { display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 1px solid rgba(127,127,127,0.25); border-radius: 14px; padding: 12px 10px; min-width: 84px; font: inherit; font-size: 0.85rem; color: inherit; cursor: pointer; }
  .share-ic { display: block; line-height: 0; }
  .share-prev.small { max-width: 150px; }
  .share-card .picker-btn { display: block; width: 100%; margin-top: 8px; }
  .share-card .share-go { background: var(--accent); color: var(--on-accent, #fff); border-color: var(--accent); }
  .share-steps { text-align: left; margin: 4px 0 14px; padding-left: 22px; font-size: 0.92rem; line-height: 1.45; }
  .share-steps li { margin-bottom: 6px; }
  .share-note { font-size: 0.78rem; opacity: 0.65; margin: 4px 0 10px; }
  .celebrate-banner { margin: 0 0 12px; font-size: 1rem; box-shadow: 0 6px 18px rgba(120,60,30,0.10); background: #FFF1E4; }
  .streak-card { padding: 12px 18px !important; }
  .shout-box { flex-basis: 100%; display: flex; align-items: center; gap: 10px; background: rgba(168,82,42,0.08); border: 1px solid rgba(168,82,42,0.25); border-radius: 12px; padding: 10px 12px; font-size: 0.92rem; }
  .shout-box span { flex: 1; }
  .shout-go { background: #A8522A; color: #FFF8F1; border: 0; border-radius: 999px; padding: 7px 14px; font: inherit; font-weight: 700; cursor: pointer; }
  .shout-x { background: none; border: 0; font-size: 1.2rem; line-height: 1; color: inherit; opacity: 0.6; cursor: pointer; }
  .shout-link { flex-basis: 100%; background: none; border: 0; padding: 2px 0 0; text-align: left; color: inherit; opacity: 0.75; font: inherit; font-size: 0.88rem; text-decoration: underline; cursor: pointer; }
  .streak-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 18px 22px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
  .streak-text { font-size: 0.88rem; color: var(--ink-soft); }
  .streak-text strong { color: var(--ink); font-size: 1.05rem; }
  .streak-dots { display: flex; gap: 6px; }
  .streak-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--surface-2); border: 1px solid var(--line); }
  .streak-dot.filled { background: var(--good); border-color: var(--good); }

  .puzzle-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 22px; display: flex; flex-direction: column; gap: 14px; }
  .puzzle-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .puzzle-title { font-family: 'Manrope', sans-serif; font-weight: 700; font-size: 1.1rem; margin: 0; }
  .puzzle-progress { font-size: 0.8rem; color: var(--ink-soft); }
  .puzzle-explain { font-size: 0.83rem; color: var(--ink-soft); margin: 2px 0 4px; line-height: 1.4; }
  .puzzle-grid-wrap { position: relative; border-radius: 14px; overflow: hidden; touch-action: none; }
  .zoomable { touch-action: pan-x pan-y; -webkit-touch-callout: none; }
  .puzzle-grid-wrap.zoomable { touch-action: none; }
  .puzzle-zoom-overlay { position: fixed; inset: 0; background: #14100C; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 0; box-sizing: border-box; }
  .puzzle-zoom-overlay .puzzle-grid-wrap { width: 100vw; height: 100vh; border-radius: 0; box-shadow: none; }
  .puzzle-zoom-overlay .puzzle-grid { width: 100vmax; height: 100vmax; }
  .puzzle-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px; aspect-ratio: 1; border-radius: 14px; overflow: hidden; background: var(--surface-2); will-change: transform; }
  .puzzle-cell { background-repeat: no-repeat; background-size: 500% 500%; }
  .puzzle-grid.puzzle-grid-10 { grid-template-rows: repeat(2, 1fr); }
  .puzzle-grid.puzzle-jigsaw { display: block; gap: 0; }
  .depth-today { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: -4px 4px 16px; }
  .depth-today-label { font-size: 0.85rem; font-weight: 600; color: var(--ink-soft); }
  .depth-today-chips { display: flex; gap: 6px; }
  .depth-chip { border: 1px solid color-mix(in srgb, var(--ink) 30%, transparent); background: transparent; color: var(--ink); border-radius: 999px; padding: 5px 12px; font: inherit; font-size: 0.85rem; cursor: pointer; }
  .depth-chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
  .depth-note { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 0.92rem; }
  .depth-ok { background: var(--accent); color: var(--on-accent); border: none; border-radius: 999px; padding: 7px 16px; font: inherit; font-weight: 700; cursor: pointer; }
  .set-note { margin: 6px 14px 10px; font-size: 0.8rem; color: var(--ink-soft); }
  .puzzle-jigsaw svg { display: block; width: 100%; height: 100%; }
  .puzzle-cell.locked { background-image: none !important; background: var(--surface-2); display: flex; align-items: center; justify-content: center; }
  .puzzle-cell.locked svg { width: 16px; height: 16px; opacity: 0.28; }
  .puzzle-empty { display: flex; flex-direction: column; gap: 10px; align-items: center; text-align: center; padding: 20px 10px; color: var(--ink-soft); font-size: 0.88rem; }
  .puzzle-upload-btn { background: var(--accent); color: var(--on-accent); border: none; border-radius: 999px; padding: 9px 20px; font: inherit; font-weight: 700; font-size: 0.85rem; cursor: pointer; }
  .puzzle-upload-btn:disabled { opacity: 0.6; cursor: default; }
  .puzzle-replace { text-align: center; }
  .puzzle-replace-btn { background: none; border: none; color: var(--ink-soft); font: inherit; font-size: 0.8rem; text-decoration: underline; cursor: pointer; padding: 4px; }
  .puzzle-done-note { text-align: center; font-size: 0.85rem; color: var(--good); font-weight: 700; margin: 0; }
  .puzzle-setup { display: flex; flex-direction: column; gap: 8px; width: 100%; }
  .puzzle-setup input[type="text"] { width: 100%; background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 9px 14px; color: var(--ink); font: inherit; font-size: 0.85rem; outline: none; box-sizing: border-box; }
  .puzzle-setup input[type="text"]:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .puzzle-setup select.lang-select { width: 100%; background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 9px 14px; color: var(--ink); font: inherit; font-size: 0.85rem; outline: none; box-sizing: border-box; appearance: none; -webkit-appearance: none; padding-right: 38px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%238a7a6a' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 16px center; background-size: 12px 8px; }
  .puzzle-setup select.lang-select:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  /* Easier-to-read fields: placeholders were the browser's pale default, and the
     pill borders nearly matched the fill. iOS dims placeholders, so force full opacity. */
  .puzzle-setup input[type="text"], .puzzle-setup select.lang-select { font-size: 0.95rem; border-color: #C9AE95; }
  .puzzle-setup input[type="text"]::placeholder { color: var(--ink-soft); opacity: 1; -webkit-text-fill-color: var(--ink-soft); }
  @media (prefers-color-scheme: dark) {
    .puzzle-setup input[type="text"], .puzzle-setup select.lang-select { border-color: #4A5068; }
  }
  .puzzle-setup input[type="date"] { background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 8px 14px; color: var(--ink); font: inherit; font-size: 0.85rem; outline: none; box-sizing: border-box; }
  .puzzle-setup input[type="date"]:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .mud-wrap { position: relative; }
  .mud-room { background: linear-gradient(180deg, #DCE6F2 0%, #EEE7DE 100%); border-radius: 22px; padding: 20px 18px 54px; filter: grayscale(0.85) blur(1.2px); opacity: 0.62; pointer-events: none; user-select: none; }
  .mud-title { font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 1.25rem; text-align: center; margin-bottom: 14px; }
  .mud-clocks { display: flex; align-items: center; justify-content: center; gap: 16px; }
  .mud-clock { display: flex; flex-direction: column; align-items: center; min-width: 90px; }
  .mud-clock b { font-family: 'Manrope', sans-serif; font-size: 1.5rem; font-weight: 800; }
  .mud-lbl { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.75; }
  .mud-plane { font-size: 1.1rem; opacity: 0.7; }
  .mud-q { margin-top: 16px; background: rgba(255,255,255,0.7); border-radius: 16px; padding: 12px 14px; }
  .mud-q p { margin: 4px 0 8px; font-weight: 700; font-size: 1.02rem; }
  .mud-lock { font-size: 0.85rem; opacity: 0.8; }
  .card.mud-sheet { position: relative; margin-top: -38px; border-radius: 24px 24px 18px 18px; box-shadow: 0 -10px 30px rgba(60,40,20,0.16); }
  .reg-top { display: flex; flex-direction: column; align-items: center; gap: 8px; margin: 4px 0 18px; }
  .reg-top img { width: 52px; height: 52px; border-radius: 13px; display: block; box-shadow: 0 6px 18px rgba(80,50,30,0.12); }
  .reg-top .reg-name { font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 1.7rem; letter-spacing: -0.01em; }
  .reg-back { align-self: flex-start; padding: 6px 4px; font-size: 0.95rem; font-weight: 700; color: var(--accent); text-decoration: none; }
  .reg-title { font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 1.45rem; line-height: 1.2; margin: 0 0 4px; text-align: left; }
  .reg-sub { color: var(--ink-soft); font-size: 0.92rem; margin: 0 0 6px; text-align: left; }
  .reg-label { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-soft); margin: 10px 0 -2px 8px; text-align: left; }
  .reg-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .priv-note { display: flex; gap: 8px; align-items: flex-start; margin-top: 14px; padding: 10px 12px; border-radius: 12px; background: var(--surface-2); color: var(--ink-soft, var(--ink)); font-size: 0.85rem; line-height: 1.4; text-align: left; }
  .priv-lock { flex: none; }
  .qvote-opt { display: block; width: 100%; box-sizing: border-box; text-align: left; margin: 8px 0 0; padding: 12px 14px; border-radius: 14px; border: 1.5px solid var(--line); background: var(--surface-2); color: var(--ink); font: inherit; font-size: 0.95rem; line-height: 1.35; cursor: pointer; }
  .qvote-opt.mine { border-color: var(--accent, #A8522A); box-shadow: 0 0 0 2px rgba(168, 82, 42, 0.25); }
  .qvote-q { display: block; }
  .holiday-wrap { margin: 0 0 12px; }
  .holiday-card { padding: 12px 16px 6px; border-radius: 18px; background: var(--surface); border: 1px solid var(--line); margin-bottom: 8px; }
  .holiday-title { font-weight: 700; font-size: 1.02rem; color: var(--ink); line-height: 1.35; }
  .holiday-card .journal-toggle { margin-top: 2px; padding-left: 0; }
  .holiday-about { margin: 0 0 8px; font-size: 0.95rem; line-height: 1.45; color: var(--ink); }
  .qvote-mypick { margin: 8px 0 0; font-weight: 700; font-size: 1rem; line-height: 1.35; color: var(--ink); }
  .qvote-row { display: flex; align-items: center; gap: 8px; margin: 8px 0 0; }
  .qvote-row .qvote-opt { margin: 0; flex: 1; min-width: 0; }
  .qvote-speak { font-size: 1.25rem; padding: 8px 4px; opacity: 0.85; }
  .qvote-count { margin: 0 0 4px; font-size: 0.85rem; font-weight: 700; color: var(--ink); }
  .qvote-tag { display: block; margin-top: 6px; font-size: 0.78rem; font-weight: 700; opacity: 0.8; }
  .inv-steps { list-style: none; margin: 14px 0 4px; padding: 0; text-align: left; }
  .inv-steps li { display: flex; gap: 10px; align-items: flex-start; padding: 6px 0; font-size: 0.92rem; line-height: 1.35; color: var(--ink-soft, var(--ink)); }
  .inv-steps .n { flex: none; width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 700; border: 1.5px solid var(--line); color: var(--ink-soft, var(--ink)); }
  .inv-steps li.now { color: var(--ink); font-weight: 700; }
  .inv-steps li.now .n { background: var(--ink); color: var(--on-accent, #1b2140); border-color: var(--ink); }
  .inv-steps li.done { opacity: 1; }
  .inv-steps li.done .n { background: rgba(127, 200, 140, 0.25); border-color: rgba(127, 200, 140, 0.8); color: var(--ink); }
  .inv-steps .alt { background: none; border: 0; padding: 0; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
  .reg-chip { background: var(--surface-2); border: 1px solid var(--line); color: var(--ink); border-radius: 999px; padding: 10px 16px; font: inherit; font-size: 0.9rem; font-weight: 600; cursor: pointer; }
  .reg-chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .reg-more { background: none; border: none; color: var(--ink-soft); font: inherit; font-size: 0.82rem; text-decoration: underline; cursor: pointer; padding: 6px 4px; align-self: center; }
  .inv-code { background: var(--surface-2); border: 1px solid var(--line); border-radius: 18px; padding: 14px 16px; margin: 14px 0 12px; text-align: center; cursor: pointer; }
  .inv-code-label { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-soft); }
  .inv-code-value { font-family: 'Manrope', sans-serif; font-weight: 800; font-size: 1.6rem; letter-spacing: 0.02em; margin-top: 2px; word-break: break-all; }
  .inv-link { font-size: 0.82rem; color: var(--ink-soft); word-break: break-all; text-align: center; margin: 0 0 12px; }
  .inv-actions { display: flex; flex-direction: column; gap: 8px; }
  .reg-cta { padding: 14px 22px !important; font-size: 1rem !important; margin-top: 8px; }
  .travel-until-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .travel-lang-hint { margin: 4px 0; }
  .travel-lang-hint:empty { display: none; }
  .travel-until-label { font-size: 0.8rem; color: var(--ink-soft); white-space: nowrap; }
  .puzzle-setup-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .puzzle-choose-btn { background: var(--surface-2); border: 1px solid var(--line); color: var(--ink); border-radius: 999px; padding: 9px 16px; font: inherit; font-size: 0.83rem; cursor: pointer; }
  .puzzle-guess { display: flex; flex-direction: column; gap: 8px; }
  .puzzle-guess-row { display: flex; gap: 8px; }
  .puzzle-guess-row input { flex: 1; min-width: 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 9px 14px; color: var(--ink); font: inherit; font-size: 0.85rem; outline: none; }
  .puzzle-guess-row input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
  .puzzle-guess-btn { background: var(--accent-ink); color: #fff; border: none; border-radius: 999px; padding: 9px 18px; font: inherit; font-weight: 700; font-size: 0.83rem; cursor: pointer; flex: none; }
  .puzzle-guess-btn:disabled { opacity: 0.55; }
  .puzzle-guess-note { font-size: 0.83rem; color: var(--ink-soft); margin: 0; text-align: center; }
  .puzzle-question { font-size: 0.955rem; font-weight: 700; color: var(--ink); margin: 0; text-align: center; }
  .puzzle-batch-list { display: flex; flex-direction: column; gap: 12px; }
  .puzzle-batch-row { display: flex; flex-direction: column; gap: 6px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .puzzle-batch-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .nhie-past-row { padding: 10px 0; border-top: 1px solid var(--line); }
  .nhie-past-title { margin: 0 0 6px; font-weight: 700; font-size: 0.9rem; }
  .puzzle-batch-thumb { width: 44px; height: 44px; border-radius: 8px; object-fit: cover; flex: none; border: 1px solid var(--line); }
  .puzzle-batch-head { justify-content: flex-start; }
  .puzzle-batch-head .puzzle-batch-name { flex: 1; min-width: 0; }
  .puzzle-batch-name { font-size: 0.8rem; color: var(--ink-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .puzzle-batch-row input { width: 100%; box-sizing: border-box; background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 7px 12px; color: var(--ink); font: inherit; font-size: 0.82rem; outline: none; }
  .puzzle-batch-remove { background: none; border: none; color: var(--ink-soft); font-size: 0.9rem; cursor: pointer; padding: 2px 6px; flex: none; }
  .puzzle-locked { display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 4px; border-top: 1px dashed var(--line); margin-top: 4px; }

  .tab-bar { display: flex; gap: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 4px; }
  .tab-btn { position: relative; border: none; background: none; color: var(--ink-soft); font: inherit; font-weight: 700; font-size: 0.7rem; line-height: 1.15; padding: 8px 2px 7px; border-radius: 16px; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 3px; flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; text-align: center; }
  .tab-btn.active { background: var(--accent); color: var(--on-accent); }
  .tab-ico { font-size: 1.2rem; line-height: 1; }
  .puzzle-card .translate-inline { color: #5a4a3f; }
  .nhie-howto { font-size: 0.92rem; color: var(--ink-soft); border-top: 1px solid var(--line); padding-top: 10px; }
  .nhie-howto summary { cursor: pointer; font-weight: 700; color: var(--ink); }
  .nhie-howto ol { margin: 8px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
  .nhie-phrase { font-family: 'Manrope', sans-serif; font-weight: 700; font-size: 1.35rem; line-height: 1.35; margin: 0; text-align: center; }
  .nhie-choices { display: flex; gap: 12px; }
  .nhie-choice { flex: 1; border: 1px solid var(--line); background: var(--surface); color: var(--ink); border-radius: 16px; padding: 16px 10px; font: inherit; font-weight: 700; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .nhie-choice .emo { font-size: 2.2rem; line-height: 1; }
  .nhie-choice .lbl { font-size: 0.85rem; }
  .nhie-choice:disabled { opacity: 0.55; cursor: default; }
  .nhie-results { display: flex; gap: 12px; }
  .nhie-result { flex: 1; text-align: center; border-radius: 14px; border: 1px solid var(--line); padding: 14px 8px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .nhie-result .emo { font-size: 2.4rem; line-height: 1; }
  .nhie-result .who { font-weight: 700; font-size: 0.9rem; }
  .nhie-verdict { text-align: center; font-weight: 700; margin: 0; }
  .nhie-note { text-align: center; color: var(--ink-soft); font-size: 0.8rem; margin: 0; }
  .tab-badge { background: var(--accent-2); color: #fff; position: absolute; top: 3px; right: 6px; font-size: 0.6rem; font-weight: 700; border-radius: 999px; padding: 1px 5px; line-height: 1.3; }
  .tab-btn.active .tab-badge { background: var(--on-accent); color: var(--accent); }
  .tab-badge.alert, .tab-btn.active .tab-badge.alert { background: #D93B30; color: #fff; min-width: 9px; text-align: center; }
  .puzzle-flash { background: color-mix(in srgb, var(--good) 20%, var(--surface)); border: 1px solid var(--good); border-radius: 12px; padding: 11px 14px; font-size: 0.88rem; font-weight: 700; color: var(--ink); text-align: center; margin: 0; }

  .journal-toggle { background: none; border: none; color: var(--accent-ink); font: inherit; font-weight: 700; font-size: 0.85rem; cursor: pointer; padding: 6px 2px; text-align: left; display: flex; align-items: center; gap: 6px; }
  .journal-toggle .chevron { transition: transform 0.15s ease; }
  .journal-toggle.open .chevron { transform: rotate(90deg); }
  .journal { display: flex; flex-direction: column; gap: 14px; padding-top: 4px; }
  .journal-entry { border-left: 2px solid var(--line); padding-left: 14px; }
  .journal-date { font-size: 0.8rem; color: var(--ink-soft); letter-spacing: 0.04em; margin-bottom: 4px; }
  .journal-q { font-family: 'Manrope', sans-serif; font-weight: 600; font-size: 0.95rem; margin: 0 0 8px; }
  .journal-a { font-size: 0.85rem; margin-bottom: 4px; }
  .journal-a b { font-weight: 700; }
  .journal-empty { color: var(--ink-soft); font-size: 0.88rem; }

  /* Popups must scroll (Dec 11): a card taller than the screen (the invite card on a phone)
     was cut off top and bottom with no way to reach the rest. The overlay is the scroller;
     the two spacers center a short card and collapse for a tall one, and the bottom one
     keeps the last button clear of the phone's browser toolbar. */
  .picker-overlay { position: fixed; inset: 0; background: rgba(20,16,28,0.55); display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 0 16px; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; z-index: 20; }
  .picker-overlay::before { content: ""; flex: 1 0 max(16px, calc(env(safe-area-inset-top, 0px) + 8px)); }
  .picker-overlay::after { content: ""; flex: 1 0 calc(16px + env(safe-area-inset-bottom, 0px)); }
  @media (hover: none) and (pointer: coarse) { .picker-overlay::after { flex-basis: calc(140px + env(safe-area-inset-bottom, 0px)); } }
  .picker-overlay > * { flex: none; }
  .start-opt { display: flex; align-items: center; gap: 14px; width: 100%; text-align: left; margin-top: 14px; padding: 16px; border-radius: 16px; border: 1.5px solid rgba(168,82,42,0.35); background: rgba(168,82,42,0.07); color: inherit; font: inherit; cursor: pointer; }
  .start-opt:active { transform: scale(0.99); }
  .start-emoji { font-size: 1.9rem; line-height: 1; }
  .start-text { display: flex; flex-direction: column; gap: 4px; }
  .start-text strong { font-size: 1.05rem; }
  .start-text span { font-size: 0.88rem; opacity: 0.75; line-height: 1.35; }
  .vicini-card { background: #1B2450; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.22); border-radius: 20px; padding: 18px; margin: 18px 0; text-align: left; }
  .vicini-card h3 { margin: 0 0 4px; font-size: 1.1rem; color: #FFFFFF; overflow-wrap: anywhere; }
  .vicini-card p { margin: 0 0 12px; font-size: 0.92rem; line-height: 1.45; color: #E4E7F7; }
  .vicini-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .vicini-row .picker-btn { flex: 1; min-height: 46px; text-align: center; text-decoration: none; }
  .vicini-card .picker-btn { background: transparent; color: #FFFFFF; border-color: #AEB6DD; }
  .vicini-card .picker-btn.vicini-go, .vicini-form .picker-btn.vicini-go { background: #FFCF66; color: #1B1F3B; border-color: #FFCF66; }
  .vicini-card .vicini-by { margin: 12px 0 0; font-size: 0.78rem; color: #C8CDEB; }
  .vicini-card .vicini-err { margin: 10px 0 0; color: #FFD2C9; }
  .picker-card.vicini-form { background: #FFFFFF; color: #1B1F3B; }
  .picker-card.vicini-form h2 { color: #1B1F3B; }
  .picker-card.vicini-form p { color: #4A4F6B; margin-bottom: 14px; }
  .picker-card.vicini-form .vicini-note { font-size: 0.82rem; margin: 8px 0 12px; }
  .picker-card.vicini-form .vicini-err { color: #A3261B; font-weight: 700; }
  .picker-card.vicini-form .vicini-by { margin: 14px 0 0; font-size: 0.78rem; }
  .vicini-card p.vicini-free { font-weight: 800; color: #FFCF66; }
  .vicini-trial { margin: 14px 0 12px; padding: 14px; border-radius: 14px; background: #FFF1CC; color: #1B1F3B; text-align: center; }
  .vicini-trial strong { display: block; font-size: 1.35rem; margin-bottom: 4px; color: #1B1F3B; }
  .vicini-trial span { display: block; font-size: 0.9rem; line-height: 1.4; color: #1B1F3B; }
  .vicini-trial .vicini-after { margin-top: 8px; font-size: 0.8rem; color: #4A4F6B; }
  .vicini-link { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 46px; margin: 10px 0 4px; padding: 10px 16px; border-radius: 999px; border: 1px solid #AEB6DD; background: #1B2450; color: #FFFFFF; font: inherit; cursor: pointer; text-align: left; }
  .vicini-link-main { font-weight: 800; font-size: 0.95rem; color: #FFFFFF; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vicini-link-sub { font-weight: 700; font-size: 0.82rem; color: #FFCF66; flex-shrink: 0; }
  .crown-row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
  .crown-pill { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; max-width: 100%; padding: 6px 16px; border-radius: 999px; border: 1px solid #AEB6DD; background: #1B2450; color: #FFFFFF; font: inherit; font-weight: 800; font-size: 0.88rem; cursor: pointer; }
  .crown-pill[aria-expanded=true] { border-color: #FFCF66; }
  .crown-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .crown-marks { flex: none; font-size: 1.05rem; letter-spacing: 1px; }
  .crown-list { flex: 1 1 100%; margin: 0; padding: 12px 16px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.22); background: #1B2450; color: #FFFFFF; list-style: none; }
  .crown-list li { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; font-size: 0.92rem; }
  .crown-list li b { min-width: 0; overflow-wrap: anywhere; }
  .crown-list li span { flex: none; color: #C8CDEB; }
  .crown-mine { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid rgba(255,255,255,0.18); }
  .crown-mine b { display: block; overflow-wrap: anywhere; }
  .crown-mine small { color: #C8CDEB; }
  .crown-mine .picker-btn { flex: none; min-height: 44px; }
  .vicini-flag { text-align: right; margin-bottom: 9px; }
  .vicini-flag span { position: relative; display: inline-block; background: #FFCF66; color: #1B1F3B; font-weight: 800; font-size: 0.78rem; padding: 5px 10px; border-radius: 10px; }
  .vicini-flag span::after { content: ""; position: absolute; right: 34px; top: 100%; border: 7px solid transparent; border-top: 8px solid #FFCF66; border-bottom: 0; }
  .vicini-types { display: flex; gap: 6px; }
  .vicini-types .picker-btn { flex: 1; padding: 12px 4px; font-size: 0.88rem; }
  .vicini-form .picker-btn { background: #FFFFFF; color: #1B1F3B; border-color: #8A8FA8; }
  .vicini-types .picker-btn.on { background: #1B2450; color: #FFFFFF; border-color: #1B2450; }
  .vicini-name { width: 100%; font: inherit; font-size: 16px; padding: 12px 14px; border-radius: 12px; border: 1px solid #8A8FA8; background: #FFFFFF; color: #1B1F3B; }
  .vicini-name::placeholder { color: #5F6480; opacity: 1; }
  .picker-card { background: var(--surface); border-radius: var(--radius); padding: 30px 26px; max-width: 360px; width: 100%; text-align: center; box-shadow: 0 8px 30px var(--shadow); }
  .picker-card h2 { font-family: 'Manrope', sans-serif; font-weight: 700; font-size: 1.3rem; margin: 0 0 6px; }
  .picker-card p { color: var(--ink-soft); font-size: 0.88rem; margin: 0 0 20px; }
  .picker-choices { display: flex; flex-direction: column; gap: 10px; }
  .picker-btn { border: 1px solid var(--line); background: var(--surface-2); color: var(--ink); border-radius: 12px; padding: 12px 16px; font: inherit; font-weight: 700; font-size: 0.95rem; cursor: pointer; }
  .picker-btn:hover { border-color: var(--accent); }

  .switch-row { text-align: center; }
  @keyframes voicePulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
  .speak-btn.voice-new { opacity: 1; animation: voicePulse 1.4s ease-in-out infinite; }
  .voice-new-banner { display: flex; gap: 10px; align-items: center; margin: 0 0 12px; padding: 12px 14px; border-radius: 16px; background: rgba(255, 214, 102, 0.18); border: 1px solid rgba(255, 214, 102, 0.55); color: var(--ink); font-size: 0.95rem; line-height: 1.35; font-weight: 600; }
  .vnb-ico { font-size: 1.3rem; flex: none; }
  .voice-card.voice-spotlight { border: 1.5px solid rgba(255, 214, 102, 0.7); box-shadow: 0 0 0 4px rgba(255, 214, 102, 0.12); }
  .voice-badges { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .voice-badge { font-size: 0.8rem; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--line); opacity: 0.75; }
  .voice-badge.on { opacity: 1; border-color: rgba(127, 200, 140, 0.8); background: rgba(127, 200, 140, 0.15); }
  .voice-fold { margin-top: 10px; }
  .voice-collapsed { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; width: 100%; box-sizing: border-box; margin: 6px 0 0; padding: 13px 16px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-size: 0.95rem; cursor: pointer; text-align: left; }
  .voice-collapsed .vc-left { font-weight: 700; }
  .voice-collapsed .vc-edit { opacity: 0.8; text-decoration: underline; }
  .settings-open-row { text-align: center; margin: 22px 0 8px; }
  .settings-open { background: var(--surface); border: 1px solid var(--line); color: var(--ink); font: inherit; font-size: 1rem; font-weight: 700; padding: 12px 26px; border-radius: 999px; cursor: pointer; }
  .settings-sheet { padding: 6px 2px 30px; }
  .settings-top { display: flex; align-items: center; justify-content: space-between; margin: 6px 4px 14px; }
  .settings-top h2 { margin: 0; font-size: 1.5rem; color: var(--ink); }
  .settings-done { background: none; border: 0; color: var(--ink); font: inherit; font-size: 1rem; font-weight: 700; cursor: pointer; padding: 8px 4px; }
  .set-group { margin: 0 0 18px; }
  .set-group-title { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--ink-soft, var(--ink)); opacity: 0.8; margin: 0 6px 8px; }
  .set-box { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; overflow: hidden; }
  .set-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; box-sizing: border-box; padding: 15px 16px; background: none; border: 0; border-top: 1px solid var(--line); color: var(--ink); font: inherit; font-size: 1rem; text-align: left; text-decoration: none; cursor: pointer; }
  .set-box > .set-row:first-child { border-top: 0; }
  .set-row-end { opacity: 0.6; font-size: 0.95rem; flex: none; }
  .set-row.danger { color: #D2453B; justify-content: center; font-weight: 700; }
  .set-group .voice-card { margin: 0; }
  .foot-links { margin-top: 8px; }
  .foot-group { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0 6px; margin: 2px 0; }
  .foot-group .switch-link { font-size: 0.85rem; padding: 6px 4px; }
  .foot-sep { opacity: 0.55; font-size: 0.85rem; }
  .foot-quiet .switch-link { font-size: 0.75rem; opacity: 0.8; }
  body.weather-active .foot-sep { color: var(--weather-ink, #2B211B); }
  .switch-link { background: none; border: none; color: var(--ink-soft); font: inherit; font-size: 0.8rem; text-decoration: underline; cursor: pointer; padding: 4px; }
  /* The traveling button and (under it) the notifications link now sit
     right at the top of the page, directly over the full-height weather
     sky wash — too low-contrast there as plain text, so they get the same
     solid pill surface as the clock/status cards instead. Text inside
     switches to the stronger --ink (not --ink-soft) for the same reason. */
  .top-action-row {
    background: var(--surface); border: 1px solid var(--line); border-radius: 999px;
    padding: 10px 16px; text-align: center; margin: 0 0 12px;
  }
  .top-action-row .switch-link { color: var(--ink); }
  .offline-note { text-align: center; font-size: 0.8rem; color: var(--ink-soft); padding: 4px 8px; }
  .cdt { text-align: center; font-size: 0.8rem; color: var(--ink-soft); padding: 2px 8px; }
  /* SANDBOX EXPERIMENT: the fun-local-news line — same muted, centered
     treatment as .cdt so it doesn't compete for attention, just the
     headline itself underlined as a link out to the source. */
  .news-line { text-align: center; font-size: 0.95rem; color: var(--ink-soft); padding: 2px 8px; margin: 0; text-wrap: balance; }
  .news-link { color: var(--accent); text-decoration: underline; }
  /* SANDBOX EXPERIMENT: the music/movies chart lines — same muted,
     centered treatment as .news-line, with a small inline play button for
     the #1 song/trailer preview clip and an "expand to top 5" toggle. */
  .theme-song { margin: 4px 8px 10px; padding: 12px 14px; border-radius: 18px; background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.22); }
  .theme-song-row { display: flex; align-items: center; gap: 12px; }
  .theme-song-art { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; flex: none; }
  .theme-song-text { flex: 1; min-width: 0; }
  .theme-song-label { margin: 0 0 2px; font-size: 0.8rem; font-weight: 700; letter-spacing: 0.04em; color: var(--ink-soft); }
  .theme-song .theme-song-line { text-align: left; padding: 0; }
  .theme-song-reason { margin: 8px 0 0; font-size: 0.95rem; color: var(--ink); }
  .theme-song-alba { margin: 8px 0 0; font-size: 0.8rem; }
  .theme-song-alba a { color: var(--ink-soft); }
  .theme-song-alba .alba-backup { margin: 8px 0 0; color: var(--ink-soft); font-size: 0.8rem; user-select: text; -webkit-user-select: text; }
  .theme-song-alba .alba-partner { margin: 0 0 8px; color: var(--ink-soft); font-size: 0.8rem; }
  .theme-song-alba .alba-more { margin: 0 0 4px; color: var(--ink); font-size: 0.85rem; }
  .theme-song-alba .alba-links { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0 0; }
  .theme-song-alba .alba-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 4px 16px 4px 5px; border-radius: 999px; background: #131A3B; color: #FFFFFF; font-size: 0.9rem; font-weight: 700; text-decoration: none; box-sizing: border-box; }
  .theme-song-alba .alba-btn .alba-btn-icon { width: 32px; height: 32px; border-radius: 50%; background: #F5B160; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .theme-song-alba .alba-btn .alba-btn-icon svg { width: 22px; height: 22px; }
  body.weather-active .theme-song-alba .alba-btn { box-shadow: inset 0 0 0 1px rgba(255,255,255,0.22); }
  .theme-song-tag { display: inline-block; margin-left: 6px; padding: 0 7px; border-radius: 999px; border: 1px solid currentColor; font-size: 0.68rem; font-weight: 600; letter-spacing: 0; }
  /* "New: Alba" pill (Mark, Dec 10): same look as the Alba ad tag. Fixed
     colors so it reads the same on the sky look and the light look. */
  .alba-pill-wrap { position: relative; margin: 10px 0 4px; }
  .alba-pill { display: flex; align-items: center; gap: 14px; padding: 10px 22px 10px 18px; min-height: 64px; border-radius: 999px; background: #131A3B; color: #FFFFFF; text-decoration: none; font-family: inherit; box-sizing: border-box; }
  .alba-pill-left { display: flex; flex-direction: column; align-items: center; gap: 2px; flex-shrink: 0; }
  .alba-pill-name { font-size: 15px; font-weight: 700; line-height: 1; color: #FFFFFF; }
  .alba-pill-icon { width: 44px; height: 44px; border-radius: 50%; background: #F5B160; display: flex; align-items: center; justify-content: center; }
  .alba-pill-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .alba-pill-new { font-size: 11px; font-weight: 700; letter-spacing: 0.16em; color: #F5B160; }
  .alba-pill-by { font-size: 15px; line-height: 1.2; color: #C8CDEB; }
  .alba-pill-sub { font-size: 19px; line-height: 1.2; font-weight: 600; color: #F5B160; }
  body.weather-active .alba-pill { box-shadow: inset 0 0 0 1px rgba(255,255,255,0.22); }
  .music-line, .movie-line { text-align: center; font-size: 0.95rem; color: var(--ink-soft); padding: 2px 8px; margin: 0; text-wrap: balance; }
  .music-link, .movie-link { color: var(--accent); text-decoration: underline; }
  .chart-play-btn { background: none; border: none; color: inherit; opacity: 0.7; cursor: pointer; padding: 0 2px; line-height: 1; font-size: 0.92rem; vertical-align: middle; }
  .chart-play-btn:hover { opacity: 1; }
  .chart-play-btn:disabled { opacity: 0.3; cursor: default; }
  .chart-expand-btn { background: none; border: none; color: var(--accent); text-decoration: underline; cursor: pointer; padding: 0; font: inherit; font-size: 0.85rem; }
  .chart-list { max-width: 420px; margin: 4px auto 0; padding: 0; list-style: none; text-align: left; }
  .chart-list li { display: flex; align-items: center; gap: 8px; padding: 4px 8px; font-size: 0.88rem; color: var(--ink-soft); }
  .chart-list .chart-rank { font-weight: 700; color: var(--ink); width: 1.2em; flex: none; text-align: right; }
  .chart-list .chart-title { color: var(--ink); }
  /* SANDBOX EXPERIMENT: the expanded "share a recent photo" image — sits
     inline below the voice-card's collapsed line, same expand-in-place
     spot as the chart-list above, capped so a tall portrait photo never
     dominates the page. */
  .photo-row { display: flex; gap: 12px; align-items: flex-start; margin-top: 10px; }
  .photo-thumb { width: 84px; height: 84px; object-fit: cover; border-radius: 10px; border: 2px solid var(--accent); cursor: pointer; background: var(--surface-2); flex: none; }
  .photo-meta { flex: 1; min-width: 0; font-size: 14px; color: var(--ink); }
  .photo-meta .photo-who { font-weight: 600; }
  .photo-caption { margin: 4px 0 0; overflow-wrap: anywhere; }
  .photo-hint { font-size: 12px; color: var(--ink-soft); margin: 2px 0 0; }
  .photo-comment { width: 100%; box-sizing: border-box; margin-top: 10px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line, #ccc); background: var(--surface); color: var(--ink); font: inherit; }
  .photo-zoom-wrap { position: relative; overflow: hidden; border-radius: 10px; margin-top: 8px; touch-action: pan-y; }
  .photo-zoom-wrap .shared-photo { margin-top: 0; will-change: transform; transform-origin: center center; }
  .photo-zoom-overlay .photo-zoom-wrap { width: 100vw; height: 100vh; margin: 0; border-radius: 0; touch-action: none; }
  .photo-zoom-overlay .photo-zoom-wrap .shared-photo { width: 100%; height: 100%; max-height: none; border-radius: 0; object-fit: contain; background: transparent; }
  .photo-zoom-close { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 12px); right: 14px; width: 40px; height: 40px; border-radius: 20px; border: 0; background: rgba(0,0,0,0.55); color: #fff; font-size: 20px; z-index: 2; cursor: pointer; }
  .shared-photo { display: block; width: 100%; max-height: 60vh; object-fit: contain; border-radius: 10px; margin-top: 8px; background: var(--surface-2); }
  .video-thumb-wrap { position: relative; display: inline-block; flex: none; line-height: 0; cursor: pointer; }
  .video-thumb-play { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 32px; height: 32px; border-radius: 16px; background: rgba(0,0,0,0.55); color: #fff; font-size: 14px; line-height: 32px; text-align: center; pointer-events: none; }
  .video-wrap { background: #000; }
  .link-row { margin: 8px 0 12px; }
  .link-open { display: inline-block; margin-top: 4px; font-weight: 600; word-break: break-all; color: inherit; text-decoration: underline; }
  .video-wrap .shared-video { background: #000; }
  .video-play { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 64px; height: 64px; border-radius: 32px; border: none; background: rgba(0,0,0,0.55); color: #fff; font-size: 26px; cursor: pointer; }
  .video-mute { position: absolute; right: 10px; bottom: 18px; width: 40px; height: 40px; border-radius: 20px; border: none; background: rgba(0,0,0,0.55); color: #fff; font-size: 18px; cursor: pointer; }
  .video-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 8px; background: rgba(255,255,255,0.25); cursor: pointer; }
  .video-bar-fill { height: 100%; width: 0; background: #fff; }
  [hidden] { display: none !important; }

  /* ===== Live-sky look (Nov 2026 redesign) =====
     When the partner's weather is known (body.weather-active), the whole
     room sits on their real sky (see applyWeatherSky) and everything else
     becomes frosted glass with white text, like Raise Your Right Hand.
     Done mostly through the color tokens, so every card follows. */
  body.weather-active {
    --bg: rgba(10,16,42,0.34);
    --surface: rgba(10,16,42,0.40);
    --surface-2: rgba(255,255,255,0.12);
    --ink: #FFFFFF;
    --ink-soft: rgba(255,255,255,0.84);
    --line: rgba(255,255,255,0.22);
    --accent: #FFFFFF;
    --accent-ink: #AEB9FF;
    --accent-2: #8E9BFF;
    --on-accent: #151A33;
    --good: #9BE7B4;
    --shadow: rgba(0,0,0,0.22);
    --weather-ink: #FFFFFF;
    color-scheme: dark;
    background: #0B1230;
    color: #FFFFFF;
    padding-bottom: calc(118px + env(safe-area-inset-bottom, 0px));
  }
  body.weather-active #app { text-shadow: 0 1px 6px rgba(0,0,0,0.22); }
  body.weather-active input, body.weather-active textarea, body.weather-active select, body.weather-active button { text-shadow: none; }
  body.weather-active input::placeholder, body.weather-active textarea::placeholder { color: rgba(255,255,255,0.72); }
  body.weather-active .card,
  body.weather-active .clocks,
  body.weather-active .status-chip,
  body.weather-active .streak-card,
  body.weather-active .top-action-row,
  body.weather-active .voice-card,
  body.weather-active .puzzle-card,
  body.weather-active .edit-form,
  body.weather-active .weather-widget-detail {
    background: var(--surface);
    border: 1px solid var(--line);
    -webkit-backdrop-filter: blur(16px) saturate(140%);
    backdrop-filter: blur(16px) saturate(140%);
    box-shadow: none;
  }
  body.weather-active .card { border-radius: 26px; }
  /* Pop-up sheets (the invite card and the rest) on the sky look (Mark, Dec 4):
     the glass surface let the room behind show through, so the invite steps
     sat on top of the clock and room text and were hard to read. A blurred,
     darker backdrop and a near-solid card keep them readable. */
  body.weather-active .picker-overlay { background: rgba(6,10,28,0.70); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
  body.weather-active .picker-card { background: rgba(18,24,52,0.94); border: 1px solid var(--line); }
  .inv-ans-ta::placeholder, body.weather-active .inv-ans-ta::placeholder, body.weather-active textarea.inv-ans-ta::placeholder { color: #6B5444 !important; opacity: 1; }
  /* Cream fields: the placeholder must be dark enough on cream (5.8:1) and iOS must not dim it. */
  .cream-field::placeholder, body.weather-active .cream-field::placeholder { color: #6B5444 !important; opacity: 1; -webkit-text-fill-color: #6B5444; }
  body.weather-active .puzzle-card .translate-inline { color: var(--ink-soft); }
  body.weather-active .comment-send, body.weather-active .puzzle-guess-btn { background: #FFFFFF; color: #151A33; }
  body.weather-active .weather-widget-detail { max-width: none; border-radius: 20px; }
  body.weather-active .trend-bar-fill { background: #FFFFFF; }

  /* Hero: the partner's local time, big, over their sky. */
  .sky-top { display: flex; align-items: center; gap: 8px; }
  .sky-pill { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 19px; background: rgba(10,16,42,0.34); border: 1px solid rgba(255,255,255,0.24); color: #FFFFFF; font: inherit; font-size: 0.86rem; font-weight: 700; text-decoration: none; cursor: pointer; white-space: nowrap; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  .sky-pill svg { width: 16px; height: 16px; flex: none; }
  .sky-pill.round { width: 38px; padding: 0; justify-content: center; }
  .sky-pill.code { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
  .sky-spacer { flex: 1 1 auto; }
  .sky-hero { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; padding: 16px 0 4px; }
  .sky-hero-label { font-size: 0.74rem; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; }
  .sky-hero-time { white-space: nowrap; font-size: clamp(3rem, 16.5vw, 5rem); font-weight: 800; letter-spacing: -0.04em; line-height: 1; margin-top: 6px; font-variant-numeric: tabular-nums; text-shadow: 0 4px 24px rgba(0,0,0,0.28); }
  .sky-hero-weather { margin-top: 8px; background: none; border: none; color: #FFFFFF; font: inherit; font-size: 1.05rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 6px; text-shadow: 0 1px 8px rgba(0,0,0,0.30); }
  .sky-hero-weather svg { width: 20px; height: 20px; }
  .sky-hero-weather { flex-wrap: wrap; justify-content: center; }
  .sky-hero-you { font-size: 0.9rem; font-weight: 600; opacity: 0.95; }
  .sky-hero-you .clock-time { font-size: inherit; font-weight: inherit; }
  .sky-credit { font-size: 0.7rem; font-weight: 600; color: rgba(255,255,255,0.86); text-decoration: none; margin-top: 2px; }
  .sky-room-name { text-align: center; font-size: 1rem; font-weight: 800; margin-top: 6px; }

  /* Floating glass tab bar at the bottom of the screen. */
  .tab-bar.floating {
    position: fixed; z-index: 30; left: 50%; transform: translateX(-50%);
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    width: min(532px, calc(100% - 24px)); box-sizing: border-box;
    height: 70px; padding: 6px; gap: 2px; border-radius: 35px; align-items: stretch;
    background: rgba(10,16,42,0.58); border: 1px solid rgba(255,255,255,0.20);
    -webkit-backdrop-filter: blur(18px) saturate(150%); backdrop-filter: blur(18px) saturate(150%);
    box-shadow: 0 12px 34px rgba(0,0,0,0.30);
  }
  .tab-bar.floating .tab-btn { color: rgba(255,255,255,0.82); border-radius: 29px; justify-content: center; font-size: 0.66rem; padding: 4px 2px; }
  .tab-bar.floating .tab-btn.active { background: rgba(255,255,255,0.20); color: #FFFFFF; }
  .tab-bar.floating .tab-ico svg { width: 22px; height: 22px; display: block; }
  .tab-bar.floating .tab-badge { top: 2px; right: calc(50% - 22px); background: rgba(255,255,255,0.22); color: #FFFFFF; }
  .tab-bar.floating .tab-badge.alert { background: #E5372B; }

  /* Stars on a dusk or night sky. */
  body.sky-night #weather-sky::after, body.sky-dusk #weather-sky::after {
    content: ""; position: absolute; inset: 0 0 45% 0; pointer-events: none; opacity: 0.8;
    background-image:
      radial-gradient(1.2px 1.2px at 8% 12%, #fff 99%, transparent),
      radial-gradient(1px 1px at 22% 30%, #fff 99%, transparent),
      radial-gradient(1.4px 1.4px at 38% 8%, #fff 99%, transparent),
      radial-gradient(1px 1px at 54% 22%, #fff 99%, transparent),
      radial-gradient(1.2px 1.2px at 70% 10%, #fff 99%, transparent),
      radial-gradient(1px 1px at 86% 26%, #fff 99%, transparent),
      radial-gradient(1.3px 1.3px at 94% 6%, #fff 99%, transparent),
      radial-gradient(1px 1px at 14% 52%, #fff 99%, transparent),
      radial-gradient(1px 1px at 62% 46%, #fff 99%, transparent),
      radial-gradient(1.2px 1.2px at 80% 58%, #fff 99%, transparent),
      radial-gradient(1px 1px at 32% 64%, #fff 99%, transparent);
  }
  body.sky-dusk #weather-sky::after { opacity: 0.55; }
</style>
<link rel="manifest" id="manifestLink" href="/manifest.json">
<meta name="theme-color" content="#FAF6EE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161320" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Nearune">
</head>
<body>
<div id="weather-sky"></div>
<div id="app"></div>
<script>
(function () {
  "use strict";

  var ROOM = "__ROOM__";
  var RP = ROOM ? "/r/" + ROOM : "";
  // The code shown to people: the admin may have given the room a newer one.
  function displayCode() { return (typeof state !== "undefined" && state && state.roomCode) || ROOM; }
  try {
    var manifestLinkEl = document.getElementById("manifestLink");
    if (manifestLinkEl) manifestLinkEl.href = RP + "/manifest.json";
  } catch (e) {}

  // The original room keeps its real placeholder names (Mark & Nikita) for
  // backward compatibility. Every other room gets generic, un-presuming
  // placeholders — a new couple should never see someone else's name before
  // they've registered their own.
  var PEOPLE = ROOM ? {
    mark: { name: "Person A", tz: "UTC", city: "", color: "var(--accent-ink)" },
    nikita: { name: "Person B", tz: "UTC", city: "", color: "var(--accent-2)" }
  } : {
    mark: { name: "Mark", tz: "America/Los_Angeles", city: "San Mateo", color: "var(--accent-ink)" },
    nikita: { name: "Nikita", tz: "Asia/Kolkata", city: "Delhi", color: "var(--accent-2)" }
  };

  // Registration supplies the real name/location/language per person — these
  // wrap PEOPLE so every display spot reads the registered value once it
  // exists, falling back to the original placeholders before that.
  function personName(key) {
    var p = state.people && state.people[key];
    return (p && p.name) || PEOPLE[key].name;
  }
  // Friendlier than the raw "Person A"/"Person B" placeholder specifically
  // for inviting someone who hasn't registered yet — once they have a real
  // name on file, that's used instead.
  function inviteeLabel(key) {
    var p = state.people && state.people[key];
    return (p && p.name) || "your partner";
  }
  function personLocation(key) {
    var p = state.people && state.people[key];
    return (p && p.location) || PEOPLE[key].city;
  }
  // Single source of truth for the language picker (registration/invite
  // forms use a dropdown built from this list, so it's impossible to type
  // an unrecognized language or a typo like "Australian" — see LANGUAGES
  // below and its use in selectField()).
  var LANGUAGES = [
    ["English", "en"], ["Hindi", "hi"], ["Spanish", "es"], ["French", "fr"], ["German", "de"],
    ["Portuguese", "pt"], ["Italian", "it"], ["Mandarin Chinese", "zh"], ["Japanese", "ja"],
    ["Korean", "ko"], ["Arabic", "ar"], ["Farsi (Persian)", "fa"], ["Russian", "ru"],
    ["Bengali", "bn"], ["Punjabi", "pa"], ["Gujarati", "gu"], ["Marathi", "mr"], ["Tamil", "ta"],
    ["Telugu", "te"], ["Urdu", "ur"], ["Dutch", "nl"], ["Polish", "pl"], ["Turkish", "tr"],
    ["Vietnamese", "vi"], ["Thai", "th"], ["Indonesian", "id"], ["Tagalog (Filipino)", "tl"],
    ["Greek", "el"], ["Hebrew", "he"], ["Swedish", "sv"], ["Norwegian", "no"],
    ["Ukrainian", "uk"], ["Romanian", "ro"], ["Czech", "cs"], ["Swahili", "sw"],
    ["Gibberish", "gib"], ["Klingon", "tlh"]
  ];
  // The relationship picker shown to whoever registers first (see
  // registrationFlow()) — value is what's sent as the relationship field
  // to /api/register and stored once on the room (see questionPoolFor()
  // below for how it picks the daily question pool).
  var RELATIONSHIPS = [
    ["significant_other", "Significant other / partner"],
    ["family", "Family"],
    ["friend", "Friend"],
    ["its_complicated", "It's complicated"]
  ];
  var LANG_NAME_TO_CODE = (function () {
    var m = {};
    LANGUAGES.forEach(function (pair) { m[pair[0].toLowerCase()] = pair[1]; });
    m.mandarin = "zh"; m.chinese = "zh"; m.persian = "fa"; m.farsi = "fa"; m.filipino = "tl"; m.tagalog = "tl";
    return m;
  })();
  function normalizeLangCode(raw) {
    var s = (raw || "").trim().toLowerCase();
    if (!s) return null;
    if (LANG_NAME_TO_CODE[s]) return LANG_NAME_TO_CODE[s];
    if (/^[a-z]{2}$/.test(s)) return s;
    var first = s.split(/[\s(,]/)[0];
    if (LANG_NAME_TO_CODE[first]) return LANG_NAME_TO_CODE[first];
    // Not a language we recognize (e.g. someone typed a country or a typo,
    // like "Australian") — guessing a 2-letter code from the first letters
    // (e.g. "au") produces an invalid target language for the translate
    // API, which then shows its raw error text as if it were a translation.
    // Safer to say "unknown" than to guess wrong.
    return null;
  }
  // While a trip is on (its real start date to its return date), the
  // language picked for the trip wins over the home language.
  function travelLanguageNow(p) {
    if (!p || !p.travelLocation || !p.travelLanguage) return "";
    var today = dateKey(new Date());
    if (p.travelUntil && p.travelUntil < today) return "";
    if (p.travelFrom && p.travelFrom > today) return "";
    return p.travelLanguage;
  }
  function langCodeFor(key) {
    var p = state.people && state.people[key];
    var code = p && normalizeLangCode(travelLanguageNow(p) || p.language);
    if (code) return code;
    // The legacy room defaults its unregistered Nikita slot to Hindi (always
    // has). Any other room has no idea what language its people speak until
    // they actually register one, so it stays English (no translation) until
    // then — a brand-new couple shouldn't see Hindi appear out of nowhere.
    if (!ROOM && key === "nikita") return "hi";
    return "en";
  }
  function otherKeyOf(key) { return key === "mark" ? "nikita" : "mark"; }
  function questionTargetLang() {
    var mLang = langCodeFor("mark"), nLang = langCodeFor("nikita");
    if (mLang !== "en") return mLang;
    if (nLang !== "en") return nLang;
    return null;
  }

  // Three separate question pools, one per relationship type (see
  // RELATIONSHIPS above and questionPoolFor() below). QUESTIONS_SIGNIFICANT_OTHER
  // is the original list, unchanged, so every room created before the
  // relationship picker existed (including the legacy main room) keeps
  // getting exactly the questions it always has.
  var QUESTIONS_SIGNIFICANT_OTHER_V1 = [
    "What made you smile today, even for a second?",
    "If you were here right now, what would we be doing?",
    "What's a small thing from today you wish I'd seen?",
    "What song has been stuck in your head this week?",
    "What's the best thing you ate today?",
    "If we could teleport for one hour tonight, where would we go?",
    "What's a memory of us that randomly popped into your head recently?",
    "What's something you're looking forward to this week?",
    "What did your morning look like today, minute by minute?",
    "What's a word in your language you wish existed in mine?",
    "What's the last thing that made you laugh out loud?",
    "If you could hand me one item from where you are right now, what would it be?",
    "What's a small comfort that got you through today?",
    "What's something you learned about yourself this year?",
    "What would our perfect lazy Sunday look like?",
    "What's a smell that instantly reminds you of home?",
    "What's a skill you'd want to learn together?",
    "What's the view from wherever you're sitting right now?",
    "What's a compliment you got recently that you're still thinking about?",
    "What's your comfort show or movie right now?",
    "If we adopted a pet tomorrow, what would we get and what would we name it?",
    "What's something ordinary about today that you're grateful for?",
    "What's a place you've never been but really want to see?",
    "What's your current favorite way to waste ten minutes?",
    "What's something you're proud of yourself for this week?",
    "What's a food you want to cook for me someday?",
    "What's the weather doing where you are, and how does it feel?",
    "What's a childhood memory that came to mind recently?",
    "What's something you noticed about people today that stuck with you?",
    "If you had a free afternoon right now, what would you do with it?",
    "What's a tiny habit you've picked up lately?",
    "What's something you wish more people understood about your job?",
    "What's a question you wish I'd ask you more often?",
    "What's your favorite sound in the world right now?",
    "What's something you're curious about that has nothing to do with either of us?",
    "What's a color that matches your mood today?",
    "What's one thing you'd want me to know about your day without you saying it?",
    "What's a tradition, yours or mine, you want us to keep?",
    "What's something small I do that you like more than I probably realize?",
    "What's a book, article, or video you've thought about since you saw it?",
    "What's your ideal way to spend a rainy day?",
    "What's a place near you that feels like yours?",
    "What's something you're better at than you were a year ago?",
    "What's a food from home you miss most when you're away?",
    "What made today different from yesterday?",
    "What's something you'd want to frame and hang on a wall?",
    "What's a joke or bit only the two of us would find funny?",
    "What's a version of the future you like imagining?",
    "What's something you overheard or saw today that stuck with you?",
    "What's your go-to order when you don't want to think about it?",
    "What's a way I could surprise you this week, realistically?",
    "What's something about your city that you'd want to show me first?",
    "What's a small win from today that nobody else noticed?",
    "What's something you're better at explaining in person than by text?",
    "What's a scent, taste, or sound that makes you think of me?",
    "What's a question you've never been asked that you wish someone would ask?",
    "What's something you do differently when I'm not around?",
    "What's a story from your day that needs more detail than a text can give?",
    "What's something you want to remember about this exact week?",
    "What's a plan, even a small one, that you're excited about?",
    "What's something you'd want us to do together the very first evening we're in the same place?"
  ];

  // Lighter, more varied partner questions. Days before QUESTIONS_V2_START keep
  // the original list (so past days still show the question that was asked);
  // from that date on the new list is used.
  var QUESTIONS_SIGNIFICANT_OTHER_V2 = [
    "What made you smile today?",
    "Coffee, tea, or something else this morning?",
    "What did you have for lunch?",
    "Pick one: beach, mountains, or city. Why?",
    "What's the weather like where you are right now?",
    "What song have you had on repeat this week?",
    "Sweet or salty tonight?",
    "What's the best thing you ate today?",
    "Morning person or night owl today?",
    "What's on your screen wallpaper right now?",
    "What's your go-to snack?",
    "What's the last thing that made you laugh?",
    "Pick one: movie night in or dinner out?",
    "What are you wearing right now?",
    "What's something silly you did today?",
    "What's your comfort show right now?",
    "Describe your day in three words.",
    "Pick one: pizza, pasta, or tacos?",
    "What's the view from where you're sitting?",
    "What would you order if I treated you to dinner tonight?",
    "What's your favorite way to relax after work?",
    "Cats, dogs, or neither?",
    "What's something small you're looking forward to this week?",
    "What's the first thing you did after waking up?",
    "Pick one: road trip or plane ride?",
    "What's a food you could eat every day?",
    "What's the funniest thing you saw today?",
    "Rate your day from 1 to 10 and tell me why.",
    "What's your favorite season and why?",
    "What's your favorite emoji lately?",
    "Pick one: sunrise or sunset?",
    "What's something you're craving right now?",
    "What's the best smell you came across today?",
    "What's a show or video you watched today?",
    "Pick one: hot chocolate or iced coffee?",
    "What was the busiest part of your day?",
    "If you had a free hour right now, what would you do?",
    "What's your favorite dessert?",
    "What's a place nearby you like to walk or sit?",
    "Pick one: Netflix marathon or long walk?",
    "What's something you saw today that I'd have liked?",
    "What did you listen to on the way today?",
    "What's your favorite thing to drink on a hot day?",
    "What's something you want to try this month?",
    "Pick one: breakfast for dinner or dinner for breakfast?",
    "What's the most colorful thing around you right now?",
    "What's one word that describes today?",
    "What's your favorite holiday or festival?",
    "What's a snack you miss from home?",
    "If you could be anywhere for lunch tomorrow, where?",
    "What's the last photo you took?",
    "Pick one: dancing in the kitchen or singing in the car?",
    "What's a little thing that went right today?",
    "What's your favorite color today?",
    "What's your favorite way to spend a rainy day?",
    "What would you eat for the rest of your life: rice, bread, or noodles?",
    "What's a place you'd love to visit together someday?",
    "What's something you're wearing or carrying that you love?",
    "Pick one: a quiet night or a night out?",
    "What's a funny habit you have?",
    "What's something you'll do tomorrow that you're glad about?"
  ];
  var QUESTIONS_V2_START = "2026-10-09";

  var QUESTIONS_SIGNIFICANT_OTHER_V3 = [
    "What's the first thing you'd do if I walked through your door right now?",
    "What's something I do that you can't stop thinking about?",
    "Describe the way I smell without saying the word 'good'.",
    "What's your favorite thing about the way I look at you?",
    "If we had one uninterrupted evening together tonight, how would it go?",
    "What's a text you almost sent me today?",
    "Where's the first place you'd want me to kiss you?",
    "What's the most attractive thing about me that nobody else would notice?",
    "What would you whisper to me right now if I were next to you?",
    "What's a moment from us that you replay when you miss me?",
    "Pick one: slow dance in the kitchen or a long, quiet kiss. Why?",
    "What's the coziest thing you'd want me to wrap you up in tonight?",
    "What's something you've been wanting to tell me but haven't found the right moment?",
    "What's your favorite way for me to say your name?",
    "What would you want to do with me for a whole hour, no phones, no interruptions?",
    "What's a song that makes you think of us in the dark?",
    "When did you last catch yourself smiling about me for no reason?",
    "What's the most romantic thing you can picture us doing this month?",
    "What's your favorite memory of us being close?",
    "If you could teleport me to you for ten minutes, what would you do with them?",
    "What's something about me that still gives you butterflies?",
    "What would our perfect morning-after look like?",
    "Pick one: a hand on your back or fingers in your hair. Why?",
    "What's the most adventurous thing you'd want to try with me someday?",
    "What's the last thing you thought about me before falling asleep?",
    "What do you wish I could see right now, and why?",
    "Describe our first kiss in three words.",
    "What's your favorite thing I've ever said to you?",
    "What would you cook me if I were sitting at your table tonight?",
    "What's a place in the world where you'd want us to get lost together?",
    "What's a little thing I do that makes your heart race?",
    "If tonight were ours, what would be the first song you'd put on?",
    "What's one thing about us that feels like a secret?",
    "Pick one: candlelight dinner or a midnight swim. Why?",
    "What part of your day did you wish I was in?",
    "What's something I wore that you still remember?",
    "Finish this sentence: 'The moment I see you, I...'",
    "What's a flirty nickname you wish I'd use for you?",
    "What do you think about when you're alone and missing me?",
    "What would make tonight feel like a date even though we're apart?",
    "What's the best part of waking up next to someone you love?",
    "What's your favorite thing about my voice?",
    "Describe the look on my face that you love most.",
    "What's something you want me to plan for our first night back together?",
    "What's a compliment you'd love to hear from me tonight?",
    "What would you do if you had me to yourself for a whole weekend?",
    "What's something I said that made you blush?",
    "What's the sweetest thing you've daydreamed about us?",
    "Pick one: breakfast in bed or dessert at midnight. Why?",
    "What do you want me to remember about how it feels to be close to you?",
    "What's the most spontaneous thing you'd want us to do together?",
    "What's your favorite way for me to hold you?",
    "What's a moment today that would have been better with me?",
    "What's something about my body language that gives me away?",
    "What would you want me to say to you right before we kiss?",
    "If you could rewind to any evening with me, which one?",
    "What's something you'd happily get distracted by me doing right now?",
    "What's one way I make ordinary days feel special?",
    "What's a secret you'd tell me only in person?",
    "What's your favorite thing to imagine us doing on our next night out?",
    "What would you want to be doing in my arms right now? Be sweet or be bold.",
    "Complete the sentence: 'I'd give anything to be next to you when...'",
    "What's the one thing you hope I never stop doing?"
  ];
  // From this day on, partner rooms get the more romantic V3 list (past days keep their questions).
  var QUESTIONS_V3_START = "2026-10-14";

  // Family-relationship pool — warm and curious like the above, but without
  // assuming a romantic pairing (no "us as a couple" framing), so it reads
  // naturally between a parent and adult child, siblings, cousins, etc.
  var QUESTIONS_FAMILY = [
    "What made you smile today, even for a second?",
    "What's a small thing from today you wish I'd seen?",
    "What's the best thing you ate today?",
    "What's a memory of us growing up that randomly popped into your head recently?",
    "What's something you're looking forward to this week?",
    "What did your morning look like today, minute by minute?",
    "What's the last thing that made you laugh out loud?",
    "What's a small comfort that got you through today?",
    "What's something you learned about yourself this year?",
    "What would a perfect lazy Sunday look like for you right now?",
    "What's a smell that instantly reminds you of home?",
    "What's a skill you'd want to learn, given the chance?",
    "What's the view from wherever you're sitting right now?",
    "What's a compliment you got recently that you're still thinking about?",
    "What's your comfort show or movie right now?",
    "What's something ordinary about today that you're grateful for?",
    "What's a place you've never been but really want to see?",
    "What's your current favorite way to waste ten minutes?",
    "What's something you're proud of yourself for this week?",
    "What's a family recipe or dish you want to make sure doesn't get lost?",
    "What's the weather doing where you are, and how does it feel?",
    "What's a childhood memory that came to mind recently?",
    "What's something you noticed about people today that stuck with you?",
    "If you had a free afternoon right now, what would you do with it?",
    "What's a tiny habit you've picked up lately?",
    "What's something you wish more people understood about your job?",
    "What's a question you wish I'd ask you more often?",
    "What's your favorite sound in the world right now?",
    "What's something you're curious about lately that has nothing to do with work?",
    "What's a color that matches your mood today?",
    "What's one thing you'd want me to know about your day without you saying it?",
    "What's a family tradition you want to make sure we keep?",
    "What's something small I do that you appreciate more than I probably realize?",
    "What's a book, article, or video you've thought about since you saw it?",
    "What's your ideal way to spend a rainy day?",
    "What's a place near you that feels like yours?",
    "What's something you're better at than you were a year ago?",
    "What's a food from home you miss most when you're away?",
    "What made today different from yesterday?",
    "What's something you'd want to frame and hang on a wall?",
    "What's a story from our family that you hope gets told for generations?",
    "What's a version of the future you like imagining?",
    "What's something you overheard or saw today that stuck with you?",
    "What's your go-to order when you don't want to think about it?",
    "What's something about your city or town you'd want to show me first?",
    "What's a small win from today that nobody else noticed?",
    "What's something you're better at explaining in person than by text?",
    "What's a scent, taste, or sound that reminds you of our family?",
    "What's a question you've never been asked that you wish someone would ask?",
    "What's something you do differently when you're on your own?",
    "What's a story from your day that needs more detail than a text can give?",
    "What's something you want to remember about this exact week?",
    "What's a plan, even a small one, that you're excited about?",
    "What's a piece of advice from an older relative that's stuck with you?",
    "What's something you hope the next generation of our family holds onto?",
    "What's a holiday or gathering memory you still think about?",
    "What's something you'd want us to do together the next time we're all in the same place?",
    "What's a strength you think runs in our family?",
    "What's something you're grateful I'm part of your life for?",
    "What's a question about our family history you've always wanted answered?"
  ];

  // Friend-relationship pool — casual and curious, catching-up energy
  // rather than the warmth-coded ones above; still daily-check-in shaped so
  // it fits the same card.
  var QUESTIONS_FRIEND = [
    "What made you laugh today, even for a second?",
    "What's a small thing from today you wish I'd seen?",
    "What's the best thing you ate today?",
    "What's a memory of us that randomly popped into your head recently?",
    "What's something you're looking forward to this week?",
    "What did your morning look like today, minute by minute?",
    "What's the last thing that made you laugh out loud?",
    "What's a small win that got you through today?",
    "What's something you learned about yourself this year?",
    "What would your perfect lazy Sunday look like right now?",
    "What's a smell that instantly reminds you of home?",
    "What's a skill you'd want to learn together if we lived closer?",
    "What's the view from wherever you're sitting right now?",
    "What's a compliment you got recently that you're still thinking about?",
    "What's your comfort show or movie right now?",
    "What's something ordinary about today that you're grateful for?",
    "What's a place you've never been but really want to see?",
    "What's your current favorite way to waste ten minutes?",
    "What's something you're proud of yourself for this week?",
    "What's a food you want to try cooking or eating together someday?",
    "What's the weather doing where you are, and how does it feel?",
    "What's a memory from when we first met that you still think about?",
    "What's something you noticed about people today that stuck with you?",
    "If you had a free afternoon right now, what would you do with it?",
    "What's a tiny habit you've picked up lately?",
    "What's something you wish more people understood about your job?",
    "What's a question you wish I'd ask you more often?",
    "What's your favorite sound in the world right now?",
    "What's something you're curious about that has nothing to do with either of us?",
    "What's a color that matches your mood today?",
    "What's one thing you'd want me to know about your day without you saying it?",
    "What's a running joke or bit between us you hope never dies?",
    "What's something small I do that you like more than I probably realize?",
    "What's a book, article, or video you've thought about since you saw it?",
    "What's your ideal way to spend a rainy day?",
    "What's a place near you that feels like yours?",
    "What's something you're better at than you were a year ago?",
    "What's a food from home you miss most when you're away?",
    "What made today different from yesterday?",
    "What's something you'd want to frame and hang on a wall?",
    "What's a joke or bit only the two of us would find funny?",
    "What's a version of the future you like imagining?",
    "What's something you overheard or saw today that stuck with you?",
    "What's your go-to order when you don't want to think about it?",
    "What's something about your city that you'd want to show me first?",
    "What's a small win from today that nobody else noticed?",
    "What's something you're better at explaining in person than by text?",
    "What's a scent, taste, or sound that makes you think of good times with me?",
    "What's a question you've never been asked that you wish someone would ask?",
    "What's something you do differently when I'm not around?",
    "What's a story from your day that needs more detail than a text can give?",
    "What's something you want to remember about this exact week?",
    "What's a plan, even a small one, that you're excited about?",
    "What's something about your city that you'd want to show me first thing if I visited?",
    "What's a trip or hangout we keep talking about but haven't actually planned?",
    "What's something you're better at than you give yourself credit for?",
    "What's a story about us you'd tell at a party?",
    "What's something you'd want us to do together the very first time we're in the same city again?",
    "What's a way I could surprise you this week, realistically?",
    "What's something you're grateful we became friends over?"
  ];

  // Make-a-friend matches: two people who just met. Starts light and gets
  // a little deeper day by day, counted from the room's first day (see
  // questionForKey()), so every new match begins with question one.
  var QUESTIONS_NEW_FRIEND = [
    "What's something about your day today that you'd tell a new friend?",
    "What do people usually get wrong about where you're from?",
    "What's your go-to comfort food?",
    "What does a perfect weekend look like for you?",
    "What's a song you've had on repeat lately?",
    "What's one thing you're really good at that most people don't know?",
    "Morning person or night owl, and why?",
    "What's the best trip you've ever taken?",
    "What's a food from your country everyone should try at least once?",
    "What do you do for work or study, and what's the best part of it?",
    "What's a hobby you'd pick up if you had more time?",
    "What's the last thing that made you laugh out loud?",
    "What's a movie or show you could watch again and again?",
    "What's a small thing that instantly makes your day better?",
    "What's the most interesting place you've ever lived or stayed?",
    "Coffee, tea, or neither? How do you take it?",
    "What's something you're looking forward to this month?",
    "What's a skill you've taught yourself?",
    "What's a holiday or tradition you love where you live?",
    "What's your favorite way to spend a rainy day?",
    "What were you like as a kid?",
    "What's a book, podcast or video that changed how you think about something?",
    "If you could live anywhere in the world for a year, where would it be?",
    "What's a word or phrase from your language you wish existed in every language?",
    "What's the best advice anyone ever gave you?",
    "What's something you've changed your mind about in the last few years?",
    "What's a goal you're working toward right now?",
    "Who's someone you look up to, and why?",
    "What's a place in your city you'd show a visitor first?",
    "What's the best meal you've ever had?",
    "What's something that always makes you feel at home?",
    "What's a fear you've gotten over, or are still working on?",
    "What's your favorite season where you live, and what's it like?",
    "What's a talent you wish you had?",
    "What's something you're proud of from this past year?",
    "What do you usually do to relax after a long day?",
    "What's a habit you're trying to build or break?",
    "What's the most spontaneous thing you've ever done?",
    "What's a question you wish people asked you more often?",
    "What's one thing on your bucket list?",
    "What's a childhood game or snack you still miss?",
    "What's something you're curious about in my part of the world?",
    "What's the kindest thing a stranger has ever done for you?",
    "What did you want to be when you grew up?",
    "What's a small luxury you'd never give up?",
    "What's a mistake that taught you something important?",
    "What kind of friend are you: planner, listener, or the one who makes everyone laugh?",
    "What's a moment from this week you'd want to remember?",
    "What's something about you that surprises people when they get to know you?",
    "What's your idea of a perfect day from start to finish?",
    "What's a dream you've had for a long time but haven't told many people?",
    "What's something you've learned from talking with me so far?"
  ];

  // Make-a-friend set, Nov 29 on (Mark, Nov 28): ten quick-answer questions
  // swapped for ones about each other's world that invite a question back,
  // and a concrete Day 1 opener. Same length and order, so every match keeps
  // its place in the set; days before Nov 29 keep what was actually asked.
  // Question depth sets (Mark, Dec 1): Light and Deep for each kind of room.
  // Everyday is the room's normal set above.
  var QUESTIONS_PARTNER_LIGHT = [
    "If you could eat only one snack forever, what would it be?",
    "What song would play when you walk into a room?",
    "What's the funniest thing that happened to you this week?",
    "Beach, mountains or city for our next trip?",
    "What's your most useless talent?",
    "Which cartoon character are you most like?",
    "What would your name be if you were a cocktail?",
    "What's the best thing you ate today?",
    "If our relationship were a movie, what would it be called?",
    "What's a word you always mispronounce?",
    "Pancakes or waffles, and defend your answer.",
    "What emoji do you use way too much?",
    "If you had a pet dragon, what would you name it?",
    "What's your go-to karaoke song?",
    "What small thing made you smile today?",
    "If you could swap lives with an animal for a day, which one?",
    "What's the weirdest food combination you secretly love?",
    "What would you do with a free afternoon right now?",
    "Which superpower would be the most fun, not the most useful?",
    "What's the last thing that made you laugh out loud?",
    "If you opened a tiny shop, what would it sell?",
    "What's your favorite smell in the whole world?",
    "What's a show you could rewatch forever?",
    "If we had a theme song, what would it be?",
    "What's the silliest argument you've ever won?",
    "Socks with sandals: crime or comfort?",
    "What would your autobiography be titled?",
    "What's something you're weirdly good at?",
    "Which season matches your personality?",
    "What's the best gift you've ever received?"
  ];
  var QUESTIONS_PARTNER_DEEP = [
    "What's something you've never told anyone about how you see yourself?",
    "When did you first feel truly safe with me?",
    "What's a fear you carry that I might not know about?",
    "What part of your childhood still shapes how you love?",
    "What's something you need from me that you find hard to ask for?",
    "When do you feel most alone, even when we're together?",
    "What's a dream you've quietly given up on? Would you want it back?",
    "What does home really mean to you?",
    "What's something about us you're proud of that we never talk about?",
    "What's a moment you wish you could redo between us?",
    "What do you think you're still learning about love?",
    "What's something you forgave that changed you?",
    "How do you know when I'm really listening to you?",
    "What part of yourself do you hide most often, and why?",
    "What do you hope we never stop doing?",
    "What scares you about the future, and what excites you about it?",
    "What's a belief you held strongly that you've let go of?",
    "When have you felt most proud of yourself, even if no one noticed?",
    "What do you wish people understood about you without you having to explain?",
    "What's something about the distance between us that's harder than you say?",
    "What does a perfect ordinary day with me look like?",
    "Who taught you the most about kindness, and how?",
    "What's a promise you've made to yourself that you've kept?",
    "What do you need on your hardest days?",
    "What's something you want us to build together in the next five years?",
    "When did you last cry, and what was it about?",
    "What do you think I see in you that you don't see yourself?",
    "What does commitment mean to you, in your own words?",
    "What's one thing you'd want me to remember about you if we were ever apart for a long time?",
    "What's a question you've been afraid to ask me?"
  ];
  var QUESTIONS_FAMILY_LIGHT = [
    "What's the funniest family memory you have?",
    "Which family recipe would you save in a fire?",
    "Who in the family is the worst at games?",
    "What was your favorite toy as a kid?",
    "What's the best thing you ate this week?",
    "What nickname did you have growing up?",
    "Which family member would survive longest on a desert island?",
    "What's a song that always reminds you of family?",
    "What was your favorite cartoon as a kid?",
    "What's the silliest rule you had growing up?",
    "If our family had a mascot, what would it be?",
    "Who's the best cook in the family, honestly?",
    "What's a funny habit someone in the family has?",
    "What did you want to be when you were little?",
    "What's the best family trip you remember?",
    "Which holiday is the most fun at home?",
    "What's something that always makes you laugh?",
    "What's your favorite snack right now?",
    "If you could have dinner with any relative, past or present, who?",
    "What's the weirdest gift anyone in the family gave?",
    "What game did you play the most as a kid?",
    "What's your favorite thing about the weekend?",
    "Which family member texts the funniest messages?",
    "What's a phrase someone in the family always says?",
    "What smell reminds you of being a kid?",
    "What was the first thing you ever cooked?",
    "What's your go-to comfort show?",
    "Who in the family would win a dance-off?",
    "What's the best thing that happened to you today?",
    "What's a small treat you look forward to?"
  ];
  var QUESTIONS_FAMILY_DEEP = [
    "What do you wish you'd asked your parents sooner?",
    "What's a family story you think should never be forgotten?",
    "What's something about our family you're grateful for that you've never said out loud?",
    "When did you feel most supported by someone in this family?",
    "What tradition from your childhood do you want to keep alive?",
    "What's a lesson you learned the hard way that you'd want me to know?",
    "What part of growing up was harder than people realized?",
    "Who in our family do you think you're most like, and why?",
    "What do you hope people say about our family in fifty years?",
    "What's a moment you felt misunderstood at home?",
    "What's something you've forgiven in the family that took time?",
    "What was the bravest thing you ever did?",
    "What did your home smell and sound like when you were a child?",
    "What advice would you give your younger self?",
    "What does being part of this family mean to you today?",
    "What's something you wish we did together more often?",
    "What do you worry about for the family, and what gives you hope?",
    "Who outside the family shaped who you became?",
    "What's a mistake you made that turned out to be a gift?",
    "What's a value you got from home that you still live by?",
    "When did you realize you'd grown up?",
    "What would you want the next generation to know about you?",
    "What's something you're still proud of from years ago?",
    "What did love look like in your house growing up?",
    "What's a hard time our family got through, and how?",
    "What do you miss most about the way things used to be?",
    "What do you admire in me that you've never told me?",
    "What's a dream you had for yourself that came true?",
    "If you could relive one family day, which would it be?",
    "What do you want to make sure we talk about while we can?"
  ];
  var QUESTIONS_FRIEND_LIGHT = [
    "What's the funniest thing you saw online this week?",
    "What's your go-to snack at midnight?",
    "Which movie could you quote word for word?",
    "What's the most random fact you know?",
    "If you were a pizza topping, what would you be?",
    "What's the best thing you ate today?",
    "What song is stuck in your head right now?",
    "What's your most-used emoji?",
    "Cats, dogs or neither?",
    "What's the weirdest dream you remember?",
    "What would your superhero name be?",
    "What's a guilty-pleasure show you love?",
    "If you could teleport anywhere for lunch, where?",
    "What's the last thing you bought just for fun?",
    "What's a game you're secretly great at?",
    "Which fictional world would you live in?",
    "What's your karaoke song?",
    "What's a hobby you'd try if it were free?",
    "What made you laugh today?",
    "What's the strangest food you've tried?",
    "Early bird or late riser?",
    "What's your favorite way to waste an afternoon?",
    "If you could master one skill overnight, what?",
    "What's a trend you never understood?",
    "What's the best compliment you've received?",
    "Which app do you open first in the morning?",
    "What's your favorite season and why?",
    "What would you name a boat?",
    "What's something small that made your day better?",
    "What's your ideal weekend breakfast?"
  ];
  var QUESTIONS_FRIEND_DEEP = [
    "What's something you're working through that you haven't told many people?",
    "When did you first feel like we were real friends?",
    "What does a good friend do that most people forget?",
    "What's a fear that holds you back more than you'd like?",
    "What's something you've changed your mind about in the last few years?",
    "Who were you before people knew you as you are now?",
    "What's a hard moment that made you stronger?",
    "What do you wish more people asked you about?",
    "What's a part of your life you rarely talk about?",
    "What's something you're proud of that nobody really saw?",
    "What does home mean to you right now?",
    "What's a friendship you lost that still matters to you?",
    "What helps you most when you're having a bad day?",
    "What would you do if you knew you couldn't fail?",
    "What's a belief you grew up with that you've questioned?",
    "What makes you feel truly understood?",
    "What's a decision you made that changed everything?",
    "What do you need more of in your life right now?",
    "What's a kindness someone showed you that you never forgot?",
    "What part of yourself are you still getting to know?",
    "What's a dream you're a little shy to say out loud?",
    "What's something you'd want me to tell you if I noticed it?",
    "How do you want to be remembered by your friends?",
    "What's the most honest thing you can say about this year so far?",
    "What's a place that changed how you see the world?",
    "When do you feel most like yourself?",
    "What's something you're afraid people would judge you for?",
    "What do you think our friendship gives you?",
    "What's a risk you're glad you took?",
    "What's a question you wish someone would ask you?"
  ];
  function depthAllowed() { return !(state && state.origin === "friend" && !state.friendsAt); }
  // The depth in force on a day, and the day that depth started.
  function depthFor(key) {
    var ch = (state && state.depthChanges) || [], lv = "everyday", from = null;
    for (var i = 0; i < ch.length; i++) if (ch[i].from <= key) { lv = ch[i].level; from = ch[i].from; }
    return { level: lv, from: from };
  }
  // The depth that applies from tomorrow on (the latest choice).
  function depthNext() {
    var ch = (state && state.depthChanges) || [];
    return ch.length ? ch[ch.length - 1].level : "everyday";
  }
  function depthPool(level) {
    var rel = (state && state.relationship) || "";
    var kind = (state && state.origin === "friend") || rel === "friend" ? "friend" : rel === "family" ? "family" : "partner";
    if (level === "deep") return kind === "friend" ? QUESTIONS_FRIEND_DEEP : kind === "family" ? QUESTIONS_FAMILY_DEEP : QUESTIONS_PARTNER_DEEP;
    if (level === "light") return kind === "friend" ? QUESTIONS_FRIEND_LIGHT : kind === "family" ? QUESTIONS_FAMILY_LIGHT : QUESTIONS_PARTNER_LIGHT;
    return null;
  }
  var NEW_FRIEND_V2_START = "2026-11-29";
  var NEW_FRIEND_DAY1_FIX = "2026-12-02T08:00:00.000Z";
  var QUESTIONS_NEW_FRIEND_V2 = [
    "What can you see or hear outside right now?",
    "What do people usually get wrong about where you're from?",
    "What's a sound or smell that means home to you?",
    "What does a perfect weekend look like for you?",
    "What would surprise a visitor most in their first hour where you live?",
    "What's one thing you're really good at that most people don't know?",
    "Guess one thing about my everyday life. I'll tell you if you're right.",
    "What's the best trip you've ever taken?",
    "What's a food from your country everyone should try at least once?",
    "What's the best part of your day-to-day?",
    "What's something your country does better than everywhere else?",
    "What's the last thing that made you laugh out loud?",
    "What's a movie or show you could watch again and again?",
    "What's a small thing that instantly makes your day better?",
    "What's the most interesting place you've ever lived or stayed?",
    "What's normal where you live that might surprise me?",
    "What's something you're looking forward to this month?",
    "What's a skill you've taught yourself?",
    "What's a holiday or tradition you love where you live?",
    "What's something everyone in your city complains about?",
    "What were you like as a kid?",
    "What's a book, podcast or video that changed how you think about something?",
    "If you could live anywhere in the world for a year, where would it be?",
    "What's a word or phrase from your language you wish existed in every language?",
    "What's the best advice anyone ever gave you?",
    "What's something you've changed your mind about in the last few years?",
    "What's a goal you're working toward right now?",
    "Who's someone you look up to, and why?",
    "What's a place in your city you'd show a visitor first?",
    "What's the best meal you've ever had?",
    "What's something that always makes you feel at home?",
    "What's a fear you've gotten over, or are still working on?",
    "What's your favorite season where you live, and what's it like?",
    "What's a question you'd love to ask someone from my country?",
    "What's something you're proud of from this past year?",
    "What do you usually do to relax after a long day?",
    "What's a habit you're trying to build or break?",
    "What's the most spontaneous thing you've ever done?",
    "What's a question you wish people asked you more often?",
    "What's one thing on your bucket list?",
    "What's a childhood game or snack you still miss?",
    "What's something you're curious about in my part of the world?",
    "What's the kindest thing a stranger has ever done for you?",
    "What did you want to be when you grew up?",
    "What's a local saying, and what does it really mean?",
    "What's a mistake that taught you something important?",
    "What kind of friend are you: planner, listener, or the one who makes everyone laugh?",
    "What's a moment from this week you'd want to remember?",
    "What's something about you that surprises people when they get to know you?",
    "What's your idea of a perfect day from start to finish?",
    "What's a dream you've had for a long time but haven't told many people?",
    "What's something you've learned from talking with me so far?"
  ];

  // Picks the right pool for this room's relationship (see RelationshipType
  // in types.ts). Unset — every room created before this existed, plus the
  // legacy main room — defaults to significant_other so nothing already
  // running changes which questions it gets. its_complicated gets the same
  // pool as significant_other (falls through to the default below).
  // Make-a-friend matches are always friends. Matches made before the
  // server started saving that on the room switch to the friend pool from
  // FRIEND_MATCH_POOL_START on, so their earlier days keep the question
  // that was actually asked.
  var FRIEND_MATCH_POOL_START = "2026-11-13";
  var NEW_FRIEND_POOL_START = "2026-11-14";
  var DIDNT_SAY_FRIEND_START = "2026-12-15";
  function questionPoolFor(key) {
    var rel = (state && state.relationship) || (fq && fq.rel) || "";
    if (state && state.origin === "friend" && (!key || key >= NEW_FRIEND_POOL_START)) return QUESTIONS_NEW_FRIEND;
    if (rel === "family") return QUESTIONS_FAMILY;
    if (rel === "friend") return QUESTIONS_FRIEND;
    if (!rel && state && state.origin === "friend" && (!key || key >= FRIEND_MATCH_POOL_START)) return QUESTIONS_FRIEND;
    // Rooms where nobody picked a relationship ("Didn't say") get the friend
    // questions from Dec 15 on (Mark, Dec 13), so nobody's current day changes,
    // even where it's already Dec 14. The legacy main room (ROOM "") keeps the
    // couples questions it has always had.
    if (!rel && ROOM && key && key >= DIDNT_SAY_FRIEND_START) return QUESTIONS_FRIEND;
    return QUESTIONS_SIGNIFICANT_OTHER_V1;
  }

  var EPOCH_MS = Date.UTC(2026, 0, 1);
  var DAY_MS = 86400000;
  var POLL_MS = 6000;

  // 20 pieces, 5 across and 4 down (Mark, Dec 13: 25 was too many).
  var PUZZLE_COLS = 5;
  var PUZZLE_ROWS = 4;
  var PUZZLE_TOTAL = PUZZLE_COLS * PUZZLE_ROWS;
  var PUZZLE_ORDER = [12, 7, 11, 13, 6, 8, 16, 2, 17, 10, 14, 1, 18, 5, 9, 3, 15, 0, 19, 4];
  // Make a friend rooms that became friends: a quicker 10-piece puzzle, 5
  // across and 2 down (Mark, Nov 30). Set from the room each time it draws.
  function setPuzzleSize() {
    var small = !!(state && state.origin === "friend");
    PUZZLE_COLS = 5;
    PUZZLE_ROWS = small ? 2 : 4;
    PUZZLE_TOTAL = PUZZLE_COLS * PUZZLE_ROWS;
    PUZZLE_ORDER = small ? [6, 3, 8, 1, 5, 9, 2, 7, 0, 4] : [12, 7, 11, 13, 6, 8, 16, 2, 17, 10, 14, 1, 18, 5, 9, 3, 15, 0, 19, 4];
  }

  // A room's day rolls over at 6:30am in whichever of its two people's home
  // zones is furthest ahead (Asia/Kolkata until both are known, which is also
  // what the legacy room uses). Mirrors the server's todayKeyFor() in util.ts.
  function tzOffsetMin(tz, at) {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(at);
      var g = function (t) { return +parts.filter(function (p) { return p.type === t; })[0].value; };
      return Math.round((Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute")) - Math.floor(at.getTime() / 60000) * 60000) / 60000);
    } catch (e) { return null; }
  }
  function rolloverTz(at) {
    var best = null, bestOff = -Infinity;
    ["mark", "nikita"].forEach(function (k) {
      var p = state && state.people && state.people[k];
      var tz = p && p.tz;
      if (!tz) return;
      var off = tzOffsetMin(tz, at);
      if (off !== null && off > bestOff) { bestOff = off; best = tz; }
    });
    return best || "Asia/Kolkata";
  }
  function dateKey(d) {
    var parts = new Intl.DateTimeFormat("en-CA", { timeZone: rolloverTz(d), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    var y, m, day, hh, mm;
    parts.forEach(function (p) {
      if (p.type === "year") y = +p.value;
      if (p.type === "month") m = +p.value;
      if (p.type === "day") day = +p.value;
      if (p.type === "hour") hh = +p.value % 24;
      if (p.type === "minute") mm = +p.value;
    });
    var ms = Date.UTC(y, m - 1, day);
    if (hh < 6 || (hh === 6 && mm < 30)) ms -= DAY_MS;
    var dt = new Date(ms);
    return dt.getUTCFullYear() + "-" + String(dt.getUTCMonth() + 1).padStart(2, "0") + "-" + String(dt.getUTCDate()).padStart(2, "0");
  }
  function keyToUtcMs(key) { var bits = key.split("-").map(Number); return Date.UTC(bits[0], bits[1] - 1, bits[2]); }
  function keyOffsetDays(key, delta) {
    var d = new Date(keyToUtcMs(key) + delta * DAY_MS);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }
  // Question votes: each day the room can vote on TOMORROW's question from
  // the next 4 the algorithm would ask. The winner is swapped forward into
  // tomorrow and the question it replaced takes the winner's old day, so
  // nothing repeats and nothing is skipped.
  // Who wins (Mark's rules, Nov 25): these are minimums, and it should feel
  // random. A person's vote can't choose the question before their 4th vote,
  // nor sooner than 5 days after their last win. On a day when someone's
  // vote is allowed, a dice roll (the same on both phones: it's seeded by the
  // room and the day) decides whether a vote chooses at all; the chance grows
  // the longer they've been waiting (40%, then +15% a day, up to 100%). Two
  // allowed votes for different questions: the roll picks between them.
  // Otherwise tomorrow gets the algorithm's next question.
  // Votes close when tomorrow's question arrives (server only takes tomorrow).
  var QVOTE_FIRST = 4, QVOTE_GAP_DAYS = 5;
  function qRoll(day, salt) {
    var str = (ROOM || "main") + ":" + day + ":" + salt, hsh = 2166136261;
    for (var i = 0; i < str.length; i++) { hsh ^= str.charCodeAt(i); hsh = Math.imul(hsh, 16777619) >>> 0; }
    return (hsh % 100000) / 100000;
  }
  function qDaysBetween(a, b) { return Math.round((keyToUtcMs(b) - keyToUtcMs(a)) / DAY_MS); }
  // Days since this person first became allowed (0 on the first allowed day).
  function qAllowedSince(p, day) {
    if (p.count < QVOTE_FIRST) return -1;
    if (p.lastWin && qDaysBetween(p.lastWin, day) < QVOTE_GAP_DAYS) return -1;
    var from = p.lastWin ? keyOffsetDays(p.lastWin, QVOTE_GAP_DAYS) : p.fourth;
    return Math.max(0, qDaysBetween(from, day));
  }
  function qVoteResolve(day) {
    var qv = (state && state.qvotes) || {};
    var ppl = { mark: { count: 0, lastWin: "", fourth: "" }, nikita: { count: 0, lastWin: "", fourth: "" } };
    var result = -1, snap = null;
    function snapshot(d) {
      var o = {};
      ["mark", "nikita"].forEach(function (k) { var p = ppl[k]; o[k] = { count: p.count, lastWin: p.lastWin, nextAllowed: p.lastWin ? keyOffsetDays(p.lastWin, QVOTE_GAP_DAYS) : "" }; });
      return o;
    }
    Object.keys(qv).sort().forEach(function (d) {
      if (d > day) return;
      if (d === day) snap = snapshot(d);
      var v = qv[d] || {};
      var ok = function (x) { return x && typeof x.pick === "number" && x.pick >= 0 && x.pick <= 3; };
      var allowed = [];
      ["mark", "nikita"].forEach(function (k) {
        if (!ok(v[k])) return;
        var p = ppl[k];
        p.count++;
        if (p.count === QVOTE_FIRST && !p.fourth) p.fourth = d;
        var waited = qAllowedSince(p, d);
        if (waited >= 0) allowed.push({ k: k, pick: v[k].pick, waited: waited });
      });
      var pick = -1;
      if (allowed.length) {
        var maxWait = Math.max.apply(null, allowed.map(function (a) { return a.waited; }));
        var chance = Math.min(1, 0.4 + 0.15 * maxWait);
        if (qRoll(d, "go") < chance) {
          var w = allowed.length === 1 || allowed[0].pick === allowed[1].pick ? allowed : [allowed[qRoll(d, "who") < 0.5 ? 0 : 1]];
          pick = w[0].pick;
          w.forEach(function (a) { ppl[a.k].lastWin = d; });
        }
      }
      if (d === day) result = pick;
    });
    if (!snap) snap = snapshot(day);
    return { pick: result, people: snap };
  }
  function qVoteWinner(day) { return qVoteResolve(day).pick; }
  function voteSwaps(upTo) {
    var swaps = {};
    function cur(k) { return Object.prototype.hasOwnProperty.call(swaps, k) ? swaps[k] : rawQuestionForKey(k); }
    var days = Object.keys((state && state.qvotes) || {}).sort();
    days.forEach(function (d) {
      if (d >= upTo) return;
      var w = qVoteWinner(d);
      if (w <= 0) return;
      var other = keyOffsetDays(d, w);
      var a = cur(d), b = cur(other);
      swaps[d] = b; swaps[other] = a;
    });
    return cur;
  }
  function questionForKey(key) {
    return voteSwaps(keyOffsetDays(key, 1))(key);
  }
  // The 4 choices for a day: what's scheduled for it and the 3 after,
  // counting earlier days' votes but not this day's own vote.
  function voteChoices(day) {
    var cur = voteSwaps(day);
    return [0, 1, 2, 3].map(function (i) { return cur(keyOffsetDays(day, i)); });
  }
  function rawQuestionForKey(key) {
    var dp = depthFor(key);
    if (dp.level !== "everyday" && dp.from && depthAllowed()) {
      var dpool = depthPool(dp.level);
      if (dpool) {
        var dn = Math.floor((keyToUtcMs(key) - keyToUtcMs(dp.from)) / DAY_MS);
        return dpool[((dn % dpool.length) + dpool.length) % dpool.length];
      }
    }
    var pool = questionPoolFor(key);
    var days = Math.floor((keyToUtcMs(key) - EPOCH_MS) / DAY_MS);
    if (pool === QUESTIONS_SIGNIFICANT_OTHER_V1 && key >= QUESTIONS_V3_START) {
      pool = QUESTIONS_SIGNIFICANT_OTHER_V3;
      days = Math.floor((keyToUtcMs(key) - keyToUtcMs(QUESTIONS_V3_START)) / DAY_MS);
    } else if (pool === QUESTIONS_SIGNIFICANT_OTHER_V1 && key >= QUESTIONS_V2_START) {
      pool = QUESTIONS_SIGNIFICANT_OTHER_V2;
      days = Math.floor((keyToUtcMs(key) - keyToUtcMs(QUESTIONS_V2_START)) / DAY_MS);
    }
    if (pool === QUESTIONS_NEW_FRIEND) {
      // Day 1 is the room's first day (or the day this set started, for
      // matches made before it), so each new match opens with question one.
      var firstMs = Math.max(state && state.createdAt ? Date.parse(state.createdAt) || 0 : 0, keyToUtcMs(NEW_FRIEND_POOL_START));
      days = Math.floor((keyToUtcMs(key) - EPOCH_MS) / DAY_MS) - Math.floor((firstMs - EPOCH_MS) / DAY_MS);
      // Rooms made from Dec 2 on count day 1 by the room's own day (Mark,
      // Dec 1): a match made in the evening Pacific time was already the
      // next day in UTC, so day 1 came out as day -1, the set's last
      // question. Older rooms keep their numbering so past answers keep
      // their questions.
      if (state && state.createdAt && state.createdAt >= NEW_FRIEND_DAY1_FIX) {
        // Day 1 is the day the second person joined, so both start on
        // question one together.
        var startIso = state.createdAt;
        ["mark", "nikita"].forEach(function (k) { var pj = state.people && state.people[k] && state.people[k].joinedAt; if (pj && pj > startIso) startIso = pj; });
        var firstKey = dateKey(new Date(startIso));
        days = Math.max(0, Math.round((keyToUtcMs(key) - keyToUtcMs(firstKey)) / DAY_MS));
      }
    }
    var idx = ((days % pool.length) + pool.length) % pool.length;
    if (pool === QUESTIONS_NEW_FRIEND && key >= NEW_FRIEND_V2_START) return QUESTIONS_NEW_FRIEND_V2[idx];
    return pool[idx];
  }
  function formatDateLabel(key) {
    var d = new Date(keyToUtcMs(key) + 12 * 3600000);
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(d);
  }
  function clockFor(tz, military) {
    if (military) {
      // Military (24-hour) time, written the military way: 0730, 1930.
      var hh = "", mm = "";
      new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (p) {
        if (p.type === "hour") hh = p.value; else if (p.type === "minute") mm = p.value;
      });
      if (hh === "24") hh = "00";
      return hh + mm;
    }
    return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date());
  }
  // "3 PM" -> "1500" (weather hour labels come from the server as 12-hour).
  function militaryHourLabel(label) {
    var m = /(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M/i.exec(String(label || ""));
    if (!m) return String(label || "");
    var hr = parseInt(m[1], 10) % 12;
    if (m[3].toUpperCase() === "P") hr += 12;
    return (hr < 10 ? "0" : "") + hr + (m[2] || "00");
  }
  function isMilitaryKey(key) { return !!(state && state.people && state.people[key] && state.people[key].military); }
  // The registering browser's own IANA zone — captured automatically so the
  // other person's clock is correct without asking anyone to pick a
  // timezone by hand (free-text "location" alone can't reliably give us one).
  function browserTz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; }
  }
  function personTz(key) {
    var p = state.people && state.people[key];
    return (p && p.tz) || PEOPLE[key].tz;
  }
  // Mirrors util.ts's TRAVEL_EARLY_DAYS/travelActive — see that file's
  // comments for what each field means. Kept in sync by hand since the
  // client has no way to import server code.
  var TRAVEL_EARLY_DAYS = 2;
  function travelActive(person, todayKey) {
    if (!person || !person.travelLocation) return false;
    if (person.travelUntil && person.travelUntil < todayKey) return false;
    if (person.travelFrom && person.travelFrom > todayKey) {
      var earliestShow = person.travelShowEarly ? keyOffsetDays(person.travelFrom, -TRAVEL_EARLY_DAYS) : person.travelFrom;
      if (todayKey < earliestShow) return false;
    }
    return true;
  }
  // Whether the given person key is (effectively) traveling right now —
  // drives the small plane marker shown wherever their clock/weather/lore
  // is displayed, so their partner knows what they're seeing is a travel
  // city, not home.
  function personIsTraveling(key) {
    var p = state.people && state.people[key];
    return travelActive(p, dateKey(new Date()));
  }
  // Travel-aware versions of personLocation/personTz, for the clock only —
  // everything else about that person (their status, answers, etc.) stays
  // tied to their real home location/tz.
  function effectiveClockLocation(key) {
    var p = state.people && state.people[key];
    if (travelActive(p, dateKey(new Date())) && p.travelLocation) return p.travelLocation;
    return personLocation(key);
  }
  function effectiveClockTz(key) {
    var p = state.people && state.people[key];
    if (travelActive(p, dateKey(new Date())) && p.travelTz) return p.travelTz;
    return personTz(key);
  }
  function nextRolloverMs() {
    // First instant after now at which this room's day key changes.
    var n = Date.now(), k = dateKey(new Date(n));
    var lo = n, hi = n + 27 * 3600000;
    if (dateKey(new Date(hi)) === k) return hi;
    while (hi - lo > 1000) {
      var mid = Math.floor((lo + hi) / 2);
      if (dateKey(new Date(mid)) === k) lo = mid; else hi = mid;
    }
    return hi;
  }
  function countdownText() {
    var diff = nextRolloverMs() - Date.now();
    var hrs = Math.max(0, Math.floor(diff / 3600000));
    var mins = Math.max(0, Math.floor((diff % 3600000) / 60000));
    return tTemplate("Next question in {h} hours and {m} minutes", { h: hrs, m: mins });
  }

  // localStorage keys are scoped per room (ROOM is "" for the original
  // legacy room), so "who am I" in one couple's room never leaks into
  // another room created later in the same browser. The legacy room falls
  // back to the old unscoped key so existing sessions aren't disrupted.
  var VIEWER_LS_KEY = "sameSkyViewer:" + ROOM;
  var TAB_LS_KEY = "sameSkyTab:" + ROOM;
  // Unlike the keys above, this one is NOT room-scoped — it's how a device
  // remembers which single room it belongs to, so a fresh visit to "/" can
  // send a brand-new visitor straight into registering their own room
  // instead of landing them in the legacy room (see redirectToMyRoom()).
  var MY_ROOM_LS_KEY = "nearuneMyRoom";

  var state = { version: 1, answers: {}, status: {}, comments: {} };
  // SANDBOX EXPERIMENT: current weather at each person's location, as last
  // fetched from /api/weather — null entries until the first fetch
  // resolves. See currentSkyWeather() — it's always the OTHER person's
  // weather, from whichever of the two you're currently viewing as.
  var weatherByPerson = { mark: null, nikita: null };
  // SANDBOX EXPERIMENT: whether the weather widget's detail card is open —
  // tap the badge to toggle. Resets whenever who you're viewing as changes
  // so a stale detail card never lingers.
  var weatherExpanded = false;
  // SANDBOX EXPERIMENT: top local news story (biased toward fun/quirky) at
  // each person's location, as last fetched from /api/news — null entries
  // until the first fetch resolves, or if nothing came back for that
  // location. See currentPartnerNews() — always the OTHER person's story,
  // same "peek into their world" idea as the weather badge.
  var newsByPerson = { mark: null, nikita: null };
  // SANDBOX EXPERIMENT: top songs/movies chart (country-level — see
  // music.ts/movies.ts) near each person, as last fetched from
  // /api/music and /api/movies — same "peek into their world" idea as the
  // weather badge and news line, and same null-until-loaded shape. Each
  // fetch already returns the full top 5, so expanding the list is just a
  // UI toggle (musicExpanded/moviesExpanded below), no extra round trip.
  var musicByPerson = { mark: null, nikita: null };
  // Each person's "song for today" from Alba (see themesong.ts); null when off for this room.
  var themeSongs = null;
  var moviesByPerson = { mark: null, nikita: null };
  var musicExpanded = false;
  var moviesExpanded = false;
  // SANDBOX EXPERIMENT: "share a recent photo" — person.photoAt (see
  // types.ts) says whether/when a photo is on file; photoExpanded is purely
  // local UI state, same inline-expand pattern as weatherExpanded/
  // musicExpanded/moviesExpanded above (tap to reveal the full photo below
  // the collapsed line, tap again to collapse — not a separate overlay).
  var photoExpanded = false;
  var myPhotoExpanded = false;
  var photoCaptionDraft = null;
  var pendingPhotoFile = null;
  var pendingPhotoUrl = "";
  var photoUploadState = { uploading: false, error: "", progress: -1, video: false };
  var viewerKey = null;
  var soloRegistration = false;
  try {
    viewerKey = localStorage.getItem(VIEWER_LS_KEY);
    if (viewerKey === null && !ROOM) viewerKey = localStorage.getItem("sameSkyViewer");
  } catch (e) {}
  if (viewerKey !== "mark" && viewerKey !== "nikita") viewerKey = null;
  // A device that already knows who it is in this room should also remember the
  // room itself, so opening the app at "/" goes straight back here.
  if (viewerKey && ROOM) { try { localStorage.setItem(MY_ROOM_LS_KEY, ROOM); } catch (e) {} }

  // The confirm-email link comes back as "?viewer=mark" (or "nikita") so
  // whoever just confirmed lands straight on their next step, even if this
  // browser context (e.g. an email app's in-app browser) doesn't share
  // localStorage with wherever they originally registered — without this,
  // they'd hit the "who's here?" picker instead.
  try {
    var viewerParam = new URLSearchParams(location.search).get("viewer");
    if (viewerParam === "mark" || viewerParam === "nikita") {
      viewerKey = viewerParam;
      localStorage.setItem(VIEWER_LS_KEY, viewerParam);
      if (ROOM) localStorage.setItem(MY_ROOM_LS_KEY, ROOM);
      var cleanUrl = location.pathname + (/[?&]resend=1/.test(location.search) ? "?resend=1" + ((location.search.match(/[?&](n=[0-3])\b/) || [])[1] ? "&" + location.search.match(/[?&](n=[0-3])\b/)[1] : "") : "");
      history.replaceState(null, "", cleanUrl);
    }
  } catch (e) {}

  var activeTab = "today";
  try {
    var storedTab = localStorage.getItem(TAB_LS_KEY);
    if (storedTab === null && !ROOM) storedTab = localStorage.getItem("sameSkyTab");
    if (storedTab === "puzzle" || storedTab === "today" || storedTab === "local" || storedTab === "never") activeTab = storedTab;
  } catch (e) {}
  var puzzleFlashMsg = null;

  // Favicon (daily-rotating heart, sky-gradient background) is served
  // server-side as real PNGs via <link rel="icon">/<link rel="apple-touch-icon">
  // set in PAGE_HTML's <head> — no client-side favicon logic needed here.

  var online = true;
  // While a slow write is in flight (today, only the voice-sample clone —
  // it calls out to ElevenLabs and can take several seconds), the 6s poll()
  // below can land in between: it reads state from before the write, but
  // its response arrives after the write already updated "state" locally,
  // silently reverting it. Any poll that resolves before this timestamp is
  // ignored instead of applied, so our own fresher write always wins.
  var suppressPollUntil = 0;
  var journalOpen = false;
  var draftText = "";
  var editingEntry = null;
  var editDraftText = "";
  var commentDrafts = {};
  // Whoever's weather/news is being PREVIEWED right now (see statusRow's
  // chip tap and effectiveViewKey below) — separate from viewerKey, your
  // actual, device-pinned identity. Previewing your partner's screen never
  // changes viewerKey, so it can't make you answer, edit your status, or
  // do anything else as them — see effectiveViewKey's comment for why
  // that split exists. Not persisted: always starts back at null (your
  // own view) on reload.
  var previewKey = null;

  // Traveling: lets you temporarily tell your partner's weather/local-lore/
  // clock to treat you as being somewhere other than home — see
  // travelBlock(). travelFormOpen/travelDraft are this device's own
  // in-progress edit; the actual traveling state lives on your profile in
  // state.people (travelLocation/travelFrom/travelUntil/travelShowEarly),
  // same as everything else server-synced. The start date lets travel be
  // scheduled ahead of time instead of starting immediately; the early-show
  // option lets your partner see it a couple of days before that start
  // date instead of exactly on it.
  var travelFormOpen = false;
  var travelDraft = { location: "", from: "", until: "", showEarly: true };
  var travelBusy = false;
  var travelError = "";

  // Push notifications / app-icon badge. "unsupported" means this browser
  // can't do Web Push at all (e.g. Safari in a regular tab rather than an
  // installed home-screen app); "off"/"on"/"busy" track this device's own
  // subscription state, kept in localStorage so the button doesn't flicker
  // between checks.
  var PUSH_LS_KEY = ROOM ? "nearunePush_" + ROOM : "nearunePush";
  var pushState = "off"; // "unsupported" | "off" | "on" | "busy"
  var pushError = "";
  // Warmed eagerly on load (see warmPush() below) so tapping "Enable
  // reminders" can call pushManager.subscribe() with as little as possible
  // between the tap and the permission request — Safari on iOS only shows
  // the permission prompt when it's tightly tied to a real tap, and a
  // network round-trip (fetching the VAPID key, registering the service
  // worker) in between is enough to make it silently refuse with no prompt
  // and no visible error at all.
  var vapidKeyCache = null;
  // True while carryPush() quietly checks whether this phone already allowed
  // notifications, so the "Want a daily reminder?" question doesn't flash up.
  var pushCarrying = false;
  var swRegistrationCache = null;
  try { if (localStorage.getItem(PUSH_LS_KEY) === "on") pushState = "on"; } catch (e) {}

  // Whether the one-time "want a daily reminder?" dialog (see
  // pushPromptDialog() below) has already been shown and answered on this
  // device, BY THIS PERSON — set the first time it's dismissed, either way
  // (enabled or "Not now"), so it never asks that person again. Keyed by
  // viewerKey as well as room (not just room): on a device only one of you
  // ever uses that's a distinction without a difference, but if the two of
  // you ever do share one device (testing, a shared family tablet), keying
  // by room alone would let whoever answers first silently suppress the
  // dialog for the other person too — computed fresh each call rather than
  // cached, since viewerKey can still be unset the first time renderApp()
  // runs and can change later (the "Not {name}? Switch" link). The
  // persistent link under the traveling button (pushToggleRow) stays as the
  // ongoing way to turn reminders on later regardless.
  function pushPromptLsKey() {
    return (ROOM ? "nearunePushPrompted_" + ROOM : "nearunePushPrompted") + "_" + (viewerKey || "");
  }
  function isPushPromptDismissed() {
    try { return localStorage.getItem(pushPromptLsKey()) === "1"; } catch (e) { return false; }
  }
  function dismissPushPrompt() {
    try { localStorage.setItem(pushPromptLsKey(), "1"); } catch (e) {}
  }
  // A real modal (reuses the "Who's here?" picker's overlay/card styling)
  // offering to turn reminders on, rather than just the quiet link — shown
  // once, the first time this device reaches the main app after finishing
  // registration (see renderApp()'s call site for exactly when).
  // awaitingPartner: true when whoever's seeing this hasn't had their
  // partner join yet (they're about to land on, or are on, the "invite your
  // partner" screen right after this) — the message tells them push is also
  // how they'll hear the moment that happens, since nothing else will unless
  // they happen to have the app open.
  function pushPromptDialog(awaitingPartner) {
    nrTrack("notif_asked");
    var body = state && state.friendWaiting
      ? t("Turn these on and we'll tell you the moment you're matched, plus a daily nudge when today's question is ready.")
      : awaitingPartner
      ? t("Turn these on and we'll let you know the moment they accept your invite — plus a daily nudge whenever today's question is ready.")
      : t("Nearune can let you know when today's question is ready, so neither of you misses a day.");
    // Just joined from someone's invite (Mark, Nov 29): still ask right away
    // (we need it to reach them), but make it about the person, not the app.
    var joinedFirst = !awaitingPartner && state && !state.friendWaiting && viewerKey ? String((state.people && state.people[otherKeyOf(viewerKey)] && state.people[otherKeyOf(viewerKey)].name) || "").split(" ")[0] : "";
    if (joinedFirst) body = tTemplate("We'll let you know when {name} answers and when tomorrow's question is ready.", { name: joinedFirst });
    var card = h("div", { class: "picker-card" }, [
      h("h2", { text: joinedFirst ? tTemplate("Know when {name} answers?", { name: joinedFirst }) : t("Want a daily reminder?") }),
      h("p", { text: body })
    ]);
    if (pushError) card.appendChild(h("p", { class: "puzzle-guess-note", text: pushError }));
    var choices = h("div", { class: "picker-choices" });
    var enableBtn = h("button", { class: "picker-btn", text: pushState === "busy" ? t("Working…") : t("Turn on notifications") });
    enableBtn.disabled = pushState === "busy";
    enableBtn.addEventListener("click", function () { dismissPushPrompt(); enablePush(); });
    var notNowBtn = h("button", { class: "picker-btn", text: t("Not now") });
    notNowBtn.addEventListener("click", function () { nrTrack("notif_declined"); dismissPushPrompt(); renderApp(); });
    choices.appendChild(enableBtn);
    choices.appendChild(notNowBtn);
    card.appendChild(choices);
    return h("div", { class: "picker-overlay" }, [card]);
  }

  function isComplete(key) {
    var a = state.answers[key];
    return !!(a && a.mark && a.mark.text && a.nikita && a.nikita.text);
  }
  function totalCompleteDays() {
    return Object.keys(state.answers).filter(isComplete).length;
  }
  // How many consecutive days (ending on dateKeyVal, inclusive) you'd both
  // shown up as of that day — the same "streak" shown on the Today tab,
  // just evaluated as of a past date instead of today. 0 if that day wasn't
  // completed at all.
  function streakLengthAt(dateKeyVal) {
    if (!isComplete(dateKeyVal)) return 0;
    var count = 0;
    var cursor = dateKeyVal;
    while (isComplete(cursor)) { count++; cursor = keyOffsetDays(cursor, -1); }
    return count;
  }
  // Keeping the streak alive earns more pieces per day, not just one: 5
  // days running bumps it to 2 a day, 10 days running bumps it to 3.
  function piecesForStreakLength(streakLen) {
    if (streakLen >= 10) return 3;
    if (streakLen >= 5) return 2;
    return 1;
  }
  function streakInfo() {
    var today = dateKey(new Date());
    var count = 0;
    var cursor = isComplete(today) ? today : keyOffsetDays(today, -1);
    while (isComplete(cursor)) { count++; cursor = keyOffsetDays(cursor, -1); }
    var last7 = [];
    for (var i = 6; i >= 0; i--) { var k = keyOffsetDays(today, -i); last7.push({ key: k, done: isComplete(k) }); }
    return { count: count, last7: last7 };
  }
  function journalEntries() {
    return Object.keys(state.answers).filter(isComplete).sort().reverse().slice(0, 30);
  }

  // Anonymous new-user funnel: random device ID (shared with the rooms page)
  // + step name. No names, rooms or answers are sent.
  var nrSent = {};
  var nrExisting = null;
  function nrDevice() {
    try {
      var d = localStorage.getItem("nearuneDevice");
      if (d && /^[A-Za-z0-9]{16,64}$/.test(d)) return d;
      var c = "abcdefghijklmnopqrstuvwxyz0123456789", o = "";
      for (var i = 0; i < 24; i++) o += c.charAt(Math.floor(Math.random() * c.length));
      localStorage.setItem("nearuneDevice", o);
      return o;
    } catch (e) { return ""; }
  }
  function nrTrack(step) {
    if (nrSent[step]) return; nrSent[step] = 1;
    var dev = nrDevice(); if (!dev) return;
    if (nrExisting === null) nrExisting = !!(state && viewerKey && state.people && state.people[viewerKey]);
    var plat = "web";
    try { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) plat = "app"; } catch (e) {}
    try {
      fetch("/api/journey", { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
        body: JSON.stringify({ device: dev, step: step, platform: plat, existing: nrExisting }) }).catch(function () {});
    } catch (e) {}
  }
  // Time spent: seconds Nearune is on screen (visible), sent about once a
  // minute and when the app is hidden. Same random device ID, no content.
  (function () {
    var acc = 0, last = Date.now();
    function tick() {
      var now = Date.now();
      if (!document.hidden) acc += Math.min(now - last, 20000) / 1000;
      last = now;
    }
    function flush() {
      tick();
      var secs = Math.round(acc);
      if (secs < 3) return;
      acc = 0;
      var dev = nrDevice(); if (!dev) return;
      var plat = "web";
      try { if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) plat = "app"; } catch (e) {}
      try { fetch("/api/journey", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ device: dev, step: "time", seconds: secs, platform: plat }) }).catch(function () {}); } catch (e) {}
    }
    setInterval(tick, 10000);
    setInterval(flush, 60000);
    document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); else last = Date.now(); });
    window.addEventListener("pagehide", flush);
  })();
  function nrCheckState() {
    try {
      if (!state || typeof state !== "object") return;
      nrTrack("open");
      if (!viewerKey || !state.people || !state.people[viewerKey]) return;
      var other = viewerKey === "mark" ? "nikita" : "mark";
      if (state.people[other]) nrTrack("partner_joined");
      var ans = state.answers || {};
      for (var dk in ans) { var a = ans[dk]; if (a && a.mark && a.nikita) { nrTrack("both_answered"); break; } }
    } catch (e) {}
  }

  async function api(path, body) {
    var res = await fetch(RP + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) {
      var er = new Error("request failed"); try { er.code = (await res.json()).error; } catch (x) {}
      // The message has words the screen flags: warn, and let the writer edit
      // it (Cancel) or post it anyway (OK).
      if (er.code === "flagged_confirm" && !(body && body.confirmFlagged)) {
        if (window.confirm(t("This message contains language that some people may find offensive. Post it anyway? Tap Cancel to edit it first."))) {
          return api(path, Object.assign({}, body, { confirmFlagged: true }));
        }
        var ec = new Error("cancelled"); ec.code = "flag_cancelled"; throw ec;
      }
      throw er;
    }
    var next = await res.json();
    state = next;
    online = true;
    if (path === "/api/answer") { nrTrack("answered"); maybeOfferApp(); }
    if (path === "/api/nhie-vote") nrTrack("nhie_played");
    return next;
  }

  // ---- Pinch-to-zoom for every photo and video (house standard) -------------
  // Instagram-style: put two fingers anywhere on or around a photo or video
  // marked class "zoomable". It lifts over the whole screen, follows your
  // fingers, and springs back when you let go. Scrolling is paused while two
  // fingers are down. Photos are lifted into a top-level layer (a placeholder
  // keeps the page layout); videos are scaled in place so they keep playing.
  var pinchG = null;
  function pinchDist(a, b) { var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx * dx + dy * dy); }
  function pinchInside(r, x, y, pad) { return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; }
  function pinchFind(a, b) {
    var mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
    var list = document.querySelectorAll(".zoomable"), best = null, bestScore = 99, bestArea = 1e12;
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      if (r.width < 40 || r.height < 40) continue;
      var score = 99;
      if (pinchInside(r, mx, my, 0)) score = 0;
      else if (pinchInside(r, a.clientX, a.clientY, 0) || pinchInside(r, b.clientX, b.clientY, 0)) score = 1;
      else if (pinchInside(r, mx, my, 70)) score = 2;
      if (score === 99) continue;
      var area = r.width * r.height;
      if (score < bestScore || (score === bestScore && area < bestArea)) { best = list[i]; bestScore = score; bestArea = area; }
    }
    return best;
  }
  function pinchBegin(el, a, b) {
    var r = el.getBoundingClientRect();
    var g = { el: el, startDist: pinchDist(a, b) || 1, cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2, inPlace: el.tagName === "VIDEO", styleAttr: el.getAttribute("style"), ph: null, ov: null, done: false };
    if (g.inPlace) {
      if (window.getComputedStyle(el).position === "static") el.style.position = "relative";
      el.style.zIndex = "10001";
    } else {
      var cs = window.getComputedStyle(el);
      var ph = document.createElement("div");
      ph.style.cssText = "width:" + r.width + "px;height:" + r.height + "px;margin:" + cs.margin + ";flex:none;display:" + (cs.display === "inline" ? "inline-block" : cs.display) + ";";
      if (el.parentNode) el.parentNode.insertBefore(ph, el);
      g.ph = ph;
      var ov = document.createElement("div");
      ov.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:10000;pointer-events:none;background:rgba(0,0,0,0);transition:background 0.2s;";
      document.body.appendChild(ov);
      g.ov = ov;
      el.style.position = "fixed"; el.style.left = r.left + "px"; el.style.top = r.top + "px";
      el.style.width = r.width + "px"; el.style.height = r.height + "px"; el.style.margin = "0"; el.style.maxHeight = "none";
      ov.appendChild(el);
    }
    el.style.transformOrigin = (g.cx - r.left) + "px " + (g.cy - r.top) + "px";
    el.style.willChange = "transform";
    el.style.transition = "none";
    pinchG = g;
    document.documentElement.style.overflow = "hidden";
  }
  function pinchMove(a, b) {
    var g = pinchG; if (!g || g.done) return;
    var s = Math.min(Math.max(pinchDist(a, b) / g.startDist, 1), 6);
    var tx = (a.clientX + b.clientX) / 2 - g.cx, ty = (a.clientY + b.clientY) / 2 - g.cy;
    g.el.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + s + ")";
    if (g.ov) g.ov.style.background = "rgba(0,0,0," + Math.min(0.7, (s - 1) * 0.5) + ")";
  }
  function pinchEnd() {
    var g = pinchG; if (!g || g.done) return;
    g.done = true;
    pinchG = null;
    document.documentElement.style.overflow = "";
    g.el.style.transition = "transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.15)";
    g.el.style.transform = "translate(0px,0px) scale(1)";
    if (g.ov) g.ov.style.background = "rgba(0,0,0,0)";
    setTimeout(function () {
      if (g.styleAttr === null) g.el.removeAttribute("style"); else g.el.setAttribute("style", g.styleAttr);
      if (g.ph) {
        if (g.ph.parentNode) g.ph.parentNode.replaceChild(g.el, g.ph);
        else if (g.el.parentNode) g.el.parentNode.removeChild(g.el);
      }
      if (g.ov && g.ov.parentNode) g.ov.parentNode.removeChild(g.ov);
    }, 320);
  }
  document.addEventListener("touchstart", function (e) {
    if (pinchG) { if (e.touches.length >= 2) e.preventDefault(); return; }
    if (e.touches.length !== 2) return;
    var el = pinchFind(e.touches[0], e.touches[1]);
    if (!el) return;
    e.preventDefault();
    pinchBegin(el, e.touches[0], e.touches[1]);
  }, { passive: false });
  document.addEventListener("touchmove", function (e) {
    if (!pinchG) return;
    if (e.touches.length >= 2) { e.preventDefault(); pinchMove(e.touches[0], e.touches[1]); }
  }, { passive: false });
  document.addEventListener("touchend", function (e) { if (pinchG && e.touches.length < 2) pinchEnd(); }, { passive: true });
  document.addEventListener("touchcancel", function () { if (pinchG) pinchEnd(); }, { passive: true });

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      if (k === "text") el.textContent = attrs[k];
      else if (k === "html") el.innerHTML = attrs[k];
      else if (k.indexOf("on") === 0 && typeof attrs[k] === "function") el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  // Apple's own Voice Memos app icon, inlined as a small data URI —
  // base64 (plain ASCII) rather than referencing it by name alone, since
  // the instructions below need people to recognize the icon on their
  // home screen, not just read its name.
  // A single short sentence (the original version of this script) gave
  // ElevenLabs too little pitch range and too few phonemes to work with —
  // a 60-75s version fixed that but read as a chore, so this lands in
  // between: ~30-35s read naturally, still mixing a statement, a question,
  // and a warmer aside for intonation range without feeling like an essay.
  var VOICE_SAMPLE_SCRIPT = "Hi, it's me. I'm recording this so that when you tap the speaker in our room, you hear my real voice instead of a computer's. Here's a little about my day: what the weather's like, what I had for lunch, and one thing that made me smile. I always like hearing how things are where you are, too. Whatever time it is there right now, I hope your day is going well. Talk soon, and don't forget to answer today's question!";
  var VOICE_MEMOS_ICON_DATA_URL ="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAASjElEQVR42tVaW49kV3X+1tr71Omq6p7uuXR7rp4LgwkawGPHhJCQmHCJlEgmUQjYRIYHvyJA+QVRkodciJQnXhEyD9ysCEshdpQgQMJRFMYXEmwHwoxxe2Z6ZnrGM119qcvZa3152OdUV8/NPTYvHLWme6pOndpr7bW+9a1vL/niF/8av8pXvKO7RWSbd/KOHps/wjv93PYMEAEgIJ3uRjbf90u/RERUah9xux6Jt7uJgIglM3oIoSzbU+WUqjg54bjmXlJESE7aTd5sa+TGHRAIqtFoOBiMqgoiQVW2rue6vZfrDGD9ZZL/dlAoTpqlsj21sGvP7OxsWZaqofaQaP3FzfOcoOrE02X8t0PrD235NeEygm4pjYbD4fra+utXr/Z6K0LEoI19EI5tYH5AAABG5qdsrp4kBJLMNIYD+w/Nz8+HGEGoKKB0t5TMUzKzlCwld3fCCZLunv91d3fLf5v7+CV3z/8DqSEURVGWZVm2ujMznZnp2dnZmR07du3etbq6ev78ufXVtSJGkBAQAq/3qnEZFYjNput49YCklMpu+9jRY53OtCcLDKPh8PzFi+fOnV9evrTaW+33+6OqspSSJXcnmw+TBJxGUjwkGcICaSQb83I2bUaaioQQptrtuV07jxw79s4TJ/YfPLBzbld3eubcubOXL1wMMYAUIUUIKoTwHN4OyN/9/V8hbxHpgEBSStMz08eOHw8hCoXmL7348qlTpxYXFzfW1819HIjaxMwNSa9UKiJg4oDUoZK3XgTkZhwRBJH3hcD0zOzJ++//3d/70MzcDvPq4vkLr507W4QgE5mgAKQOpDj2fb16S2Wnfez421VVJaxcW3n66ad//MIL1aiKMYYixm2AkAC0alT1Cp1ia0qQFDrO9fE6NgFHEGLMzx32N374ve+fOX3645/4+MG7D9+1d19yW1paKkLMEJHtBwVCUQkf/eiHmgyGkaJ6/PjxolUGCcvLl7/+ta+/+D8vxljEGFX1OpzaAjsTkOKepHPXnpOfriDVtV+oxjsBUxRFXLl29Wf/+9ODdx+e27W72+lubGxs9PsaNOdzNr3ejRyT2SZLae/efZ3OtBArV1e+9Y1vvnLmTLvdzp6rnQcSmv02sIqEuhAK+NiCymzvB/5834c/f/QP/1I6ey2l7RtAwOhFLHorK9/6+teWly/GIh44cDDGwunZgyRYVycoWbvV3drt9p4982ZG86ef+tczp8+UZWmWsol1ItJztsL8wW6nFK9gRJKJe8Sdo7WUMBpVnirH5lvbvIweQ1i+dOFf//k7Varanc7uXbtTMkrtR9a4J5pDgEBy27VrdwghhvjST15+4YXni6LIsDh5OUTcja6Wfn9HewYckoTTY2MhQwyL3//H1Vf+c/Hf/yGtLKrEOzXAwUQrYuunP3nxZy++VBRxbtdODdEmKiUm0dNB0TCzYxbAaDj60X/9aDQa3TTE1cWEwkD60AYwEXdNhYvXdcldNKThNb9yxtcXJbQ9x90dXXVcMFXp+VM/SlU11em0O11LToHXtEkA1br0OspyqixLFbm4dGFxcTGEcKP7SYJu4nA1CCQYksHF3WGkkO4Cd6iqhmixo2LKXOnv4BKvN1ODLr766vKlS62i6Ha7TpLCBs0cVAcJcfeyLEMICjl39tza+pqq3jw6wWBwMSVBFXowTZqQktEcUEdwOuFwpTnqonWnIQQn3UWx1lu9uHQhhDA1NZVrMilsqFKGZyFZli0A5lxeXk4pbe9r3FFsSDL3T+3cMy+eDE6p1BrY4lu/UkqXLl0E0Gq1VDWXfbKuBgpqfiHGQhBSspWVle0EKQmBiaUjIUwlP9T1NiR5Al28xjY2GEfyTdNsd19dXXX3EIKKNiAoGUmVyLYgxoKAmW1sbNxmx51g/eNkpFefXpjdpeiPDMmd7iAz2tU3cxKF38QFoL+xkVIKIWhoimkOJNZslICIBILJbDQaTX64rq7ZkQIlKE4qQReCEE+kCUNOEJIKA0XoaIx5E63WRHHmoL+RDNBQk4+GRhEyZqM1Z09VVaVqsvQCENbFL7cKIAgLTqfkQKTDJDkDSdMRvTAQ1Giomjr/Vpq10XDk5gKIKElCJP8jiJsBmg1IqarSTVBZAELIgERvm3Kkg4Z+ZxZBE4KMVSsgVWZJaISJ61vrQkm4e+5jpMmrcXuz2UNJkzG5EdkCnUIHHVTDny0szOpgSKoHOBqscbiqiyvdqof3zu5TSVbVANfkwE0LyxvnACnS9LGyBQ9IauNeFVFS8ndMhlDNbeowsENFCGBhQ3jdihqohIMuPqpSRd9XhJJmdMDhCta8NfcP4xVMRul1WTf57QRFtP4cwyQMAjWZY91HIreFWx4EQKjqIg6DD5lCNXj0roWZkEZMm7dRaH5Pp9WhjZIYfQxAAPr9/tra2uc+97nDhw/3+/1JkWYLWtxgVX5BpPaCQJoF1+7T67DdJ01vrgqpEjohdHF1yELL2yYVJLPTnAMjDD61sLAgNqKhoQ8iqKrqvvvum56enp+fb7fb7g5gY2OjqqptVOhNgJmQkMZImnOAuUcQiLjZZKRmwO86gyfL4QaHhSGTmzSdcN0Oi0uywQjMINs0XzIcDR977LEDBw70ej13H41Gg8Hg5MmTc3NzGbInt+ImhYcU1Qkca5YvE0mcVwqARroTBA108RjdHj64MEvZqIYkHBSYupoYHLkVdRghoJAC0/EuCj0vcWNjw8xExMwOHDhA8tFHHz18+PBwOFTVfr9fVdWNHfaYjajqmMCBNeJwggtN2NVQKfFA6jUZgNgno+DpT3ftmqENAZIGoA43J8VBz9IdnMjMlCDNbNfu3SGEDEEisr6+/tnPfvbYsWPXrl0zs36/3+v1HnnkkaNHj165ciWllNcwHA7z33mZOiFrcQzeYDZg3JOBgGXdBrm02vunypZ73+GOk9OxbW6OhkwgbwjHadVU9fy2iAwGgy984fMHDx4cDAbXdRckR6PR+973vpmZmXvvvXdmZubkyZPz8/N5Nw4ePNjtdlNKORQ16I1a4BhGN90vIu5uZkImWKD9yV0LHYFRQF91jkD1mg75mBE2taX+2UpCi6IFyKTgVTN+kX6//+ijjx47duzq1aurq6uf+cxn9u/f/8gjjxw6dOixxx67995719fXJUuAotgq/Y5dETN+Si5uoLs5GRz0MEL679V+n5ZTonRQ3LG5QgfFadjkt74JnQRp7q1WK/tlXMjMLLsphPDcc89dvny5KIoY46lTp3q93g9+8IOrV68+88wzi4uLRVHkqiqaEb7u7IS1uCAyFncJIYRibu5WCRQMjm8uLbXJSHHwdXGkAEpevgPOptK45zrHRqnKhTe2iieeeOLixQsxxjE6dzqdEEJKqSzLr3zlK5nxxxgff/zx2dnZ0WhUFMVTTz0VYyzL0r3Jga2itdxKXnc3dweh9ErEYmRi1FBJ66uvLBtdJNHhE1WmroLNJtSWkO5exPjd736XWqhIjp+iKJ5++umlpaWZmRlVVdVut/ulL31pMBjs2LEDQFmWADqdzmQxVlHZlLU5qXHH2mW1LA23LFxmMJUIVMA3Lry+5lUfKLUQ5NUDEDoc0qy4CSGvVZscS91udzDycmpKVVNKrVbrySefnJqaeumll15//fUQgoj0ej1VHVcDAGY2maqqNU2QzK4AkFmnjJOIKwIzN3eQrjXKJPGX1/qFqAbND1bCKc0+NJouQXopEUJjneHqcDNRffbUqWvXrmWhoNPpdLvdxx9/vAkSDyHcVqAQkfFxAa/TMGOjuOeoprsxy7dNWyiQVpCcyOok1ZEQKDCKZWmAdAeo/vzaxqozetYKLEtUrbL9+Fe/OhgM2u32OIlbrRau42W3amcIUZBKeK1LZ5AmBIgyTj4AAjMzs0b8ql92CABxCEnxSoonzl++liRSjU7CATFXhG9fuDTtgpCBM1VSf1/Goi9/+ctLS0tlWY5ZxjYMyOiTO4Gb9EVRIY0XKahT7brDofwWhSm3kZCfr6WukupsnpuE8BgVpiNCR6qlQWsFEARjjC+//HKMMca4nXVPMATWWi7zSmomkYEpTtKOzFXqA4vrjCVcWCn+6bUrl6ndogrJ3QWsex1CKEMQCMWTS8sXE49orI9iGtdNTU1dR5632ZKJigJed6cQUpujmphpHUHCRLhJ7HhDU+kA9P9GwwgNCE2UKVzEhZluk0o5PRg4BWLYVNH4VsSVEFsQ59iAmjdQhHF8Vud0EcnEq0H2G84SwVJqQTsLvQ5LMIM5tfEtWxoGWzXtt9LUC1AURdMPu9QqykQhEyDUkikzONRB3zD1Sb01n5Jg3OSimpJSaveMG6pMJbwRnXhLbewWh+fXvVWWpUhubOvQl+aoY3zMSksGYqosJ2njjZvOnD0CgA4xFP9xtbdu0MYq4Hop1Em5vcR3a4mazlYspqam8qrMTLYeOEfJeQimlIQsy1bQ8Aa4NkYmUkX+7fLlbnBKTALxABqhIKTeAQGvVxO2HTyS+Wyn0wVoluhUFdG8D5TcE2eMStXI3Hfs2NFud3LzcdM2b7KryP4to3oovnF28WIyRBgoLlu60tt0u7cQrsevm1m7094xuwNAGlXwGmk2zyuajJbhcJCq0ezc7J49u8zsVng3mZcJblBxa7meNYWHFs2a07JGi2ko6+0edcu36L5nz/zs7CzI0WBAuohoLgyNsFXz1cFgMBgMOu32O95xTxYO3kBbZ2Z8SgaDTeWzW0I9EAk32as3o2mJ6rHjx7rT01l1Vqk3IMfoZk+sqqmq1tfXzP3+X79/ZnbG7FY2iMMBB6oWg8ITAKohGZia8yobjSqmUTVwT7k+3OklIqmyPXvmf+3Eu0MIaTRcX1+tG39xChQikg+9m2Pnq1evDof9w0eOvP/9v3ljFztxsO7iMJHTlZkRkggYVLxO8dFosOedH1048QdHT37MteVmd5TB9fGRuwgeeOC9h+6+m/DVXm80GqoK4DLRGqg2WlEIYXV1dbXXo9vHHnro6NG7h8Nsw1ZBEy40Ei7xO4uvrSQPCnGLJmMtyMgD9z00d/A39t//cDFzl6Uh7mQT8tqqqnrniRO/8+CDRQxWpeXl5aY/lmZkgSIMH/7wB7N+LgKSg8Fgbm52Zmb6yJEjzz///MZGP8bWpP8EInBXFYrnESXCwkTVEUGqUlW1d8y99uN/ufzT7xUhbBFGtjEUVlXV2++55xMPf/Ku/ftV9eLFi1euXIkxAAxSm5BrWfjIRz6YSYNkIWQ4dPfp6emFhT3H33b85ZdfunqtV8Qodd5LzTAab7hCIVsFdEooestnLjz37SunnwmBolHeaFxt7Nesf73rXe/+5CcfPnzkCER7vZVXX301BFWBiqhI5qdjAx4c0yECqrq6uqqq7XZn4a6F97zn3tevXDl//nxWzlQVKipajzuJaP3V112IqhDGGFWDClRUJkT8GxHT3VNKIjI/P//ggx986I/+eN++/VDdWF8/c+bnpEdVqe3MHVhuMyl/+zd/MaagWQJwMCXbu3ff/v37ilhUlT377LM//OEzp0+fXl1dTck2fTYRNzcbDJPJEQ4RmThIaUaFREIIRVF0u935hfm3HX/biRPvOnT33aEoBNLr9V75xS/cqqBB6oeMt6uOh6gQr9sEqCjpAokxLC2d7/f7Bw7s73Tav/2B33rgvQ8sLS2dPXv2/Pml3kpvfWNjY319VFXuLqKqGoKq5F8aQlANIQRVCRpU864Fza27iKrGIrZaZTlVtqfanW5nbufOubm5TrcbQiA9WVq+tHxhaUmAGEKTsg2NE45jMk7Qa8ndlpCAFEWxsnJtfX119+49czt3ttvtQ4cOHT5yJANcsmTJzNybE2dumfuTcUzK1iG6iVQXaTYhs8N8ODQYDHq93uXlSxvr6zFGFQXZEIZ6dEomBvJi/azcswtdIJnZu7diSO4XLlxYXl7udDqdTqecardarRBCjEU9syOS+QhBqHIznbipIcsWeJ+o0HU1N7OUqsGgv7HR31hfHw6HQbUoCgCUMepnO7k5OZiVuXoASupTAgXqw1NVkkFVVUmsra31er1cs1VVJKjoOBLHCI2mD/ItStoErWhqBevxuUYudYdTVFS1VRRZKJkEKJmIono7xy1lrgA5yQT1hODmaBgJIIQwbtbcs5YuY+2FW1Y5OVUqm8rxRGZvHrjUYS2qKmGMSy5Sn0NKnrjEeOlSE2mOZ+Y0NLHV3LLZEcttRoInYmPryc/NB4snmqGJk9ubz8NuepmyZXz4hjFYQRwvewvk3XCz3HbC7zYD0bcyZntnxxNH8rf4mm2M4/H2w9z8ZYx/v/lpcsWv+PX/mxPc1hheMdUAAAAASUVORK5CYII=";
  var PLANE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l17-7-6 17-3-7-8-3z"/></svg>';

  var LOGO_MARK_SVG = '<svg viewBox="0 0 24 24"><defs><linearGradient id="wmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4FA8E0"/><stop offset="45%" stop-color="#8C6FA8"/><stop offset="100%" stop-color="#C6912E"/></linearGradient><clipPath id="wmHeartClip"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></clipPath></defs><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="url(#wmSky)"/><g clip-path="url(#wmHeartClip)"><circle cx="7" cy="6.4" r="0.34" fill="#FAF6EE" opacity="0.85"/><circle cx="9.4" cy="5.2" r="0.24" fill="#FAF6EE" opacity="0.7"/><circle cx="15.6" cy="5.8" r="0.3" fill="#FAF6EE" opacity="0.6"/><circle cx="5.2" cy="9.5" r="0.22" fill="#FAF6EE" opacity="0.55"/><circle cx="12.2" cy="4.6" r="0.2" fill="#FAF6EE" opacity="0.65"/><circle cx="18" cy="9.2" r="0.26" fill="#FAF6EE" opacity="0.5"/><circle cx="8.6" cy="12.4" r="0.18" fill="#FAF6EE" opacity="0.45"/><circle cx="16.4" cy="12.8" r="0.2" fill="#FAF6EE" opacity="0.4"/><circle cx="6.2" cy="4.2" r="0.16" fill="#FAF6EE" opacity="0.5"/><circle cx="13.8" cy="7.6" r="0.16" fill="#FAF6EE" opacity="0.4"/></g><path d="M4 16 Q 11 12.2 15.8 9.6" fill="none" stroke="#FAF6EE" stroke-width="0.4" stroke-dasharray="0.35 1.2" stroke-linecap="round" opacity="0.85"/><g transform="translate(11.2,7.3) rotate(12) scale(0.32)"><path d="M3 12l17-7-6 17-3-7-8-3z" fill="#FAF6EE"/></g></svg>';

  var translationCache = {}; // "src>tgt::text" -> translated string, or null on failure
  var translationPending = {};
  var translationAttempts = {};
  var TRANSLATE_MAX_ATTEMPTS = 5;

  // Translations arrive one string at a time (dozens on a non-English
  // phone), and each used to redraw the whole page right away. A tap that
  // landed mid-redraw was lost (the button it started on was replaced), so
  // buttons like "Who is it for?" seemed to do nothing. Now redraws from
  // translations are batched, and never happen while a finger is down.
  var trRedrawTimer = null, tapDown = false, redrawAfterTap = false;
  try {
    document.addEventListener("pointerdown", function () { tapDown = true; }, true);
    var tapEnd = function () { setTimeout(function () { tapDown = false; if (redrawAfterTap) { redrawAfterTap = false; safeRerender(); } }, 200); };
    document.addEventListener("pointerup", tapEnd, true);
    document.addEventListener("pointercancel", tapEnd, true);
  } catch (e) {}
  function safeRerender() {
    if (trRedrawTimer) clearTimeout(trRedrawTimer);
    trRedrawTimer = setTimeout(function () {
      trRedrawTimer = null;
      if (tapDown) { redrawAfterTap = true; return; }
      var active = document.activeElement;
      var busy = active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT");
      if (!busy) renderApp(); else renderWaiting = true;
    }, 300);
  }

  function scheduleTranslate(text, target, alt, ui) {
    if (!target) return;
    var key = target + "|" + (alt || "") + "::" + text;
    if (translationCache.hasOwnProperty(key) || translationPending[key]) return;
    translationPending[key] = true;
    if (ui) uiTrKeys[key] = true;
    // Batched: every string a screen needs goes in one request (per language)
    // instead of dozens. Dozens of slow separate calls used up the phone's
    // few connections and held up taps like "Save my answer".
    trQueue.push({ key: key, text: text, target: target, alt: alt || "", ui: !!uiTrKeys[key] });
    if (!trFlushTimer) trFlushTimer = setTimeout(flushTranslateQueue, 60);
  }
  var trQueue = [], trFlushTimer = null, uiTrKeys = {};
  function flushTranslateQueue() {
    trFlushTimer = null;
    var items = trQueue; trQueue = [];
    var groups = {};
    items.forEach(function (it) { var g = it.target + "|" + it.alt + "|" + (it.ui ? 1 : 0); (groups[g] = groups[g] || []).push(it); });
    Object.keys(groups).forEach(function (g) {
      var list = groups[g];
      for (var i = 0; i < list.length; i += 40) sendTranslateBatch(list.slice(i, i + 40));
    });
  }
  function sendTranslateBatch(list) {
    fetch(RP + "/api/translate-batch", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ target: list[0].target, alt: list[0].alt, ui: !!list[0].ui, texts: list.map(function (it) { return it.text; }) })
    })
      .then(function (res) { if (!res.ok) throw new Error("bad status"); return res.json(); })
      .then(function (data) {
        var out = (data && data.translated) || [];
        var any = false;
        list.forEach(function (it, i) {
          // An empty translation means the server's translator was refused
          // for a moment — retry that one shortly rather than caching
          // "no translation" for the whole session.
          if (out[i]) {
            translationCache[it.key] = out[i];
            delete translationPending[it.key];
            delete translationAttempts[it.key];
            any = true;
          } else translateFailed(it.key, it.text, it.target, it.alt);
        });
        if (any) safeRerender();
      })
      .catch(function () { list.forEach(function (it) { translateFailed(it.key, it.text, it.target, it.alt); }); });
  }
  function translateFailed(key, text, target, alt) {
    (function () {
        delete translationPending[key];
        var attempts = (translationAttempts[key] || 0) + 1;
        translationAttempts[key] = attempts;
        if (attempts < TRANSLATE_MAX_ATTEMPTS) {
          setTimeout(function () { scheduleTranslate(text, target, alt); }, attempts * 1500);
        } else {
          translationCache[key] = null;
          delete translationAttempts[key];
          safeRerender();
          // Give up for now, but try again in a minute instead of never.
          setTimeout(function () { delete translationCache[key]; safeRerender(); }, 60000);
        }
    })();
  }

  // Vocalizer — speaks text aloud via the browser's built-in text-to-speech
  // (no API key, no server round-trip: every modern mobile/desktop browser
  // ships voices for these languages). Mapped to full BCP-47 locale tags
  // (not just the bare 2-letter code) since that's what gets a browser to
  // actually pick a matching voice rather than silently falling back to a
  // default one. "Gibberish" and "Klingon" have no real-world voice behind
  // them (same reason they have no real translation API — see translate.ts)
  // so they're simply absent here, and canSpeak()/speakButton() skip
  // rendering a button for them rather than mis-speaking in English.
  var SPEECH_LANG_MAP = {
    en: "en-US", hi: "hi-IN", es: "es-ES", fr: "fr-FR", de: "de-DE", pt: "pt-PT",
    it: "it-IT", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR", ar: "ar-SA", fa: "fa-IR",
    ru: "ru-RU", bn: "bn-IN", pa: "pa-IN", gu: "gu-IN", mr: "mr-IN", ta: "ta-IN",
    te: "te-IN", ur: "ur-PK", nl: "nl-NL", pl: "pl-PL", tr: "tr-TR", vi: "vi-VN",
    th: "th-TH", id: "id-ID", tl: "fil-PH", el: "el-GR", he: "he-IL", sv: "sv-SE",
    no: "nb-NO", uk: "uk-UA", ro: "ro-RO", cs: "cs-CZ", sw: "sw-KE",
  };
  function canSpeak(lang) {
    return !!lang && !!SPEECH_LANG_MAP[lang] && typeof window !== "undefined" && !!window.speechSynthesis;
  }
  // Only two people ever use this app, so their genders are fixed rather
  // than a profile field someone sets — used below to pick a sensibly
  // gendered browser voice for whichever of them hasn't recorded a cloned
  // sample yet, instead of whatever voice the device happens to default to
  // for a given language (which is often just "the first one in the list"
  // and can land on either gender regardless of who's speaking).
  var VOICE_GENDER = { mark: "male", nikita: "female" };
  // SpeechSynthesisVoice has no standard gender field, so this is a
  // name-based heuristic covering the common built-in voices on iOS/macOS
  // (where this app actually runs) plus the usual Chrome/Android/Windows
  // ones, in case it's ever opened there too.
  var FEMALE_VOICE_HINTS = ["female", "samantha", "victoria", "karen", "moira", "tessa", "veena", "fiona", "susan", "zira", "allison", "ava", "serena", "kate", "amelie", "anna", "lekha", "mariska", "monica", "paulina", "yuna", "mei-jia", "sin-ji", "ting-ting"];
  var MALE_VOICE_HINTS = ["male", "alex", "daniel", "fred", "albert", "arthur", "gordon", "lee", "tom", "aaron", "david", "oliver", "james", "thomas", "diego", "jorge", "luca", "rishi", "yannick", "xander"];
  // English has many regional accents, so SPEECH_LANG_MAP's flat "en" ->
  // "en-US" used to send everyone's English fallback voice out in a
  // generic American accent, even someone registered in Delhi or London —
  // and, for anyone whose own language ISN'T English (see otherUiLang),
  // made the "hear in original language" (English) and "hear in your
  // language" (their language) buttons sound like two unrelated people
  // instead of the same one. Each person's tz is captured automatically
  // at registration (see types.ts) from wherever they actually are, so it's
  // used here to pick an English accent that matches them, with no profile
  // field to set. This list only needs to cover tz prefixes for places an
  // English voice accent actually differs; anything unlisted (and anyone
  // with no tz yet) just gets the plain "en-US" default, same as before.
  var TZ_EN_LOCALE = [
    [/^Asia\/(Kolkata|Calcutta)$/, "en-IN"],
    [/^Asia\/(Karachi)$/, "en-IN"],
    [/^Asia\/(Dhaka)$/, "en-IN"],
    [/^Asia\/(Colombo)$/, "en-IN"],
    [/^Europe\/(London|Belfast)$/, "en-GB"],
    [/^Europe\/Dublin$/, "en-IE"],
    [/^Australia\//, "en-AU"],
    [/^Pacific\/Auckland$/, "en-NZ"],
    [/^Africa\/Johannesburg$/, "en-ZA"],
    [/^America\/Toronto$|^America\/Vancouver$|^America\/(Edmonton|Winnipeg|Halifax|St_Johns)$/, "en-CA"],
  ];
  function enLocaleFor(authorKey) {
    var tz = authorKey && state.people && state.people[authorKey] && state.people[authorKey].tz;
    if (!tz) return "en-US";
    for (var i = 0; i < TZ_EN_LOCALE.length; i++) {
      if (TZ_EN_LOCALE[i][0].test(tz)) return TZ_EN_LOCALE[i][1];
    }
    return "en-US";
  }
  var cachedVoices = null;
  function getVoicesSafe() {
    if (typeof window === "undefined" || !window.speechSynthesis) return [];
    var v = window.speechSynthesis.getVoices();
    if (v && v.length) cachedVoices = v;
    return cachedVoices || v || [];
  }
  // iOS (confirmed via live diagnostic logging) returns an EMPTY voice list
  // from the very first getVoices() call of a fresh session — the list
  // loads asynchronously and usually isn't ready yet by the time the page
  // has barely rendered. Without this, whichever line got spoken first
  // (typically today's question, the first thing on screen) found zero
  // voices, picked no voice at all, and fell back to the browser's bare
  // default — while everything spoken a few seconds later, once the list
  // had loaded, correctly got pinned to the person's proper voice. That's
  // exactly what made the question and a reply sound like two different
  // voices. Kicking off getVoices() here, as soon as this script runs
  // (well before anyone can tap a speak button), and catching the
  // voiceschanged event that fires once the real list is ready, gives the
  // list time to load before it's actually needed.
  if (typeof window !== "undefined" && window.speechSynthesis) {
    getVoicesSafe();
    try {
      window.speechSynthesis.addEventListener("voiceschanged", getVoicesSafe);
    } catch (e) {}
  }
  // Picks the best-matching installed voice for the given BCP-47 lang and
  // gender hint. Prefers an exact locale + gender match (e.g. a female
  // en-IN voice), then falls back in stages — same language family
  // ignoring region, then gender-only, then whatever's installed — down to
  // null (meaning: let the browser use its own default for that utterance,
  // same as before this existed).
  function pickVoiceFor(lang, gender) {
    var voices = getVoicesSafe();
    if (!voices.length) return null;
    var full = (lang || "").toLowerCase();
    var prefix = full.split("-")[0];
    var hints = gender === "female" ? FEMALE_VOICE_HINTS : gender === "male" ? MALE_VOICE_HINTS : null;
    function hinted(v) {
      if (!hints) return false;
      var n = v.name.toLowerCase();
      return hints.some(function (h) { return n.indexOf(h) !== -1; });
    }
    var exact = voices.filter(function (v) { return v.lang && v.lang.toLowerCase() === full; });
    var byPrefix = voices.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(prefix) === 0; });
    var pools = [exact.filter(hinted), byPrefix.filter(hinted), exact, byPrefix, voices];
    for (var i = 0; i < pools.length; i++) if (pools[i].length) return pools[i][0];
    return null;
  }
  // A person's fallback voice is picked ONCE per person and reused for
  // every line attributed to them, in whichever language that particular
  // line happens to be in — not re-picked per call based on that line's
  // language. Most devices only have one voice MODEL per language, so
  // picking per-call (English voice for English lines, Hindi voice for
  // Hindi lines) meant the question and a reply from the same person could
  // come out of two audibly different synthetic voices even though both
  // were nominally "their" fallback. Pinning one voice (keyed to their own
  // registered language — e.g. a Hindi/Indian-accented voice for someone
  // whose language is Hindi) and reusing its voice+lang pair for
  // everything they "say" keeps it sounding like one consistent narrator
  // for that person, the same way their real cloned voice would once they
  // record a sample.
  var personVoiceCache = {};
  function personVoice(authorKey) {
    if (!authorKey) return null;
    if (personVoiceCache[authorKey]) return personVoiceCache[authorKey];
    var ownLang = langCodeFor(authorKey) || "en";
    var locale = ownLang === "en" ? enLocaleFor(authorKey) : (SPEECH_LANG_MAP[ownLang] || "en-US");
    var gender = VOICE_GENDER[authorKey];
    var voice = pickVoiceFor(locale, gender);
    // Only cache once a real voice list is available — getVoices() can come
    // back empty before the browser has loaded its voices, and caching a
    // null result then would pin "no voice" forever for this session.
    if (!voice) return null;
    var result = { voice: voice, locale: locale };
    personVoiceCache[authorKey] = result;
    return result;
  }
  // iPhones mute the built-in speech voice when the ring/silent switch is
  // on, while a playing <audio> element is not muted. Playing a short,
  // looping silent clip (started inside the tap) moves the phone into
  // "media playback", so the speech voice is heard even on silent. It
  // stops as soon as the speech ends.
  var silentKeepAlive = null;
  function silentWavUrl() {
    var n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf), i;
    function str(o, t) { for (var k = 0; k < t.length; k++) v.setUint8(o + k, t.charCodeAt(k)); }
    str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, "data"); v.setUint32(40, n, true);
    for (i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  function startSilentKeepAlive() {
    try {
      if (!silentKeepAlive) { silentKeepAlive = new Audio(silentWavUrl()); silentKeepAlive.loop = true; }
      var p = silentKeepAlive.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function stopSilentKeepAlive() {
    try { if (silentKeepAlive) silentKeepAlive.pause(); } catch (e) {}
  }
  function speak(text, lang, authorKey) {
    if (!canSpeak(lang) || !text) { stopSilentKeepAlive(); return; }
    try {
      var ss = window.speechSynthesis;
      // Only cancel when something is actually playing: on iOS, speak()
      // right after a needless cancel() is sometimes silently dropped.
      if (ss.speaking || ss.pending) ss.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var diag = { started: false, ended: false, err: "" };
      u.onstart = function () { diag.started = true; };
      u.onend = function () { diag.ended = true; stopSilentKeepAlive(); };
      u.onerror = function (ev) { diag.err = (ev && ev.error) || "error"; stopSilentKeepAlive(); };
      // Tell the server log whether the phone voice actually spoke, so a
      // silent speaker shows up in Railway instead of going unnoticed.
      setTimeout(function () {
        try {
          var vs = [];
          try { vs = ss.getVoices() || []; } catch (e2) {}
          fetch(RP + "/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ part: "speech", who: viewerKey || "", msg: "phone voice: started=" + diag.started + " err=" + diag.err + " voices=" + vs.length + " lang=" + u.lang + " speaking=" + ss.speaking + " pending=" + ss.pending }) }).catch(function () {});
        } catch (e3) {}
      }, 3000);
      // Until someone records a voice sample, always use the device's own
      // default voice for the language. A hand-picked "gendered" voice from the
      // name heuristic above could land on iOS novelty voices (Fred, Albert)
      // that sound harsh, so personVoice() is intentionally not used here.
      u.lang = lang === "en" ? enLocaleFor(authorKey) : SPEECH_LANG_MAP[lang];
      if (ss.paused) ss.resume();
      ss.speak(u);
      // Safety net in case onend never fires.
      setTimeout(stopSilentKeepAlive, Math.min(120000, 4000 + text.length * 120));
    } catch (e) { stopSilentKeepAlive(); }
  }
  function personHasVoice(key) {
    var p = state.people && state.people[key];
    return !!(p && p.hasVoice);
  }
  // SANDBOX EXPERIMENT: plays a 30s song preview from the music chart (see
  // chartPlayButton below) — a single shared <audio> element so starting
  // one preview stops whichever one was already playing, the same
  // one-at-a-time rule as activeCloneAudio.
  //
  // activeChartUrl (not a button reference) is the source of truth for
  // which preview is playing. A background poll calls renderApp() every
  // few seconds (see POLL_MS) independent of anything the person does,
  // which rebuilds every button from scratch — an earlier version tracked
  // the *button element* that started playback, so the very next poll's
  // rebuild replaced it with a brand-new button that always started back
  // at "▶️", even while the audio was still genuinely playing underneath
  // (the audio itself is untouched by a rerender — only the stale button
  // reference was the problem). Deriving each button's icon from
  // activeChartUrl + activeChartAudio.paused instead means every rebuild
  // — poll-triggered or not — reconstructs the correct icon for whichever
  // preview (if any) is actually still playing.
  var activeChartAudio = null;
  var activeChartUrl = null;
  function stopChartAudio() {
    if (activeChartAudio) { try { activeChartAudio.pause(); } catch (e) {} }
  }
  function playChartPreview(url) {
    if (!url) return;
    stopChartAudio();
    var audio = new Audio(url);
    activeChartAudio = audio;
    activeChartUrl = url;
    function onStop() {
      // Guards against a stale event from an audio element that's already
      // been superseded by a newer tap (see stopChartAudio() above).
      if (activeChartAudio === audio) {
        activeChartAudio = null;
        activeChartUrl = null;
        renderApp();
      }
    }
    audio.addEventListener("ended", onStop);
    audio.addEventListener("pause", onStop);
    audio.addEventListener("error", onStop);
    audio.play().catch(onStop);
    renderApp(); // optimistic — flips this button to the stop icon right away, not on the next poll
  }
  // kind "video" (movie trailers) opens a plain YouTube-search link in a
  // new tab instead of playing anything inline — movies.ts's previewUrl
  // used to be Apple's own trailer stream, played in an in-app <video>, but
  // that stream can be region-gated behind an Apple ID/Apple Music
  // association and one person on this app hit real trouble with it (the
  // app itself crashed trying to play it). A plain link needs no account
  // and can't crash the app the way an in-app native video player can.
  // Song previews (kind "audio") stay inline, toggled by tapping the same
  // button again — those come from Deezer now (see music.ts), a plain mp3
  // with no such gating.
  function chartPlayButton(previewUrl, label, kind) {
    if (!previewUrl) return null;
    var btn = h("button", { class: "chart-play-btn", type: "button" });
    if (kind === "video") {
      btn.textContent = "▶️";
      btn.setAttribute("aria-label", label || "Watch trailer");
      btn.addEventListener("click", function () { window.open(previewUrl, "_blank", "noopener"); });
      return btn;
    }
    var isPlaying = activeChartUrl === previewUrl && activeChartAudio && !activeChartAudio.paused;
    btn.textContent = isPlaying ? "⏸️" : "▶️";
    btn.setAttribute("aria-label", isPlaying ? "Stop preview" : (label || "Play preview"));
    btn.addEventListener("click", function () {
      if (activeChartUrl === previewUrl && activeChartAudio && !activeChartAudio.paused) {
        activeChartAudio.pause();
        return;
      }
      playChartPreview(previewUrl);
    });
    return btn;
  }
  var activeCloneAudio = null;
  // Plays "text" in authorKey's own cloned voice when they've recorded one
  // (works for either the original text or its translation — ElevenLabs'
  // multilingual model can speak the cloned voice in any supported
  // language, so a translated line still comes out sounding like your
  // partner, not a generic voice). Falls back to the plain browser
  // text-to-speech above whenever there's no clone, or the clone call fails.
  // unlockedAudio: an <audio> element whose play() was called synchronously
  // inside a tap handler (see speakButton below), before the clone fetch
  // has even started. iOS WKWebView only allows audio playback that's a
  // direct consequence of a user gesture — the real clone audio can't be
  // ready yet (it's a ~1-2s round trip to synthesize), so by the time
  // fetch() resolves and we'd normally call .play(), iOS no longer
  // considers it gesture-initiated and silently rejects it, which used to
  // make every clone playback fall back to the generic browser voice. Reusing
  // this SAME element (set its .src and play() again once the blob is
  // ready) carries the original gesture's permission forward, so the
  // delayed playback still succeeds.
  function speakAs(text, lang, authorKey, unlockedAudio) {
    if (!text) return;
    // Always the server voice: the writer's recorded voice, or a stock voice
    // until they record one. The phone's own speech voice is only a last
    // resort (it makes no sound inside the iPhone app).
    if (true) {
      try { if (activeCloneAudio && activeCloneAudio !== unlockedAudio) activeCloneAudio.pause(); } catch (e) {}
      var audio = unlockedAudio || new Audio();
      activeCloneAudio = audio;
      fetch(RP + "/api/speak", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: authorKey || "", text: text }),
      })
        .then(function (res) { if (!res.ok) throw new Error("tts_failed"); return res.blob(); })
        .then(function (blob) {
          nrTrack("voice_played");
          var url = URL.createObjectURL(blob);
          // If a newer tap started a different clone playback while this
          // fetch was still in flight, activeCloneAudio has already moved
          // on to that other <audio> element — pausing it back when the
          // newer one started doesn't stop THIS callback from still firing
          // later and calling .play() on its own element regardless, which
          // is what produced two overlapping voice tracks on a quick
          // double-tap. Bail out here instead of playing a superseded request.
          if (audio !== activeCloneAudio) { URL.revokeObjectURL(url); return; }
          audio.addEventListener("ended", function () { URL.revokeObjectURL(url); });
          audio.src = url;
          audio.play().catch(function () { URL.revokeObjectURL(url); speak(text, lang, authorKey); });
        })
        .catch(function () { speak(text, lang, authorKey); });
      return;
    }
    speak(text, lang, authorKey);
  }
  // A partner's newly recorded voice: their 🔊 buttons gently pulse until
  // this phone has played one of them once.
  function voiceHeardKey(k) { return "nearuneVoiceHeard:" + (ROOM || "main") + ":" + k; }
  function voiceIsNew(k) {
    if (!k || k === viewerKey) return false;
    var p = state && state.people && state.people[k];
    if (!(p && p.hasVoice && p.voiceAt)) return false;
    try { return localStorage.getItem(voiceHeardKey(k)) !== p.voiceAt; } catch (e) { return false; }
  }
  function markVoiceHeard(k) {
    var p = state && state.people && state.people[k];
    if (!(p && p.voiceAt)) return;
    try { localStorage.setItem(voiceHeardKey(k), p.voiceAt); } catch (e) {}
  }
  function speakButton(text, lang, label, authorKey) {
    if (!text) return null;
    var isNewVoice = voiceIsNew(authorKey);
    return h("button", {
      class: "speak-btn" + (isNewVoice ? " voice-new" : ""),
      type: "button",
      "aria-label": label,
      title: label,
      onclick: function (e) {
        e.preventDefault();
        e.stopPropagation();
        var unlockedAudio = null;
        {
          // Fire a play() attempt synchronously, right in the tap handler,
          // on an element with no audio loaded yet — this is purely to
          // register the gesture with iOS; there's nothing to actually
          // hear yet, and the attempt is expected to do nothing or reject.
          unlockedAudio = new Audio();
          try {
            var p = unlockedAudio.play();
            if (p && p.catch) p.catch(function () {});
          } catch (err) {}
        }
        if (isNewVoice) { markVoiceHeard(authorKey); try { e.currentTarget.classList.remove("voice-new"); } catch (x) {} setTimeout(safeRerender, 1500); }
        speakAs(text, lang, authorKey, unlockedAudio);
      },
    }, [document.createTextNode("🔊")]);
  }

  // Answers and replies in a room where both people share a language get no
  // translation line, so no 🔊 either. listenBlock gives them one: it plays
  // the writer's own recorded voice, or the phone's built-in voice until
  // they record one.
  function listenBlock(text, lang, authorKey) {
    if (!text) return null;
    var hasClone = !!authorKey && personHasVoice(authorKey);
    var label = hasClone
      ? (authorKey === viewerKey ? t("Listen in your voice") : tTemplate("Listen in {name}'s voice", { name: personName(authorKey) }))
      : t("Listen");
    // Just the speaker icon; the words stay as its accessible label.
    var btn = speakButton(text, lang || "en", label, authorKey);
    if (!btn) return null;
    return h("div", { class: "listen-inline" }, [btn]);
  }
  function translateBlock(text, target, alt, authorKey, listenSameLang) {
    // Every spot that gets a 🔊 on its translation line in a two-language
    // room gets the same 🔊 in a one-language room (pass false to opt out).
    if (listenSameLang === undefined) listenSameLang = true;
    if (!text || !target || target === alt) {
      var lb = listenSameLang ? listenBlock(text, alt || target || "en", authorKey) : null;
      return lb || h("div", { class: "translate-inline", hidden: "true" });
    }
    var key = target + "|" + (alt || "") + "::" + text;
    scheduleTranslate(text, target, alt);
    var val = translationCache[key];
    var wrap = h("div", { class: "translate-inline" });
    if (val === undefined) {
      wrap.appendChild(document.createTextNode("Translating…"));
    } else if (!val) {
      var lb2 = listenSameLang ? listenBlock(text, alt || target || "en", authorKey) : null;
      if (lb2) return lb2;
      wrap.setAttribute("hidden", "true");
    } else {
      var row = h("div", { class: "translate-inline-row" });
      // Hear it spoken in the original writer's language first — the point
      // isn't just comprehension, it's actually hearing your partner's
      // language — then an optional button to hear the translation spoken
      // back in the reader's own language. Both go through authorKey's own
      // cloned voice when they have one recorded.
      var origBtn = speakButton(text, alt, t("Hear in original language"), authorKey);
      if (origBtn) row.appendChild(origBtn);
      row.appendChild(h("span", { text: val }));
      var ownBtn = speakButton(val, target, t("Hear in your language"), authorKey);
      if (ownBtn) row.appendChild(ownBtn);
      wrap.appendChild(row);
    }
    return wrap;
  }

  // UI-copy translation: every static label/button/note in the app is
  // authored in English. Rather than switching each screen to just one
  // language, both languages show together everywhere — the same
  // convention the app already uses for exchanged answers/comments — so
  // either person always sees the same page. t() is for inline copy
  // (buttons, short labels, composed messages): returns "English
  // (Translated)" once a translation comes back, or just the English
  // original while pending or if both people are English speakers.
  // uiTranslateBlock() is for paragraph-level copy (the daily question,
  // longer notes): returns a separate translated line, styled exactly like
  // the rest of the app's dual-language display.
  function otherUiLang() {
    // Before this viewer has signed up (setup / join screens), show the
    // phone's language alongside English so they can read the setup.
    var meP = viewerKey && state && state.people && state.people[viewerKey];
    if (!(meP && meP.language) && (ROOM || !viewerKey)) {
      var pc = phoneLanguageCode();
      if (pc && pc !== "en") return pc;
    }
    // Only one extra language can show alongside English on a given device,
    // so when the two people picked two different non-English languages,
    // this device shows whichever one the CURRENT viewer actually reads —
    // not always mark's, which was the old (wrong) behavior: e.g. mark set
    // to Hindi and nikita set to Farsi used to show every device English +
    // Hindi, leaving nikita reading UI copy in a language she doesn't speak.
    if (viewerKey) {
      var mine = langCodeFor(viewerKey);
      if (mine !== "en") return mine;
    }
    var mLang = langCodeFor("mark"), nLang = langCodeFor("nikita");
    if (mLang !== "en") return mLang;
    if (nLang !== "en") return nLang;
    return null;
  }
  // Nov 26 (Mark): buttons, labels and notes show in the viewer's OWN
  // language only. Both languages stay on what carries meaning: the daily
  // question and vote choices, answers and comments, Never Have I Ever, and
  // Local feel content (those use translateBlock/uiTranslateBlock or tBi).
  function myUiLang() {
    var meP = viewerKey && state && state.people && state.people[viewerKey];
    if (!(meP && meP.language)) {
      var pc = phoneLanguageCode();
      return pc && pc !== "en" ? pc : null;
    }
    var mine = langCodeFor(viewerKey);
    return mine !== "en" ? mine : null;
  }
  // Settings > Buttons and labels: "own" (default), "en" or "both".
  function myUiMode() {
    var meP = viewerKey && state && state.people && state.people[viewerKey];
    return meP && meP.uiLang ? meP.uiLang : "own";
  }
  // App wording in Portuguese: European Portuguese for people in Portugal.
  function uiVariant(code) {
    if (code !== "pt") return code;
    try {
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "";
      if (/^(Europe\/Lisbon|Atlantic\/Madeira|Atlantic\/Azores)$/.test(tz)) return "pt-PT";
      var list = navigator.languages || [navigator.language || ""];
      for (var i = 0; i < list.length; i++) if (/^pt-pt$/i.test(String(list[i]))) return "pt-PT";
      var meP = viewerKey && state && state.people && state.people[viewerKey];
      if (meP && /Portugal$/i.test(String(meP.location || ""))) return "pt-PT";
    } catch (e) {}
    return code;
  }
  function t(text) {
    if (!text) return text;
    var lang = uiVariant(myUiLang());
    if (!lang) return text;
    var mode = myUiMode();
    if (mode === "en") return text;
    var key = lang + "|en::" + text;
    scheduleTranslate(text, lang, "en", true);
    var val = translationCache[key];
    if (mode === "both") return val && val !== text ? val + " (" + text + ")" : text;
    return val || text;
  }
  // Two-language version (English plus the other language), for content.
  function tBi(text) {
    if (!text) return text;
    var lang = otherUiLang();
    if (!lang) return text;
    var key = lang + "|en::" + text;
    scheduleTranslate(text, lang, "en");
    var val = translationCache[key];
    return val ? text + " (" + val + ")" : text;
  }
  function uiTranslateBlock(text, authorKey) {
    // The daily question and Never Have I Ever line read in the partner's
    // voice: a 🔊 shows even when both people share a language (the phone's
    // voice until the partner records one).
    // Questions are Nearune's own wording: same translator (and same saved
    // translation) as the invite form, so they read the same before and after joining.
    var ql = uiVariant(otherUiLang());
    if (ql) uiTrKeys[ql + "|en::" + text] = true;
    return translateBlock(text, ql, "en", authorKey, !!authorKey);
  }
  function tTemplate(template, vars) {
    // Translation services translate the WORDS inside {name}-style tokens
    // too (e.g. "{total}" comes back as "{कुल}", since "total" itself gets
    // translated) — so the named token is swapped for a bare digit before
    // translating, which survives round-trip intact, and vars are
    // substituted back in afterward by that same index.
    var keys = Object.keys(vars || {});
    var indexed = template;
    keys.forEach(function (k, i) { indexed = indexed.split("{" + k + "}").join("{" + i + "}"); });
    var translated = t(indexed);
    keys.forEach(function (k, i) { translated = translated.split("{" + i + "}").join(String(vars[k])); });
    return translated;
  }

  var PUZZLE_LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  function puzzleUnlockedCount() {
    setPuzzleSize();
    // The server computes this authoritatively (same streak-speed-up rules,
    // see util.ts puzzleUnlockedCount) so both devices always agree — this
    // local math only covers state the server hasn't returned yet.
    if (typeof state.puzzleUnlocked === "number") return state.puzzleUnlocked;
    if (state.puzzleSolved) return PUZZLE_TOTAL;
    if (!state.puzzleRoundStartDate) return 0;
    var start = state.puzzleRoundStartDate;
    var unlocked = 0;
    Object.keys(state.answers).forEach(function (k) {
      if (k >= start && isComplete(k)) unlocked += piecesForStreakLength(streakLengthAt(k));
    });
    unlocked += (state.puzzleBonusCredits || 0);
    return Math.min(Math.max(unlocked, 0), PUZZLE_TOTAL);
  }

  function readAndCompressImage(file, maxDim, quality, callback) {
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var hgt = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = hgt;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, hgt);
        callback(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Best-effort EXIF GPS read → reverse-geocoded place name (silently no-ops if absent).
  function exifString(view, offset, length) {
    var s = "";
    for (var i = 0; i < length; i++) s += String.fromCharCode(view.getUint8(offset + i));
    return s;
  }
  function readGPSFromJPEG(file, callback) {
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var view = new DataView(e.target.result);
        if (view.getUint16(0, false) !== 0xffd8) { callback(null); return; }
        var offset = 2;
        while (offset < view.byteLength - 1) {
          if (view.getUint8(offset) !== 0xff) break;
          var marker = view.getUint8(offset + 1);
          if (marker === 0xe1) {
            var exifOffset = offset + 4;
            if (exifString(view, exifOffset, 4) !== "Exif") { callback(null); return; }
            var tiffOffset = exifOffset + 6;
            var little = view.getUint16(tiffOffset, false) === 0x4949;
            var firstIFDOffset = view.getUint32(tiffOffset + 4, little);
            var ifd0 = tiffOffset + firstIFDOffset;
            var gpsIFDOffset = null;
            var numEntries = view.getUint16(ifd0, little);
            for (var i = 0; i < numEntries; i++) {
              var entryOffset = ifd0 + 2 + i * 12;
              if (view.getUint16(entryOffset, little) === 0x8825) {
                gpsIFDOffset = tiffOffset + view.getUint32(entryOffset + 8, little);
                break;
              }
            }
            if (!gpsIFDOffset) { callback(null); return; }
            var gps = {};
            var gpsEntries = view.getUint16(gpsIFDOffset, little);
            for (var j = 0; j < gpsEntries; j++) {
              var gOffset = gpsIFDOffset + 2 + j * 12;
              var gTag = view.getUint16(gOffset, little);
              if (gTag === 1) gps.latRef = String.fromCharCode(view.getUint8(gOffset + 8));
              else if (gTag === 3) gps.lonRef = String.fromCharCode(view.getUint8(gOffset + 8));
              else if (gTag === 2 || gTag === 4) {
                var dataOffset = tiffOffset + view.getUint32(gOffset + 8, little);
                var vals = [];
                for (var k = 0; k < 3; k++) {
                  var num = view.getUint32(dataOffset + k * 8, little);
                  var den = view.getUint32(dataOffset + k * 8 + 4, little);
                  vals.push(den ? num / den : 0);
                }
                var deg = vals[0] + vals[1] / 60 + vals[2] / 3600;
                if (gTag === 2) gps.lat = deg; else gps.lon = deg;
              }
            }
            if (typeof gps.lat === "number" && typeof gps.lon === "number") {
              callback({
                lat: gps.latRef === "S" ? -gps.lat : gps.lat,
                lon: gps.lonRef === "W" ? -gps.lon : gps.lon
              });
            } else {
              callback(null);
            }
            return;
          } else if (marker === 0xd8 || marker === 0xd9) {
            offset += 2;
          } else {
            offset += 2 + view.getUint16(offset + 2, false);
          }
        }
        callback(null);
      } catch (err) {
        callback(null);
      }
    };
    reader.onerror = function () { callback(null); };
    reader.readAsArrayBuffer(file.slice(0, 131072)); // EXIF lives near the start of the file
  }
  function lookupPlaceName(lat, lon, callback) {
    fetch(RP + "/api/geocode?lat=" + lat + "&lon=" + lon)
      .then(function (res) { if (!res.ok) throw new Error("bad status"); return res.json(); })
      .then(function (data) { callback((data && data.place) || ""); })
      .catch(function () { callback(""); });
  }

  function puzzleImgSrc() {
    if (!state.puzzleCurrentId) return null;
    return RP + "/api/puzzle-image?id=" + encodeURIComponent(state.puzzleCurrentId);
  }
  function puzzleQueueRemaining() {
    return (state.puzzleQueue ? state.puzzleQueue.length : 0);
  }

  // Jigsaw-shaped pieces (Mark, Nov 30). The picture is drawn as an SVG of
  // real puzzle pieces: every inside edge has a knob that sticks out of one
  // piece and into its neighbor, so the pieces fit together exactly. Which
  // way each knob points is fixed, so a room's puzzle always looks the same.
  var puzzleSvgSeq = 0;
  function jigsawPaths(cols, rows, size) {
    var w = size / cols, hh = size / rows, K = Math.min(w, hh);
    function sign(a, b, c) { var x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return (x - Math.floor(x)) < 0.5 ? 1 : -1; }
    function f(n) { return Math.round(n * 10) / 10; }
    // One edge from (x0,y0) to (x1,y1); out = +1 knob sticks out of this
    // piece, -1 knob comes in, 0 flat (the frame).
    function edge(x0, y0, x1, y1, out) {
      if (!out) return " L" + f(x1) + " " + f(y1);
      var L = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
      var dx = (x1 - x0) / L, dy = (y1 - y0) / L, nx = dy, ny = -dx;
      function p(t, u) { var a = L / 2 + (t - 0.5) * K, b = u * K * out; return f(x0 + dx * a + nx * b) + " " + f(y0 + dy * a + ny * b); }
      return " L" + p(0.37, 0) +
        " C" + p(0.42, 0) + " " + p(0.40, 0.12) + " " + p(0.36, 0.17) +
        " C" + p(0.30, 0.26) + " " + p(0.40, 0.34) + " " + p(0.50, 0.34) +
        " C" + p(0.60, 0.34) + " " + p(0.70, 0.26) + " " + p(0.64, 0.17) +
        " C" + p(0.60, 0.12) + " " + p(0.58, 0) + " " + p(0.63, 0) +
        " L" + f(x1) + " " + f(y1);
    }
    var out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var x0 = c * w, y0 = r * hh, x1 = x0 + w, y1 = y0 + hh;
      // Horizontal edge below row r at column c: +1 = knob points down.
      // Vertical edge right of column c at row r: +1 = knob points right.
      var top = r > 0 ? -sign(r - 1, c, 1) : 0;
      var right = c < cols - 1 ? sign(r, c, 2) : 0;
      var bottom = r < rows - 1 ? sign(r, c, 1) : 0;
      var left = c > 0 ? -sign(r, c - 1, 2) : 0;
      out.push({
        d: "M" + f(x0) + " " + f(y0) + edge(x0, y0, x1, y0, top) + edge(x1, y0, x1, y1, right) + edge(x1, y1, x0, y1, bottom) + edge(x0, y1, x0, y0, left) + " Z",
        cx: x0 + w / 2, cy: y0 + hh / 2
      });
    }
    return out;
  }
  function puzzleGrid(imgSrc) {
    var unlocked = puzzleUnlockedCount();
    var S = 500, pieces = jigsawPaths(PUZZLE_COLS, PUZZLE_ROWS, S), id = "pz" + (++puzzleSvgSeq);
    var esc = function (x) { return String(x).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); };
    var defs = "", body = "", lines = "";
    var lock = 26;
    for (var i = 0; i < PUZZLE_TOTAL; i++) {
      var pc = pieces[i], open = PUZZLE_ORDER.indexOf(i) < unlocked;
      if (open) {
        defs += '<clipPath id="' + id + "c" + i + '"><path d="' + pc.d + '"/></clipPath>';
        body += '<image href="' + esc(imgSrc) + '" x="0" y="0" width="' + S + '" height="' + S + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + "c" + i + ')"/>';
      } else {
        body += '<path d="' + pc.d + '" style="fill:var(--surface-2)"/>' +
          '<g transform="translate(' + (pc.cx - lock / 2) + " " + (pc.cy - lock / 2) + ") scale(" + (lock / 24) + ')" style="color:var(--ink-soft);opacity:0.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></g>';
      }
      lines += '<path d="' + pc.d + '"/>';
    }
    var svg = '<svg viewBox="0 0 ' + S + " " + S + '" preserveAspectRatio="none" aria-hidden="true"><defs>' + defs + "</defs>" + body +
      '<g fill="none" stroke="rgba(0,0,0,0.16)" stroke-width="3.2" stroke-linejoin="round">' + lines + "</g>" +
      '<g fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="1.4" stroke-linejoin="round">' + lines + "</g></svg>";
    return h("div", { class: "puzzle-grid puzzle-jigsaw", html: svg });
  }

  function puzzleZoomableGrid(imgSrc) {
    var wrap = h("div", { class: "puzzle-grid-wrap zoomable" });
    wrap.appendChild(puzzleGrid(imgSrc));
    return wrap;
  }

  var puzzleGuessDraft = "";
  var puzzleBatchItems = []; // { file, answer, question, thumb }
  var puzzleFileInputEl = null; // one persistent picker so a re-render while the photo sheet is open can't orphan it
  var puzzleBatchRender = null; // redraws whichever batch form is currently on screen

  function puzzleAdvance() {
    fetch(RP + "/api/puzzle-advance", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ who: viewerKey })
    })
      .then(function (res) { return res.json(); })
      .then(function (next) { state = next; online = true; renderApp(); })
      .catch(function () { online = false; renderApp(); });
  }

  function puzzleBatchForm() {
    var wrap = h("div", { class: "puzzle-setup" });

    var fileInput = puzzleFileInputEl || (puzzleFileInputEl = document.createElement("input"));
    fileInput.type = "file"; fileInput.accept = "image/*"; fileInput.multiple = true; fileInput.style.display = "none";
    var chooseBtn = h("button", { class: "puzzle-choose-btn", text: t("Choose up to 10 photos") });
    chooseBtn.addEventListener("click", function () { fileInput.click(); });

    var list = h("div", { class: "puzzle-batch-list" });
    var submitBtn = h("button", { class: "puzzle-upload-btn", text: t("Load pictures") });

    var needNote = h("p", { class: "puzzle-guess-note", text: t("Add a question and an answer for every photo to continue.") });
    function batchComplete() {
      if (!puzzleBatchItems.length) return false;
      for (var bi = 0; bi < puzzleBatchItems.length; bi++) {
        var it0 = puzzleBatchItems[bi];
        if (!String(it0.question || "").trim() || !String(it0.answer || "").trim()) return false;
      }
      return true;
    }
    function refreshSubmit() {
      var ok = batchComplete();
      submitBtn.disabled = !ok;
      needNote.style.display = (puzzleBatchItems.length && !ok) ? "" : "none";
    }
    function renderList() {
      list.innerHTML = "";
      puzzleBatchItems.forEach(function (item, i) {
        var row = h("div", { class: "puzzle-batch-row" });
        var head = h("div", { class: "puzzle-batch-head" });
        if (!item.thumb) { try { item.thumb = URL.createObjectURL(item.file); } catch (e) { item.thumb = ""; } }
        if (item.thumb) {
          var th = document.createElement("img");
          th.className = "puzzle-batch-thumb"; th.alt = ""; th.src = item.thumb;
          th.addEventListener("error", function () { th.style.display = "none"; });
          head.appendChild(th);
        }
        head.appendChild(h("span", { class: "puzzle-batch-name", text: item.file.name }));
        var rm = h("button", { class: "puzzle-batch-remove", text: "✕" });
        rm.addEventListener("click", function () { puzzleBatchItems.splice(i, 1); renderList(); refreshSubmit(); });
        head.appendChild(rm);
        row.appendChild(head);
        var q = document.createElement("input");
        q.type = "text"; q.maxLength = 120; q.placeholder = t("Question (required) — e.g. Where is this?");
        q.value = item.question || "";
        q.addEventListener("input", function () { item.question = q.value; refreshSubmit(); });
        row.appendChild(q);
        var ans = document.createElement("input");
        ans.type = "text"; ans.maxLength = 120; ans.placeholder = t("Answer (required)");
        ans.value = item.answer;
        ans.addEventListener("input", function () { item.answer = ans.value; refreshSubmit(); });
        row.appendChild(ans);
        list.appendChild(row);
      });
    }

    puzzleBatchRender = function () { renderList(); refreshSubmit(); };
    fileInput.onchange = function () {
      var room = 10 - puzzleBatchItems.length;
      var files = Array.prototype.slice.call(fileInput.files || [], 0, room);
      files.forEach(function (f) {
        var item = { file: f, answer: "", question: "" };
        puzzleBatchItems.push(item);
        readGPSFromJPEG(f, function (coords) {
          if (!coords) {
            // No GPS in the photo: ask the server to recognise the place.
            readAndCompressImage(f, 700, 0.7, function (small) {
              fetch(RP + "/api/puzzle-place", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dataUrl: small }) })
                .then(function (r) { return r.json(); })
                .then(function (b) { if (b && b.place && !item.answer.trim()) { item.answer = b.place; if (puzzleBatchRender) puzzleBatchRender(); } })
                .catch(function () {});
            });
            return;
          }
          lookupPlaceName(coords.lat, coords.lon, function (place) {
            if (place && !item.answer) {
              item.answer = place;
              if (puzzleBatchRender) puzzleBatchRender();
            }
          });
        });
      });
      fileInput.value = "";
      // Full re-render (the form may have been rebuilt while the photo sheet
      // was open), then bring the new question/answer boxes into view — on a
      // phone the form sits low on the page and they were easy to miss.
      renderApp();
      setTimeout(function () {
        var firstRow = document.querySelector(".puzzle-batch-row");
        if (firstRow && firstRow.scrollIntoView) firstRow.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 150);
    };

    refreshSubmit();
    submitBtn.addEventListener("click", function () {
      if (!batchComplete()) { refreshSubmit(); return; }
      submitBtn.disabled = true;
      submitBtn.textContent = "Loading…";
      Promise.all(puzzleBatchItems.map(function (it) {
        return new Promise(function (resolve) {
          readAndCompressImage(it.file, 900, 0.82, function (dataUrl) { resolve({ dataUrl: dataUrl, answer: it.answer.trim(), question: (it.question || "").trim() }); });
        });
      })).then(function (items) {
        return fetch(RP + "/api/puzzle-batch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ who: viewerKey, items: items })
        });
      }).then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); })
        .then(function (result) {
          online = true;
          if (result.ok && !(result.body && result.body.error)) nrTrack("puzzle_uploaded");
          if (!result.ok || result.body.error) {
            // The upload itself worked — the server just refused to swap in
            // a new puzzle while the current one is still unsolved. Surface
            // that clearly instead of silently corrupting local state with
            // the error body (what used to happen here).
            submitBtn.disabled = false;
            submitBtn.textContent = t("Load pictures");
            var msg = result.body && result.body.error === "in_progress"
              ? t("There's already a puzzle in progress — solve it (or ask your partner to) before loading a new one.")
              : (result.body && result.body.error === "inappropriate"
                ? blockedMsg(result.body, "puzzle")
                : (result.body && result.body.error === "moderation_unavailable"
                  ? t("Couldn't check those pictures right now — please try again in a minute.")
                  : t("Couldn't load those pictures — try again.")));
            setActiveTab("puzzle", msg);
            return;
          }
          state = result.body;
          var count = (state.puzzleQueue ? state.puzzleQueue.length : 0) + (state.puzzleCurrentId ? 1 : 0);
          puzzleBatchItems = [];
          var loadedTemplate = count === 1 ? "Loaded {count} photo — first one's up now." : "Loaded {count} photos — first one's up now.";
          setActiveTab("puzzle", tTemplate(loadedTemplate, { count: count }));
        })
        .catch(function () {
          online = false;
          submitBtn.disabled = false;
          submitBtn.textContent = t("Load pictures");
          renderApp();
        });
    });

    renderList();
    wrap.appendChild(chooseBtn);
    wrap.appendChild(fileInput);
    wrap.appendChild(list);
    wrap.appendChild(needNote);
    wrap.appendChild(submitBtn);
    return wrap;
  }

  function puzzleLockedNote() {
    var remaining = 1 + puzzleQueueRemaining();
    var total = state.puzzleQueueTotal || remaining;
    var loaderName = state.puzzleQueueBy ? personName(state.puzzleQueueBy) : "";
    var wrap = h("div", { class: "puzzle-locked" });
    var lockedMsg = loaderName
      ? tTemplate("{name} loaded {total} pictures — {remaining} left in this batch.", { name: loaderName, total: total, remaining: remaining })
      : tTemplate("{total} pictures — {remaining} left in this batch.", { total: total, remaining: remaining });
    wrap.appendChild(h("p", { class: "puzzle-guess-note", text: lockedMsg }));
    var btn = h("button", { class: "puzzle-upload-btn", text: t("Choose photos") });
    btn.disabled = true;
    wrap.appendChild(btn);
    return wrap;
  }

  // Setter-only: fix the current picture's question/answer (the answer is
  // secret server-side, so it has to be typed again).
  var puzzleEditOpen = false, puzzleEditQ = "", puzzleEditA = "", puzzleEditMsg = "", puzzleEditBusy = false;
  function puzzleEditBlock() {
    var box = h("div", { class: "puzzle-setup", style: "margin-top: 10px;" });
    if (!puzzleEditOpen) {
      var open = h("button", { type: "button", class: "switch-link", style: "background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; font: inherit; color: inherit;", text: t("Edit question and answer") });
      open.addEventListener("click", function () { puzzleEditOpen = true; puzzleEditQ = state.puzzleQuestion || ""; puzzleEditA = ""; puzzleEditMsg = ""; renderApp(); });
      if (puzzleEditMsg) box.appendChild(h("p", { class: "puzzle-guess-note", text: puzzleEditMsg }));
      box.appendChild(open);
      return box;
    }
    var qi = document.createElement("input");
    qi.type = "text"; qi.maxLength = 120; qi.placeholder = t("Question (required)"); qi.value = puzzleEditQ;
    qi.addEventListener("input", function () { puzzleEditQ = qi.value; });
    var ai = document.createElement("input");
    ai.type = "text"; ai.maxLength = 120; ai.placeholder = t("Answer (required) — type it again"); ai.value = puzzleEditA;
    ai.addEventListener("input", function () { puzzleEditA = ai.value; });
    var save = h("button", { class: "puzzle-upload-btn", text: puzzleEditBusy ? t("Saving…") : t("Save") });
    save.disabled = puzzleEditBusy;
    save.addEventListener("click", function () {
      var q = puzzleEditQ.trim(), a = puzzleEditA.trim();
      if (!q || !a) { puzzleEditMsg = t("Add a question and an answer."); renderApp(); return; }
      puzzleEditBusy = true; puzzleEditMsg = ""; renderApp();
      fetch(RP + "/api/puzzle-edit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, question: q, answer: a }) })
        .then(function (res) { return res.json().then(function (b) { return { ok: res.ok, body: b }; }); })
        .then(function (r) {
          puzzleEditBusy = false;
          if (!r.ok || (r.body && r.body.error)) {
            var er = r.body && r.body.error;
            puzzleEditMsg = er === "inappropriate" ? t("That question or answer can't be used here. Please change it.")
              : er === "already_solved" ? t("This puzzle is already solved.")
              : t("Couldn't save that — try again.");
            renderApp();
            return;
          }
          state = r.body; puzzleEditOpen = false; puzzleEditMsg = t("Saved."); renderApp();
        })
        .catch(function () { puzzleEditBusy = false; puzzleEditMsg = t("Couldn't save that — try again."); renderApp(); });
    });
    var cancel = h("button", { type: "button", class: "switch-link", style: "background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; font: inherit; color: inherit;", text: t("Cancel") });
    cancel.addEventListener("click", function () { puzzleEditOpen = false; puzzleEditMsg = ""; renderApp(); });
    box.appendChild(qi); box.appendChild(ai);
    if (puzzleEditMsg) box.appendChild(h("p", { class: "puzzle-guess-note", text: puzzleEditMsg }));
    box.appendChild(h("div", { class: "puzzle-setup-row" }, [save, cancel]));
    return box;
  }

  function puzzleGuessBlock() {
    var today = dateKey(new Date());
    var guessedToday = state.puzzleLastGuessDate === today;
    var isSetter = viewerKey === state.puzzleSetBy;
    var wrap = h("div", { class: "puzzle-guess" });
    if (isSetter) {
      var otherName = personName(otherKeyOf(viewerKey));
      if (state.puzzleQuestion) {
        wrap.appendChild(h("p", { class: "puzzle-question", text: state.puzzleQuestion }));
      }
      wrap.appendChild(h("p", { class: "puzzle-guess-note", text: tTemplate("You set this one — waiting for {name} to guess.", { name: otherName }) }));
      if (!state.puzzleSolved) wrap.appendChild(puzzleEditBlock());
      return wrap;
    }
    if (guessedToday) {
      var msg = state.puzzleLastGuessCorrect
        ? t("🎉 You got it!")
        : tTemplate("Today's guess: “{guess}” — not quite. Try again tomorrow.", { guess: state.puzzleLastGuessText });
      wrap.appendChild(h("p", { class: "puzzle-guess-note", text: msg }));
      if (!state.puzzleLastGuessCorrect && state.puzzleLastGuessText && state.puzzleLastGuessBy) {
        wrap.appendChild(translateBlock(state.puzzleLastGuessText, langCodeFor(otherKeyOf(state.puzzleLastGuessBy)), langCodeFor(state.puzzleLastGuessBy), state.puzzleLastGuessBy, true));
      }
      return wrap;
    }
    if (state.puzzleQuestion && state.puzzleSetBy) {
      wrap.appendChild(h("p", { class: "puzzle-question", text: state.puzzleQuestion }));
      wrap.appendChild(translateBlock(state.puzzleQuestion, langCodeFor(viewerKey), langCodeFor(state.puzzleSetBy), state.puzzleSetBy, true));
    }
    var input = document.createElement("input");
    input.type = "text"; input.maxLength = 120;
    input.placeholder = state.puzzleQuestion ? t("Your answer…") : t("Guess where (or what) this is…");
    input.value = puzzleGuessDraft;
    input.addEventListener("input", function () { puzzleGuessDraft = input.value; });
    var btn = h("button", { class: "puzzle-guess-btn", text: t("Guess") });
    function submitGuess() {
      var text = puzzleGuessDraft.trim();
      if (!text) return;
      btn.disabled = true;
      fetch(RP + "/api/puzzle-guess", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: viewerKey, text: text })
      })
        .then(function (res) {
          if (!res.ok) throw new Error("rejected");
          return res.json();
        })
        .then(function (next) { state = next; online = true; puzzleGuessDraft = ""; renderApp(); })
        .catch(function () { btn.disabled = false; renderApp(); });
    }
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitGuess(); } });
    btn.addEventListener("click", submitGuess);
    wrap.appendChild(h("div", { class: "puzzle-guess-row" }, [input, btn]));
    return wrap;
  }

  // Never Have I Ever: both partners secretly answer the same phrase —
  // grin = never have I, shot = I have — and the answers are revealed once
  // both are in. The server (nhie-vote / nhie-next) owns the phrase and the
  // votes; the other person's answer is withheld until both have voted.
  var nhieMyChoice = {};
  var nhieBusy = false;
  var nhieStarted = false;
  // Never Have I Ever how-to clip: the full ~1 minute video, served from our
  // own server (/nhie-howto.mp4). The app re-renders (and wipes) its whole
  // page every few seconds, which would restart an inline video, so the
  // player lives in a full-screen overlay attached to the page body instead,
  // outside what gets re-rendered.
  function nhieOpenClip() {
    if (document.getElementById("nhie-clip-modal")) return;
    var ov = document.createElement("div");
    ov.id = "nhie-clip-modal";
    ov.style.cssText = "position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 9999; background: rgba(0,0,0,0.88); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; gap: 16px;";
    var vid = document.createElement("video");
    vid.src = "/nhie-howto.mp4";
    vid.controls = false; vid.autoplay = true; vid.playsInline = true;
    vid.className = "zoomable";
    vid.setAttribute("playsinline", ""); vid.setAttribute("webkit-playsinline", "");
    vid.style.cssText = "max-width: 100%; max-height: 78vh; border-radius: 12px; background: #000;";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = t("Close");
    closeBtn.style.cssText = "border: 0; border-radius: 999px; padding: 12px 28px; font: inherit; font-weight: 700; background: #fff; color: #2B211B; cursor: pointer;";
    function shut() {
      try { vid.pause(); vid.removeAttribute("src"); vid.load(); } catch (e) {}
      if (ov.parentNode) ov.parentNode.removeChild(ov);
    }
    closeBtn.addEventListener("click", shut);
    ov.addEventListener("click", function (ev) { if (ev.target === ov) shut(); });
    // Custom controls (not the browser's own) so a two-finger pinch anywhere
    // on the video is never swallowed by the native player.
    var bar = document.createElement("div");
    bar.style.cssText = "display: flex; align-items: center; gap: 10px; width: 100%; max-width: 560px; color: #fff;";
    function barBtn(label) {
      var bb = document.createElement("button");
      bb.type = "button"; bb.textContent = label;
      bb.style.cssText = "border: 0; border-radius: 999px; min-width: 40px; height: 40px; padding: 0 12px; font: inherit; font-weight: 700; background: rgba(255,255,255,0.18); color: #fff; cursor: pointer;";
      return bb;
    }
    var pp = barBtn("\u275A\u275A");
    var seek = document.createElement("input");
    seek.type = "range"; seek.min = "0"; seek.max = "1000"; seek.value = "0"; seek.style.cssText = "flex: 1; min-width: 0;";
    var tm = document.createElement("span");
    tm.style.cssText = "font-size: 13px; min-width: 82px; text-align: right;";
    var mu = barBtn("\uD83D\uDD0A");
    var seeking = false;
    function fmt(x) { x = Math.max(0, Math.floor(x || 0)); return Math.floor(x / 60) + ":" + ("0" + (x % 60)).slice(-2); }
    function sync() {
      pp.textContent = vid.paused ? "\u25B6" : "\u275A\u275A";
      if (vid.duration && !seeking) seek.value = String(Math.round(vid.currentTime / vid.duration * 1000));
      tm.textContent = fmt(vid.currentTime) + " / " + fmt(vid.duration);
      mu.textContent = vid.muted ? "\uD83D\uDD07" : "\uD83D\uDD0A";
    }
    function toggle() { try { if (vid.paused) { var q = vid.play(); if (q && q.catch) q.catch(function () {}); } else { vid.pause(); } } catch (e) {} }
    ["timeupdate", "play", "pause", "loadedmetadata", "ended", "volumechange"].forEach(function (n) { vid.addEventListener(n, sync); });
    pp.addEventListener("click", toggle);
    vid.addEventListener("click", toggle);
    mu.addEventListener("click", function () { vid.muted = !vid.muted; });
    seek.addEventListener("input", function () { seeking = true; if (vid.duration) vid.currentTime = Number(seek.value) / 1000 * vid.duration; });
    seek.addEventListener("change", function () { seeking = false; });
    bar.appendChild(pp); bar.appendChild(seek); bar.appendChild(tm); bar.appendChild(mu);
    ov.appendChild(vid);
    ov.appendChild(bar);
    ov.appendChild(closeBtn);
    document.body.appendChild(ov);
    sync();
    try { var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
  }
  function nhieVideo() {
    var btn = h("button", { type: "button", "aria-label": "Play the funny version", style: "position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 12px; cursor: pointer; background: #000 url('https://i.ytimg.com/vi/jqci-XEAbE0/hqdefault.jpg') center / cover no-repeat; padding: 0;" }, [
      h("span", { text: "\u25B6", style: "position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 64px; height: 64px; border-radius: 50%; background: rgba(0,0,0,0.65); color: #fff; font-size: 28px; line-height: 64px; text-align: center;" })
    ]);
    btn.addEventListener("click", nhieOpenClip);
    return btn;
  }

  var nhieDrafts = {};
  var nhiePastOpen = false;
  function nhieCommentsBlock(round) {
    var n = state.nhie || {};
    var wrap = h("div", { class: "comments" });
    var list = (n.comments && n.comments[String(round)]) || [];
    list.forEach(function (c) {
      if (c.who !== viewerKey && isBlocked()) return;
      var person = PEOPLE[c.who] ? { name: personName(c.who), color: PEOPLE[c.who].color } : { name: t("Someone"), color: "var(--ink-soft)" };
      var cDiv = h("div", { class: "comment" }, [
        h("span", { class: "comment-name", style: "color:" + person.color, text: person.name + ":" }),
        h("span", { text: c.text })
      ]);
      cDiv.appendChild(translateBlock(c.text, langCodeFor(otherKeyOf(c.who)), langCodeFor(c.who), c.who, true));
      if (c.who !== viewerKey) cDiv.appendChild(reportLink("comment"));
      wrap.appendChild(cDiv);
    });
    if (viewerKey) {
      var key = String(round);
      var form = h("div", { class: "comment-form" });
      var input = document.createElement("input");
      input.type = "text"; input.maxLength = 200; input.placeholder = t("Add a comment…");
      input.value = nhieDrafts[key] || "";
      input.addEventListener("input", function () { nhieDrafts[key] = input.value; });
      function post() {
        var txt = (nhieDrafts[key] || "").trim();
        if (!txt) return;
        nhieDrafts[key] = "";
        api("/api/nhie-comment", { who: viewerKey, round: round, text: txt })
          .catch(function (e) { nhieDrafts[key] = txt; if (e && e.code === "content_blocked") blockedNotice(); })
          .then(function () { renderApp(); });
      }
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); post(); } });
      var send = h("button", { class: "comment-send", text: t("Reply") });
      send.addEventListener("click", post);
      form.appendChild(input); form.appendChild(send);
      wrap.appendChild(form);
    }
    return wrap;
  }

  function nhiePastRounds() {
    var n = state.nhie || {};
    var past = (n.history || []).slice().reverse();
    var det = h("details", { class: "nhie-howto" });
    if (nhiePastOpen) det.setAttribute("open", "");
    det.addEventListener("toggle", function () { nhiePastOpen = det.open; });
    det.appendChild(h("summary", { text: tTemplate("Past rounds ({n})", { n: past.length }) }));
    if (!past.length) det.appendChild(h("p", { class: "nhie-note", text: t("Finished rounds will show up here, with comments you can add.") }));
    past.forEach(function (r) {
      var row = h("div", { class: "nhie-past-row" });
      row.appendChild(h("p", { class: "nhie-past-title", text: tTemplate("Round {n}", { n: r.round }) + " \u2014 " + r.text }));
      var res = h("div", { class: "nhie-results" });
      ["mark", "nikita"].forEach(function (key) {
        var v = r.votes && r.votes[key];
        res.appendChild(h("div", { class: "nhie-result" }, [
          h("span", { class: "emo", text: v === "have" ? "\uD83E\uDD43" : "\uD83D\uDE01" }),
          h("span", { class: "who", style: "color:" + PEOPLE[key].color, text: personName(key) }),
          h("span", { class: "nhie-note", text: v === "have" ? t("Has done it") : t("Never has") })
        ]));
      });
      row.appendChild(res);
      row.appendChild(nhieCommentsBlock(r.round));
      det.appendChild(row);
    });
    return det;
  }

  function nhieSection() {
    if (isBlocked()) return blockedNote();
    var n = state.nhie;
    if (!n) {
      if (!nhieStarted && viewerKey) {
        nhieStarted = true;
        api("/api/nhie-next", { who: viewerKey, round: 0 }).then(function () { renderApp(); }).catch(function () { nhieStarted = false; });
      }
      return h("div", { class: "puzzle-card" }, [h("p", { class: "puzzle-explain", text: t("Loading your first one...") })]);
    }
    var other = viewerKey ? otherKeyOf(viewerKey) : null;
    var voted = n.voted || {};
    var votes = n.votes || {};
    var revealed = !!(votes.mark && votes.nikita);
    var myVoted = viewerKey ? (voted[viewerKey] || !!nhieMyChoice[n.round]) : false;

    var card = h("div", { class: "puzzle-card" }, [
      h("div", { class: "puzzle-head" }, [
        h("p", { class: "puzzle-title", text: t("Never Have I Ever") }),
        h("span", { class: "puzzle-progress", text: tTemplate("Round {n}", { n: n.round }) })
      ]),
      h("p", { class: "nhie-phrase", text: n.text }),
      uiTranslateBlock(n.text, viewerKey ? otherKeyOf(viewerKey) : null)
    ]);

    if (!revealed) {
      if (!viewerKey) {
        card.appendChild(h("p", { class: "nhie-note", text: t("Pick who you are at the bottom of the page to play.") }));
      } else if (!myVoted) {
        var neverBtn = h("button", { class: "nhie-choice" }, [h("span", { class: "emo", text: "\uD83D\uDE01" }), h("span", { class: "lbl", text: t("Never have I!") })]);
        var haveBtn = h("button", { class: "nhie-choice" }, [h("span", { class: "emo", text: "\uD83E\uDD43" }), h("span", { class: "lbl", text: t("I have - take a shot") })]);
        function cast(choice) {
          if (nhieBusy) return;
          nhieBusy = true;
          nhieMyChoice[n.round] = choice;
          try { localStorage.setItem("nearuneNhie:" + ROOM + ":" + viewerKey + ":" + n.round, choice); } catch (e) {}
          api("/api/nhie-vote", { who: viewerKey, choice: choice, round: n.round })
            .catch(function () { delete nhieMyChoice[n.round]; })
            .then(function () { nhieBusy = false; renderApp(); });
        }
        neverBtn.addEventListener("click", function () { cast("never"); });
        haveBtn.addEventListener("click", function () { cast("have"); });
        card.appendChild(h("div", { class: "nhie-choices" }, [neverBtn, haveBtn]));
        card.appendChild(h("p", { class: "nhie-note", text: t("Answers stay hidden until you both have answered.") }));
      } else {
        var mine = nhieMyChoice[n.round] || n.mine;
        if (!mine) { try { mine = localStorage.getItem("nearuneNhie:" + ROOM + ":" + viewerKey + ":" + n.round) || ""; } catch (e) { mine = ""; } }
        var mineIcon = mine === "have" ? "\uD83E\uDD43 " : mine ? "\uD83D\uDE01 " : "";
        card.appendChild(h("p", { class: "nhie-verdict", text: mineIcon + t("Answered! \u2705") }));
        card.appendChild(h("p", { class: "nhie-note", text: tTemplate("Waiting for {name} to answer...", { name: other ? personName(other) : "your partner" }) }));
        card.appendChild(nhieCommentsBlock(n.round));
      }
    } else {
      var res = h("div", { class: "nhie-results" });
      ["mark", "nikita"].forEach(function (key) {
        var v = votes[key];
        res.appendChild(h("div", { class: "nhie-result" }, [
          h("span", { class: "emo", text: v === "have" ? "\uD83E\uDD43" : "\uD83D\uDE01" }),
          h("span", { class: "who", style: "color:" + PEOPLE[key].color, text: personName(key) }),
          h("span", { class: "nhie-note", text: v === "have" ? t("Has done it") : t("Never has") })
        ]));
      });
      card.appendChild(res);
      var haveCount = (votes.mark === "have" ? 1 : 0) + (votes.nikita === "have" ? 1 : 0);
      var verdict = haveCount === 2 ? t("You both have! Cheers, take a shot together \uD83E\uDD43\uD83E\uDD43")
        : haveCount === 0 ? t("Neither of you has! Big grins all round \uD83D\uDE01\uD83D\uDE01")
        : tTemplate("{name} takes a shot \uD83E\uDD43", { name: personName(votes.mark === "have" ? "mark" : "nikita") });
      card.appendChild(h("p", { class: "nhie-verdict", text: verdict }));
      card.appendChild(nhieCommentsBlock(n.round));
      var nextBtn = h("button", { class: "mini-btn primary", text: t("Next one") });
      nextBtn.addEventListener("click", function () {
        if (nhieBusy || !viewerKey) return;
        nhieBusy = true;
        api("/api/nhie-next", { who: viewerKey, round: n.round })
          .catch(function () {})
          .then(function () { nhieBusy = false; renderApp(); });
      });
      card.appendChild(nextBtn);
    }
    var howto = h("details", { class: "nhie-howto" }, [
      h("summary", { text: t("How to play") }),
      h("ol", {}, [
        h("li", { text: t("You both see the same phrase.") }),
        h("li", { text: t("Tap \uD83D\uDE01 if you have never done it, or \uD83E\uDD43 if you have.") }),
        h("li", { text: t("Answers stay hidden until you both have answered.") }),
        h("li", { text: t("Then you see each other's answers. Whoever has done it takes a sip!") }),
        h("li", { text: t("Tap Next one for a new phrase.") })
      ])
    ]);
    card.appendChild(howto);
    var pastEl = nhiePastRounds();
    if (pastEl) card.appendChild(pastEl);
    card.appendChild(nhieVideo());
    card.appendChild(h("a", { href: "https://www.youtube.com/watch?v=jqci-XEAbE0", target: "_blank", rel: "noopener noreferrer", style: "display: block; text-align: center; font-weight: 700; color: var(--ink); text-decoration: underline;", text: t("Watch the funny version") }));
    card.appendChild(h("p", { class: "nhie-note", text: t("Play responsibly - water or a sip of anything counts too. \uD83D\uDCA7") }));
    return card;
  }

  function puzzleSection() {
    if (isBlocked()) return blockedNote();
    var inBatch = !!state.puzzleCurrentId;
    var unlocked = puzzleUnlockedCount();
    var card = h("div", { class: "puzzle-card" }, [
      h("div", { class: "puzzle-head" }, [
        h("p", { class: "puzzle-title", text: t("Us, one piece at a time") }),
        h("span", { class: "puzzle-progress", text: tTemplate("{n} / {total} pieces", { n: unlocked, total: PUZZLE_TOTAL }) })
      ]),
      h("p", { class: "puzzle-explain", text: t("One of you loads up to 10 pictures, each with a question you both know the answer to. Each day you both answer that day's question, a new piece is revealed — keep the streak going and it speeds up: 2 pieces a day after 5 days running, 3 after 10. Guess the puzzle's answer right and the whole picture is revealed, then the next one begins.") })
    ]);
    if (!inBatch) {
      card.appendChild(puzzleBatchForm());
      if (state.puzzleQueueBy) {
        card.appendChild(h("p", { class: "puzzle-guess-note", text: tTemplate((state.puzzleQueueTotal || 0) === 1 ? "Last loaded by {name} ({total} picture)." : "Last loaded by {name} ({total} pictures).", { name: personName(state.puzzleQueueBy), total: state.puzzleQueueTotal || 0 }) }));
      }
    } else {
      card.appendChild(puzzleZoomableGrid(puzzleImgSrc()));
      var fullyRevealed = !!state.puzzleSolved || unlocked >= PUZZLE_TOTAL;
      if (fullyRevealed) {
        card.appendChild(h("p", { class: "puzzle-done-note", text: tTemplate(state.puzzleSolved ? "Solved — it was “{answer}.” ✧" : "Fully revealed — it was “{answer}.” ✧", { answer: state.puzzleAnswer }) }));
        if (state.puzzleAnswer && state.puzzleSetBy) {
          card.appendChild(translateBlock(state.puzzleAnswer, langCodeFor(otherKeyOf(state.puzzleSetBy)), langCodeFor(state.puzzleSetBy), state.puzzleSetBy, true));
        }
        if (puzzleQueueRemaining() > 0) {
          var nextBtn = h("button", { class: "puzzle-upload-btn", text: t("Next picture →") });
          nextBtn.addEventListener("click", function () { nextBtn.disabled = true; puzzleAdvance(); });
          card.appendChild(nextBtn);
        } else {
          // Nothing queued: load a fresh batch right here (replaces this picture).
          card.appendChild(h("p", { class: "puzzle-guess-note", text: t("That's the last picture — load new ones to keep going.") }));
          card.appendChild(puzzleBatchForm());
        }
      } else {
        card.appendChild(puzzleGuessBlock());
        card.appendChild(puzzleLockedNote());
      }
    }
    return card;
  }

  function startEdit(dateKeyVal) {
    editingEntry = dateKeyVal;
    var mineEntry = state.answers[dateKeyVal] && state.answers[dateKeyVal][viewerKey];
    editDraftText = (mineEntry && mineEntry.text) || "";
    renderApp();
  }
  function cancelEdit() { editingEntry = null; renderApp(); }
  // Posts under viewerKey — your actual, device-pinned identity (see
  // previewKey below: tapping your partner's status chip to preview their
  // weather never touches viewerKey, so there's no "wait, who am I
  // answering as" moment to confirm here any more).
  async function saveEdit(dateKeyVal) {
    var text = editDraftText.trim();
    if (!text) return;
    try { await api("/api/answer", { date: dateKeyVal, who: viewerKey, text: text }); }
    catch (e) { if (e && e.code === "flag_cancelled") return; if (e && e.code === "content_blocked") { blockedNotice(); return; } online = false; }
    editingEntry = null;
    renderApp();
  }
  function ownAnswerEditor(dateKeyVal) {
    var wrap = h("div", { class: "edit-form" });
    var ta = document.createElement("textarea");
    ta.value = editDraftText;
    ta.addEventListener("input", function () { editDraftText = ta.value; });
    var actions = h("div", { class: "edit-actions" });
    var cancel = h("button", { class: "mini-btn ghost", text: t("Cancel") });
    cancel.addEventListener("click", cancelEdit);
    var save = h("button", { class: "mini-btn primary", text: t("Save") });
    save.addEventListener("click", function () { saveEdit(dateKeyVal); });
    actions.appendChild(cancel); actions.appendChild(save);
    wrap.appendChild(ta); wrap.appendChild(actions);
    return wrap;
  }

  function blockedNotice() {
    window.alert(t("Please keep it kind and clean. This message wasn't sent."));
  }
  async function sendComment(dateKeyVal) {
    var text = (commentDrafts[dateKeyVal] || "").trim();
    if (!text) return;
    try { await api("/api/comment", { date: dateKeyVal, who: viewerKey, text: text }); }
    catch (e) { if (e && e.code === "flag_cancelled") return; if (e && e.code === "content_blocked") { blockedNotice(); return; } online = false; }
    commentDrafts[dateKeyVal] = "";
    renderApp();
  }
  // Safety tools: report your partner's content, or block them (hides their
  // photo, answers, comments and puzzle from YOUR screen only).
  function isBlocked() { return !!(state.blocked && viewerKey && state.blocked[viewerKey]); }
  function reportContent(kind) {
    if (!viewerKey) return;
    if (!window.confirm(t("Report this to Nearune?"))) return;
    fetch(RP + "/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, kind: kind }) })
      .then(function (r) { if (!r.ok) throw new Error("bad"); try { window.alert(t("Thanks — we'll review it.")); } catch (e) {} })
      .catch(function () { try { window.alert(t("Couldn't send the report — try again.")); } catch (e) {} });
  }
  function reportLink(kind) {
    var b = h("button", { class: "switch-link", type: "button", text: t("Report") });
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); reportContent(kind); });
    return b;
  }
  function setBlocked(blocked) {
    if (blocked && !window.confirm(tTemplate("Block {name}? You won't see their photo, answers or comments. You can unblock any time.", { name: personName(otherKeyOf(viewerKey)) }))) return;
    fetch(RP + "/api/block", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, blocked: blocked }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) state = d; renderApp(); })
      .catch(function () {});
  }
  function blockedNote() {
    var wrap = h("div", { class: "card" }, [h("p", { class: "puzzle-guess-note", text: tTemplate("You've blocked {name}.", { name: personName(otherKeyOf(viewerKey)) }) })]);
    var ub = h("button", { class: "switch-link", type: "button", text: t("Unblock") });
    ub.addEventListener("click", function () { setBlocked(false); });
    wrap.appendChild(ub);
    return wrap;
  }

  function commentsBlock(dateKeyVal) {
    var wrap = h("div", { class: "comments" });
    var list = (state.comments && state.comments[dateKeyVal]) || [];
    list.forEach(function (c) {
      if (c.who !== viewerKey && isBlocked()) return;
      var person = PEOPLE[c.who] ? { name: personName(c.who), color: PEOPLE[c.who].color } : { name: t("Someone"), color: "var(--ink-soft)" };
      var cDiv = h("div", { class: "comment" }, [
        h("span", { class: "comment-name", style: "color:" + person.color, text: person.name + ":" }),
        h("span", { text: c.text })
      ]);
      cDiv.appendChild(translateBlock(c.text, langCodeFor(otherKeyOf(c.who)), langCodeFor(c.who), c.who, true));
      if (c.who !== viewerKey) cDiv.appendChild(reportLink("comment"));
      wrap.appendChild(cDiv);
    });
    var form = h("div", { class: "comment-form" });
    var input = document.createElement("input");
    input.type = "text"; input.maxLength = 200; input.placeholder = t("Reply to this day…");
    input.value = commentDrafts[dateKeyVal] || "";
    input.addEventListener("input", function () { commentDrafts[dateKeyVal] = input.value; });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); sendComment(dateKeyVal); } });
    var send = h("button", { class: "comment-send", text: t("Reply") });
    send.addEventListener("click", function () { sendComment(dateKeyVal); });
    form.appendChild(input); form.appendChild(send);
    wrap.appendChild(form);
    return wrap;
  }

  function setActiveTab(tab, flashMsg) {
    activeTab = tab;
    try { localStorage.setItem(TAB_LS_KEY, tab); } catch (e) {}
    if (tab === "local") { try { localStorage.setItem("nearuneAlbaTabSeen", "1"); } catch (e) {} }
    if (flashMsg) puzzleFlashMsg = flashMsg;
    renderApp();
  }

  function tabBar() {
    var unlocked = puzzleUnlockedCount();
    var skyOn = skyMode();
    var SHORT = { "Local Feel": "Local", "Never Have I Ever": "Never" };
    function mk(id, icon, label, badge) {
      var ico = skyOn && SKY_ICONS[id] ? h("span", { class: "tab-ico", html: SKY_ICONS[id] }) : h("span", { class: "tab-ico", text: icon });
      var kids = [ico, h("span", { text: t(skyOn && SHORT[label] ? SHORT[label] : label) })];
      if (badge) kids.push(h("span", { class: "tab-badge" + (id === "never" || id === "local" || (id === "puzzle" && badge === "1") ? " alert" : ""), text: badge }));
      var btn = h("button", { class: "tab-btn" + (activeTab === id ? " active" : ""), type: "button", "aria-label": label }, kids);
      btn.addEventListener("click", function () { setActiveTab(id); });
      return btn;
    }
    var tabs = [mk("today", "☀️", "Today"), mk("local", "📍", "Local Feel", albaNewBadge() ? t("NEW") : "")];
    // The photo puzzle is off in "Make a friend" rooms (strangers).
    // No picture in play (none loaded yet, or the last one is finished with
    // nothing queued): a red "+" so someone adds photos.
    var noPhoto = !!state && (!state.puzzleCurrentId || ((state.puzzleSolved || unlocked >= PUZZLE_TOTAL) && puzzleQueueRemaining() === 0));
    if (!friendLimited()) tabs.push(mk("puzzle", "🧩", "Puzzle", noPhoto ? "1" : unlocked + "/" + PUZZLE_TOTAL));
    // Red "1" on the tab when your partner has answered this round and you
    // haven't yet. No push notification; just the dot in the app.
    var nh = state && state.nhie;
    var nhOther = viewerKey ? otherKeyOf(viewerKey) : null;
    var nhYourTurn = !!(nh && viewerKey && nhOther && nh.voted && nh.voted[nhOther] && !nh.voted[viewerKey] && !nhieMyChoice[nh.round]);
    tabs.push(mk("never", "🥃", "Never Have I Ever", nhYourTurn ? "1" : ""));
    return h("div", { class: "tab-bar" + (skyOn ? " floating" : ""), role: "tablist" }, tabs);
  }

  function puzzleFlashBanner() {
    if (!puzzleFlashMsg) return null;
    var msg = puzzleFlashMsg;
    puzzleFlashMsg = null;
    return h("p", { class: "puzzle-flash", text: msg });
  }

  // Email lives only in these in-memory drafts + the one-time send.
  var inviteParams = (function () {
    try {
      var p = new URLSearchParams(location.search);
      var iv = p.get("invite"), tk = p.get("token");
      if ((iv === "mark" || iv === "nikita") && tk) return { who: iv, token: tk };
    } catch (e) {}
    return null;
  })();
  // Set by the server from the APP_STORE_URL variable (empty when unset).
  var APP_STORE_URL = "__APP_STORE_URL__";
  var IN_NATIVE_APP = false;
  try { IN_NATIVE_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) {}
  // Universal links: when the app is opened from an invite or confirmation
  // link, load that link inside the app instead of a browser.
  (function () {
    try {
      var CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (!CapApp || !CapApp.addListener) return;
      var handleAppUrl = function (raw, fromLaunch) {
        try {
          var u = new URL(raw);
          if (u.hostname !== "nearune.ai") return;
          if (fromLaunch) {
            var seen = ""; try { seen = localStorage.getItem("nearuneLastLaunchUrl") || ""; } catch (e) {}
            if (seen === raw) return;
            try { localStorage.setItem("nearuneLastLaunchUrl", raw); } catch (e) {}
          }
          var conf = u.pathname.match(new RegExp("^/r/([a-z0-9]+)/api/confirm$", "i"));
          if (conf) {
            var cwho = u.searchParams.get("who") || "";
            fetch(u.pathname + u.search).then(
              function () { location.href = "/r/" + conf[1] + "/?viewer=" + encodeURIComponent(cwho); },
              function () { location.href = u.pathname + u.search; }
            );
            return;
          }
          if (u.pathname === "/j/home") { location.href = "/home"; return; }
          location.href = u.pathname + u.search + u.hash;
        } catch (e) {}
      };
      CapApp.addListener("appUrlOpen", function (ev) { if (ev && ev.url) handleAppUrl(ev.url, false); });
      if (CapApp.getLaunchUrl) CapApp.getLaunchUrl().then(function (r) { if (r && r.url) handleAppUrl(r.url, true); }, function () {});
    } catch (e) {}
  })();

  // Tapping a notification that carries a page (e.g. an invite reminder)
  // opens that page in the app.
  (function () {
    try {
      var PNt = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
      if (!PNt || !PNt.addListener) return;
      PNt.addListener("pushNotificationActionPerformed", function (a) {
        try {
          var d = (a && a.notification && a.notification.data) || {};
          var u = typeof d.url === "string" ? d.url : "";
          if (u.charAt(0) === "/" && u.charAt(1) !== "/" && (location.pathname + location.search) !== u) location.href = u;
        } catch (e) {}
      });
    } catch (e) {}
  })();
  var registerDraft = { name: "", email: "", location: "", language: "", languageTouched: false, relationship: "", military: false, roomName: "" };
  var acceptDraft = { name: "", location: "", language: "", languageTouched: false };
  // Name, city and language from an earlier sign-up on this device (kept only
  // on the device) so starting another room doesn't mean typing them again.
  var savedProfile = null;
  try { savedProfile = JSON.parse(localStorage.getItem("nearuneProfile") || "null"); } catch (e) {}
  function applySavedProfile(d) {
    if (!savedProfile || d.prefilled) return;
    d.prefilled = true;
    if (!d.name && savedProfile.name) d.name = savedProfile.name;
    if (!d.location && savedProfile.location) d.location = savedProfile.location;
    if (!d.language && savedProfile.language) { d.language = savedProfile.language; d.languageTouched = true; }
  }
  // The phone's own language, as a name from LANGUAGES ("Spanish"), or "" if
  // Nearune doesn't list it. Pre-selects the language on the sign-up forms
  // and shows the setup screen in that language before anyone has picked.
  function phoneLanguageCode() {
    try {
      var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ""];
      for (var i = 0; i < list.length; i++) {
        var c = String(list[i] || "").toLowerCase().split("-")[0];
        if (c === "nb" || c === "nn") c = "no";
        if (c === "iw") c = "he";
        if (c === "fil") c = "tl";
        for (var j = 0; j < LANGUAGES.length; j++) if (LANGUAGES[j][1] === c) return c;
      }
    } catch (e) {}
    return "";
  }
  function phoneLanguageName() {
    var c = phoneLanguageCode();
    for (var j = 0; j < LANGUAGES.length; j++) if (LANGUAGES[j][1] === c) return LANGUAGES[j][0];
    return "";
  }
  // Fills the language from the phone when nothing (saved profile, earlier
  // pick) has set it yet. Counts as chosen, so the city lookup won't swap it.
  function applyPhoneLanguage(d) {
    if (d.language || d.languageTouched) return;
    var nm = phoneLanguageName();
    if (nm) { d.language = nm; d.languageTouched = true; }
  }
  function rememberProfile() {
    var me = state && state.people && viewerKey && state.people[viewerKey];
    if (!me || !me.name || !me.location) return;
    var prof = { name: me.name, location: me.location, language: me.language || "" };
    try { localStorage.setItem("nearuneProfile", JSON.stringify(prof)); } catch (e) {}
  }
  // A device that has an account in another room but never saved a profile
  // (signed up before this existed, or went straight to an invite link) reads
  // its name, city and language from that room, then refills the form.
  function seedProfileFromRooms() {
    if (savedProfile) return;
    var ids = [];
    try {
      var rl = JSON.parse(localStorage.getItem("nearuneRooms") || "[]");
      if (Array.isArray(rl)) rl.forEach(function (r) { if (r && typeof r.id === "string" && r.id !== ROOM) ids.push(r.id); });
    } catch (e) {}
    if (ROOM) ids.push("");
    var seen = {};
    ids = ids.filter(function (i) { if (seen[i]) return false; seen[i] = 1; return true; });
    var tryNext = function () {
      var id = ids.shift();
      if (id === undefined) return;
      var who = null;
      try { who = localStorage.getItem("sameSkyViewer:" + id); } catch (e) {}
      if (who !== "mark" && who !== "nikita") { tryNext(); return; }
      fetch(id ? "/r/" + id + "/api/state" : "/api/state").then(function (r) { return r.ok ? r.json() : null; }).then(function (st) {
        var pp = st && st.people && st.people[who];
        if (pp && pp.name && pp.location) {
          savedProfile = { name: pp.name, location: pp.location, language: pp.language || "" };
          try { localStorage.setItem("nearuneProfile", JSON.stringify(savedProfile)); } catch (e) {}
          registerDraft.prefilled = false; acceptDraft.prefilled = false;
          try { renderApp(); } catch (e) {}
        } else tryNext();
      }).catch(tryNext);
    };
    tryNext();
  }
  // Looks up the typed location and, unless the person has already picked
  // a language themselves, pre-selects the language most likely spoken
  // there — still just a starting point, freely changeable via the
  // dropdown. Debounced so it fires once typing pauses, not per keystroke.
  var geoSuggestTimer = null;
  // Set by languageSelectField whenever it builds the dropdown currently on
  // screen, so the geo-suggest callback below can paint a fresh value onto
  // it directly — a full safeRerender() would silently no-op while the
  // person is still typing in the location field (it stays focused on
  // mobile until they tap away), which left the dropdown looking stuck.
  var lastLangSelectEl = null;
  var lastLocInputEl = null;
  // locCityError is the note under the city field. Only a note that means
  // "this isn't a city" (just a state or country) stops Continue; the others
  // ("Several places have that name", a spelling suggestion, "Finding your
  // location…", "Couldn't get your location") are help only, so a person who
  // typed a real city is never stuck. The server works out the exact place
  // from what they typed when they sign up.
  var locCityError = "", locCityBlocks = false, locNoteEl = null;
  function setLocNote(msg, blocks) {
    locCityError = msg || "";
    locCityBlocks = !!(msg && blocks);
    if (locNoteEl && document.body.contains(locNoteEl)) locNoteEl.textContent = locCityError;
  }
  function makeLocNote() {
    locNoteEl = document.createElement("p");
    locNoteEl.className = "puzzle-guess-note";
    // Dec 12: #f0605a was 3.2:1 on the cream form. Dark red on light, light red on
    // dark mode and on the sky look.
    var darkBg = document.body.classList.contains("weather-active") || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    locNoteEl.style.color = darkBg ? "#FFB4A8" : "#B3361F";
    locNoteEl.setAttribute("role", "alert");
    locNoteEl.textContent = locCityError;
    return locNoteEl;
  }
  function useCurrentLocation(draft) {
    if (!navigator.geolocation) return;
    setLocNote(t("Finding your location…"));
    var locDone = false;
    var locWatch = setTimeout(function () { if (!locDone) { locDone = true; setLocNote(t("Couldn't get your location. Please type your city.")); } }, 15000);
    navigator.geolocation.getCurrentPosition(function (pos) {
      if (locDone) return;
      locDone = true; clearTimeout(locWatch);
      fetch(RP + "/api/reverse-geo?lat=" + pos.coords.latitude + "&lon=" + pos.coords.longitude)
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.label) {
            draft.location = d.label;
            if (lastLocInputEl && document.body.contains(lastLocInputEl)) lastLocInputEl.value = d.label;
            setCityChip(d.label);
            setLocNote("");
            suggestLanguageFromLocation(draft, d.label);
          } else { setLocNote(t("Couldn't work out your city. Please type it.")); }
        })
        .catch(function () { setLocNote(t("Couldn't work out your city. Please type it.")); });
    }, function () { if (locDone) return; locDone = true; clearTimeout(locWatch); setLocNote(t("Couldn't get your location. Please type your city.")); }, { timeout: 10000, maximumAge: 600000 });
  }
  var autoLocTried = false;
  function makeLocButton(draft, noAuto) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = t("📍 Use my current location");
    b.style.cssText = "display:block;margin:-2px auto 8px;padding:6px 12px;border:0;background:transparent;font:inherit;font-size:0.9em;color:inherit;text-decoration:underline;cursor:pointer";
    if (!navigator.geolocation) b.style.display = "none";
    b.addEventListener("click", function () { useCurrentLocation(draft); });
    // If location access was already granted, fill it in without asking again.
    try {
      if (!noAuto && !autoLocTried && navigator.permissions && navigator.permissions.query && !draft.location.trim()) {
        autoLocTried = true;
        navigator.permissions.query({ name: "geolocation" }).then(function (st) {
          if (st && st.state === "granted" && !draft.location.trim()) useCurrentLocation(draft);
        }).catch(function () {});
      }
    } catch (e) {}
    return b;
  }
  var locChoicesEl = null;
  function makeLocChoices() {
    locChoicesEl = document.createElement("div");
    locChoicesEl.style.display = "none";
    locChoicesEl.style.margin = "-2px 0 10px";
    locChoicesEl.style.border = "1px solid rgba(0,0,0,0.12)";
    locChoicesEl.style.borderRadius = "16px";
    locChoicesEl.style.overflow = "hidden";
    locChoicesEl.style.background = "#fff";
    return locChoicesEl;
  }
  function showLocChoices(draft, places) {
    if (!locChoicesEl || !document.body.contains(locChoicesEl)) return;
    locChoicesEl.innerHTML = "";
    if (!places || !places.length) { locChoicesEl.style.display = "none"; return; }
    places.forEach(function (pl) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = pl.label;
      b.style.cssText = "display:block;width:100%;text-align:left;padding:12px 16px;border:0;border-bottom:1px solid rgba(0,0,0,0.08);background:#fff;font:inherit;font-size:1rem;color:#1b1f2a;cursor:pointer";
      b.addEventListener("click", function () {
        draft.location = pl.label;
        if (lastLocInputEl && document.body.contains(lastLocInputEl)) lastLocInputEl.value = pl.label;
        setCityChip(pl.label);
        locChoicesEl.style.display = "none";
        setLocNote("");
        suggestLanguageFromLocation(draft, pl.label);
      });
      locChoicesEl.appendChild(b);
    });
    locChoicesEl.style.display = "block";
  }
  function suggestLanguageFromLocation(draft, locationText) {
    if (geoSuggestTimer) clearTimeout(geoSuggestTimer);
    // A note about the old text (e.g. "Please enter a city…") must not block a tap
    // on the new text while its lookup is still running (Mark, Dec 8).
    setLocNote("");
    if (!locationText.trim()) { showLocChoices(draft, []); return; }
    geoSuggestTimer = setTimeout(function () {
      fetch(RP + "/api/geo?location=" + encodeURIComponent(locationText.trim()))
        .then(function (r) { return r.json(); })
        .then(function (info) {
          if (draft.location.trim() === locationText.trim()) {
            var pls = (info && info.places) || [];
            var exact = pls.some(function (pl) { return pl.label.toLowerCase() === locationText.trim().toLowerCase(); });
            var suggestedList = !!(info && info.suggested) && pls.length > 0 && !exact;
            var ambiguous = (pls.length >= 2 && !exact) || suggestedList;
            var notCity = !!(info && info.city === false && !pls.length);
            setLocNote(suggestedList ? t("We couldn't find that spelling. Did you mean one of these? Pick yours from the list.") : notCity ? t("Please enter a city, not just a state or country (for example, Los Angeles, CA).") : ambiguous ? t("Several places have that name. Pick yours from the list.") : "", notCity);
            showLocChoices(draft, ambiguous ? pls : []);
          }
          if (draft.isTravel) {
            draft.cityLanguage = (info && info.language && draft.location.trim() === locationText.trim()) ? info.language : "";
            updateTravelLangHint();
            return; // a trip never changes the language on its own; it only offers it
          }
          if (draft.languageTouched) return; // they picked one while we were waiting
          if (info && info.language && draft.location.trim() === locationText.trim()) {
            draft.language = info.language;
            if (lastLangSelectEl && document.body.contains(lastLangSelectEl)) {
              lastLangSelectEl.value = info.language;
            } else {
              safeRerender();
            }
          }
        })
        .catch(function () {});
    }, 600);
  }
  var inviteEmailDraft = "";
  var regBusy = false, regError = "", regErrField = "", showRegisterForm = false, showInviteForm = false;
  var showDeleteConfirm = false, deleteConfirmText = "", deleteBusy = false, deleteError = "";
  var settingsOpen = false;

  function textField(value, placeholder, onInput) {
    var i = document.createElement("input");
    i.type = "text"; i.placeholder = t(placeholder); i.value = value;
    i.addEventListener("input", function () { onInput(i.value); });
    return i;
  }
  // A dropdown of known languages — replaces free-text entry so a typo or
  // an unlisted language (like "Farsi" used to be) can't silently produce
  // no translation. "Choose a language" is a real placeholder option so
  // nothing's picked by default; picking one is required to register.
  function languageSelectField(value, onInput) {
    var sel = document.createElement("select");
    sel.className = "lang-select";
    lastLangSelectEl = sel;
    var placeholder = document.createElement("option");
    placeholder.value = ""; placeholder.textContent = t("Choose a language"); placeholder.disabled = true;
    if (!value) placeholder.selected = true;
    sel.appendChild(placeholder);
    LANGUAGES.slice().sort(function (a, b) { return a[0].localeCompare(b[0]); }).forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0]; opt.textContent = pair[0];
      if (value === pair[0]) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", function () { onInput(sel.value); });
    return sel;
  }
  // Shown only to whoever registers first (soloRegistration) — see
  // registrationFlow(). Sets the room's shared relationship, which picks
  // the daily question pool for both people (questionPoolFor() in
  // questionForKey() above) for as long as the room exists.
  function relationshipSelectField(value, onInput) {
    var sel = document.createElement("select");
    sel.className = "lang-select";
    var placeholder = document.createElement("option");
    placeholder.value = ""; placeholder.textContent = t("Your relationship to each other"); placeholder.disabled = true;
    if (!value) placeholder.selected = true;
    sel.appendChild(placeholder);
    RELATIONSHIPS.forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0]; opt.textContent = t(pair[1]);
      if (value === pair[0]) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", function () { onInput(sel.value); });
    return sel;
  }

  // "Mud room": the invited person sees the room they're joining, greyed
  // out behind the join card (whose room it is, both clocks, today's
  // question). Purely visual; joining still happens on the Join tap, so a
  // half-finished join never leaves a half-joined room behind.
  var mudClockTimer = null;
  function mudClockText(tz) {
    try { return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz || undefined }).format(new Date()); } catch (e) { return ""; }
  }
  function inviteMudRoom(inviter) {
    var first = String(inviter.name || "").split(" ")[0] || t("Someone");
    var city = String(inviter.location || "").split(",")[0].trim();
    var q = "", answered = false;
    try {
      var k = state && state.todayKey;
      if (k) { q = questionForKey(k) || ""; var a = state.answers && state.answers[k]; answered = !!(a && a[inviteParams.who === "mark" ? "nikita" : "mark"]); }
    } catch (e) {}
    var clock = function (label, tz) {
      return h("div", { class: "mud-clock" }, [h("span", { class: "mud-lbl", text: label }), h("b", { class: "mud-time", "data-tz": tz || "", text: mudClockText(tz) })]);
    };
    var kids = [
      h("div", { class: "mud-title", text: tTemplate("{name}'s room", { name: first }) }),
      h("div", { class: "mud-clocks" }, [clock(city || first, inviter.tz), h("span", { class: "mud-plane", text: "\u2708\uFE0E" }), clock(t("You"), "")])
    ];
    if (q) kids.push(h("div", { class: "mud-q" }, [
      h("span", { class: "mud-lbl", text: t("Today's question") }),
      // The question in their language too (same translation they'll see in the room).
      h("p", { text: t(q) }),
      h("div", { class: "mud-lock", text: "\uD83D\uDD12 " + (answered ? tTemplate("{name} already answered. Join to see it.", { name: first }) : tTemplate("Answer it, then see {name}'s answer.", { name: first })) })
    ]));
    if (mudClockTimer) clearInterval(mudClockTimer);
    mudClockTimer = setInterval(function () {
      if (!inviteParams) { clearInterval(mudClockTimer); mudClockTimer = null; return; }
      var els = document.querySelectorAll(".mud-time");
      for (var i = 0; i < els.length; i++) els[i].textContent = mudClockText(els[i].getAttribute("data-tz"));
    }, 20000);
    return h("div", { class: "mud-room", "aria-hidden": "true" }, kids);
  }

  // Invited friend's form (Nov 28): only a name. The city is filled in
  // from the phone's connection and the language from the phone, both
  // shown on one line with a Change button that opens the usual city and
  // language boxes. The top says who is waiting for them.
  var inviteFormLogged = false, lastCityChipEl = null;
  function inviteEventLog(step) {
    try { fetch("/api/invite-event", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ room: ROOM, step: step }) }).catch(function () {}); } catch (e) {}
  }
  function setCityChip(label) {
    if (lastCityChipEl && document.body.contains(lastCityChipEl)) lastCityChipEl.textContent = label;
  }
  function acceptInviteForm() {
    nrTrack("invite_opened");
    if (!inviteFormLogged && ROOM) { inviteFormLogged = true; inviteEventLog("form"); }
    var invOther = inviteParams && (inviteParams.who === "mark" ? "nikita" : "mark");
    var inviter = state && state.people && invOther && state.people[invOther] && state.people[invOther].confirmed ? state.people[invOther] : null;
    var invFirst = inviter ? (String(inviter.name || "").split(" ")[0] || "") : "";
    var card = h("div", { class: "card" + (inviter ? " mud-sheet" : "") }, [
      inviter ? null : h("a", { class: "reg-back", href: "/home", style: "display:inline-block;margin:-6px 0 6px -4px;", text: "\u2039 " + t("Rooms") }),
      h("div", { class: "eyebrow" }, [h("span", { text: t("You're invited") })]),
      h("p", { class: "question", text: invFirst ? tTemplate("{name} is waiting for you", { name: invFirst }) : t("Finish setting up your Nearune.") }),
      invFirst ? h("p", { class: "reg-sub", style: "margin-top:-4px;", text: tTemplate("Add your name to join {name}'s room.", { name: invFirst }) }) : null,
      h("p", { class: "puzzle-guess-note", style: "margin:10px 0 16px;", text: t("Joining by invite gives you the full version of Nearune.") })
    ]);
    var form = h("div", { class: "puzzle-setup" });
    applySavedProfile(acceptDraft);
    applyPhoneLanguage(acceptDraft);
    form.appendChild(h("div", { class: "reg-label", text: t("Your name") }));
    form.appendChild(textField(acceptDraft.name, "Your name", function (v) { acceptDraft.name = v; }));
    if (!acceptDraft.location && !acceptDraft.ipCityTried) {
      acceptDraft.ipCityTried = true;
      var fillJoinCity = function (label) {
        acceptDraft.cityLookupDone = true;
        if (!label || acceptDraft.location || acceptDraft.locationTouched) { if (!acceptDraft.location) safeRerender(); return; }
        acceptDraft.location = label;
        if (lastLocInputEl && document.body.contains(lastLocInputEl)) lastLocInputEl.value = label;
        setCityChip(label);
        suggestLanguageFromLocation(acceptDraft, label);
      };
      fetch("/api/ip-city").then(function (r) { return r.json(); }).then(function (d) {
        fillJoinCity((d && d.label) || tzCityGuess());
      }).catch(function () { fillJoinCity(tzCityGuess()); });
    }
    var cityPending = !acceptDraft.location && acceptDraft.ipCityTried && !acceptDraft.cityLookupDone && !acceptDraft.cityEditing;
    if (acceptDraft.cityEditing || (!acceptDraft.location && !cityPending)) {
      // No city found, or they tapped Change: the usual city box.
      form.appendChild(h("div", { class: "reg-label", text: t("Your city") }));
      lastLocInputEl = textField(acceptDraft.location, "City (e.g. Los Angeles, CA)", function (v) { acceptDraft.location = v; acceptDraft.locationTouched = true; suggestLanguageFromLocation(acceptDraft, v); });
      form.appendChild(lastLocInputEl);
      form.appendChild(makeLocButton(acceptDraft));
      form.appendChild(makeLocNote());
      form.appendChild(makeLocChoices());
      form.appendChild(h("div", { class: "reg-label", text: t("Language") }));
      form.appendChild(languageSelectField(acceptDraft.language, function (v) { acceptDraft.language = v; acceptDraft.languageTouched = true; }));
    } else {
      // One line: the city we found, and Change.
      lastLocInputEl = null;
      lastCityChipEl = h("b", { text: cityPending ? t("Finding your city…") : acceptDraft.location });
      var change = h("button", { type: "button", text: t("Change"), style: "border:0;background:transparent;font:inherit;font-size:0.9em;color:inherit;text-decoration:underline;cursor:pointer;padding:4px 6px;" });
      change.addEventListener("click", function () { acceptDraft.cityEditing = true; regError = ""; renderApp(); });
      form.appendChild(h("div", { class: "reg-label", style: "display:flex;align-items:center;justify-content:space-between;gap:8px;" }, [
        h("span", {}, [h("span", { text: "\uD83D\uDCCD " }), lastCityChipEl, acceptDraft.language ? h("span", { text: " \u00B7 " + t(acceptDraft.language) }) : null]), change
      ]));
      // Say why we show their city, so it doesn't feel like we're tracking them.
      form.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:-2px 0 10px;font-size:0.82rem;", text: invFirst ? tTemplate("Your city only shows {name} your local time and weather.", { name: invFirst }) : t("Your city only shows your local time and weather.") }));
      form.appendChild(makeLocNote());
      form.appendChild(makeLocChoices());
    }
    if (regError) form.appendChild(h("p", { class: "puzzle-guess-note", text: t(regError) }));
    var btn = h("button", { class: "puzzle-upload-btn", text: regBusy ? t("Joining…") : invFirst ? tTemplate("Join {name}'s room", { name: invFirst }) : t("Join Nearune") });
    btn.disabled = regBusy;
    btn.addEventListener("click", function () {
      inviteEventLog("join_tap");
      if (!acceptDraft.name.trim()) { regError = "Almost there! What should your friend call you? Add your name and you're in."; renderApp(); return; }
      if (!acceptDraft.location.trim()) { acceptDraft.cityEditing = true; regError = t("Enter the city where you're based."); renderApp(); return; }
      if (locCityBlocks) { acceptDraft.cityEditing = true; regError = locCityError; renderApp(); return; }
      regBusy = true; regError = ""; renderApp();
      fetch(RP + "/api/accept-invite", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: inviteParams.token, name: acceptDraft.name.trim(), location: acceptDraft.location.trim(), language: acceptDraft.language.trim(), tz: browserTz() })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          regBusy = false;
          if (!res.ok && res.data && (res.data.error === "city_required" || res.data.error === "region_unavailable")) acceptDraft.cityEditing = true;
          if (!res.ok) { regError = res.data && res.data.error === "region_unavailable" ? t("Nearune isn't available in that location.") : res.data && res.data.error === "city_required" ? t("Please enter a city, not just a state or country (for example, Los Angeles, CA).") : res.data && res.data.error === "invite_expired" ? t("This invite link has expired (links last 5 days). Ask them to send you a new one.") : t("That invite link isn't valid."); renderApp(); return; }
          state = res.data;
          viewerKey = res.data.who;
          nrTrack("signed_up");
          nrTrack("invite_joined");
          try { localStorage.setItem(VIEWER_LS_KEY, viewerKey); } catch (e) {}
          // joined in the browser: after their first answer they're asked to get the app (see appOfferCard)
          if (!IN_NATIVE_APP && ROOM) { try { localStorage.setItem("nearuneJoinedWeb:" + ROOM, "1"); } catch (e) {} }
          if (ROOM) { try { localStorage.setItem(MY_ROOM_LS_KEY, ROOM); } catch (e) {} }
          try {
            var u = new URL(location.href);
            u.searchParams.delete("invite"); u.searchParams.delete("token");
            history.replaceState({}, "", u.toString());
          } catch (e) {}
          inviteParams = null;
          online = true;
          renderApp();
          saveInviteAnswer();
          // Their weather / Local Feel were never fetched while the invite
          // screen was showing — load them now instead of waiting for the
          // next scheduled refresh.
          loadWeather(); loadNews(); loadHolidays(); loadMusic(); loadThemeSong(); loadMovies();
        })
        .catch(function () { regBusy = false; regError = t("Something went wrong — try again."); renderApp(); });
    });
    form.appendChild(btn);
    card.appendChild(form);
    // In a browser: the form comes first ("no download needed" on the invite
    // page), the app is a quiet option underneath. Tapping a badge also copies
    // this invite link, so it can be pasted on the app's first screen.
    if (!IN_NATIVE_APP && APP_STORE_URL && !/^__APP/.test(APP_STORE_URL)) {
      var copyInvite = function () {
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href); } catch (e) {}
      };
      var getApp = h("a", { href: APP_STORE_URL, "aria-label": "Download Nearune on the App Store", style: "display:inline-block;line-height:0;" }, [
        h("img", { src: "/app-store-badge.png", alt: "Download on the App Store", style: "height:40px;width:auto;" })
      ]);
      getApp.addEventListener("click", copyInvite);
      var getPlay = h("a", { href: "https://play.google.com/store/apps/details?id=com.nearune.app", "aria-label": "Get Nearune on Google Play", style: "display:inline-block;line-height:0;" }, [
        h("img", { src: "/google-play-badge.svg", alt: "Get it on Google Play", style: "height:40px;width:auto;" })
      ]);
      getPlay.addEventListener("click", copyInvite);
      card.appendChild(h("p", { class: "reg-label", style: "text-align:center;margin-top:22px;", text: t("Prefer the app?") }));
      card.appendChild(h("div", { style: "display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px;margin:4px 0 8px;" }, [getApp, getPlay]));
      card.appendChild(h("p", { class: "puzzle-guess-note", text: t("After installing, paste your invite link on the first screen. It's copied when you tap a button above.") }));
    }
    if (inviter) {
      var mud = null;
      try { mud = inviteMudRoom(inviter); } catch (e) { mud = null; }
      if (mud) return regShell(h("div", { class: "mud-wrap" }, [mud, card]));
    }
    return regShell(card);
  }

  var lastConfirmUrl = "";
  // Anonymous sign-up funnel: tells the server (once per step per page load)
  // how far this room got, so the admin view can show where people give up.
  // Fire-and-forget; a failure here never affects the app.
  var funnelSent = {};
  function funnelPing(step) {
    if (funnelSent[step]) return;
    funnelSent[step] = true;
    try {
      fetch(RP + "/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: step }), keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  // The address a confirmation was sent to. The server only keeps a one-way
  // hash of it, so it is remembered on this device only, to show "Sent to ..."
  // and to prefill the form when fixing a typo.
  var lastConfirmEmail = "";
  function capFirst(str) { str = String(str || ""); return str.charAt(0).toUpperCase() + str.slice(1); }
  // Same idea for the partner invite: only this device remembers where it went.
  var lastInviteEmail = "";
  function inviteEmailKey() { return "nearuneInviteEmail:" + ROOM + ":" + viewerKey; }
  function sentInviteEmail() {
    if (lastInviteEmail) return lastInviteEmail;
    // Not kept on the phone either any more (the app promises the invite
    // address is never saved); clear what older versions left behind.
    try { localStorage.removeItem(inviteEmailKey()); } catch (e) {}
    return "";
  }
  function confirmEmailKey() { return "nearuneConfirmEmail:" + ROOM + ":" + viewerKey; }
  function sentToEmail() {
    if (lastConfirmEmail) return lastConfirmEmail;
    try { return localStorage.getItem(confirmEmailKey()) || ""; } catch (e) { return ""; }
  }
  // US phone: English (US) language and a US time zone. Gets the playful
  // name hint; everyone else gets a plain one that translates cleanly.
  function usPhone() {
    try {
      var lang = (navigator.language || "").toLowerCase();
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      return lang === "en-us" && /^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Boise|Detroit|Indiana|Kentucky|North_Dakota|Menominee|Juneau|Sitka|Nome|Adak|Metlakatla|Yakutat)|Pacific\/Honolulu)/.test(tz);
    } catch (e) { return false; }
  }
  // City from the phone's time zone, e.g. "Asia/Kolkata" -> "Kolkata".
  // Only a fallback for when the connection lookup finds nothing.
  function tzCityGuess() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (!tz || tz.indexOf("/") < 0 || /^(Etc|UTC|GMT)/.test(tz)) return "";
      var city = tz.split("/").pop().replace(/_/g, " ");
      if (city === "Calcutta") city = "Kolkata";
      if (city === "Saigon") city = "Ho Chi Minh City";
      if (city === "Kiev") city = "Kyiv";
      return city;
    } catch (e) { return ""; }
  }
  // Tells Meta (through the app's Meta SDK) that someone really signed up,
  // so ad campaigns can aim for sign-ups instead of bare installs. Only works
  // inside the iPhone/Android app (version 1.0.4 and later); a no-op on the
  // web and in older app versions. Sends no name, email or city.
  function metaSignup(method) {
    try {
      var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.MetaEvents;
      if (P && P.logRegistration) P.logRegistration({ method: method }).catch(function () {});
    } catch (e) {}
    googleEvent("sign_up", { method: method });
  }
  // The same sign-up and invite events for Google Ads, through Firebase
  // Analytics in the app (1.0.6+). A no-op on the web and in older versions.
  function googleEvent(name, params) {
    try {
      var G = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.GoogleEvents;
      if (G && G.logEvent) G.logEvent({ name: name, params: params || {} }).catch(function () {});
    } catch (e) {}
  }
  // Any Meta app event, through the app's general connection (app 1.0.5+).
  // A no-op on the web and in older app versions.
  function metaEvent(name, params) {
    try {
      var P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.MetaEvents;
      if (P && P.logEvent) P.logEvent({ name: name, params: params || {} }).catch(function () {});
    } catch (e) {}
  }
  // "Invite sent" goes to Meta as the standard Unlock achievement event
  // (Meta's app campaigns can only optimize for standard events), once per
  // room, so a campaign can aim for people who actually send invites.
  function metaInviteSent() {
    try {
      var k = "nearuneMetaInvite:" + ROOM;
      if (localStorage.getItem(k)) return;
      localStorage.setItem(k, "1");
    } catch (e) {}
    metaEvent("fb_mobile_achievement_unlocked", { fb_description: "invite_sent" });
    googleEvent("invite_sent", {});
  }
  var clearRegErrorShown = function () {};
  // Quietly tidies a typed name instead of rejecting it: extra spaces,
  // trailing punctuation/emoji and lead-ins like "my name is" / "I'm" go.
  // Accents, non-Latin scripts and single words are left alone.
  var regCityTried = false, regCityFilled = false;
  function cleanName(n) {
    var x = String(n || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    x = x.replace(/^(my name is|my name's|i am|i'm|this is|call me)\s+(?=\S)/i, "");
    x = x.replace(/[\s.!?,;:\u2026]+$/, "").replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]+$/u, "").trim();
    return x;
  }
  function fillerName(n) {
    var x = String(n || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[.!?,]+$/, "").trim();
    return x === "test";
  }
  function submitRegister() {
    var name = cleanName(registerDraft.name), email = registerDraft.email.trim();
    funnelPing("reg_clicked");
    // Blank fields: name first (it's the top box), then city. The empty box
    // gets a red outline and focus, and the button says what's missing, so a
    // tap on Continue never looks like nothing happened.
    regErrField = "";
    if (!name) { funnelPing("reg_err_name"); regErrField = "name"; regError = t("Almost there! What should your friend call you? Add your name and you're in."); renderApp(); return; }
    // Only the literal name "test" is turned away. Other filler words the phone
    // keyboard suggests ("I", "I'm", "The"...) were once blocked too, but that
    // stopped real people at the form, so they are accepted now.
    if (fillerName(name)) { funnelPing("reg_err_filler"); regErrField = "name"; regError = t("Please enter the name your friend knows you by. It's what your invite will show."); renderApp(); return; }
    // Empty city: fill it quietly from the connection, then the phone's time
    // zone, and carry on. Only complain if both come up empty.
    if (!registerDraft.location.trim() && !regCityTried) {
      regCityTried = true; regBusy = true; renderApp();
      var finishCity = function (c) { regBusy = false; if (c && !registerDraft.location.trim()) registerDraft.location = c; submitRegister(); };
      fetch("/api/ip-city").then(function (r) { return r.json(); }).then(function (d) { finishCity((d && d.label) || tzCityGuess()); }).catch(function () { finishCity(tzCityGuess()); });
      return;
    }
    regCityTried = false;
    if (!registerDraft.location.trim()) { funnelPing("reg_err_city"); regErrField = "city"; regError = t("Enter the city where you're based."); renderApp(); return; }
    if (locCityBlocks) { funnelPing("reg_err_city"); regErrField = "city"; regError = locCityError; renderApp(); return; }
    // Only the first registrant's choice is asked for (see
    // registrationFlow()) and only their choice is ever saved (the server
    // ignores a relationship on a room that already has one) — so this is
    // only required when it's actually shown.
    regBusy = true; regError = ""; renderApp();
    fetch(RP + "/api/register", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ who: viewerKey, name: name, contact: email, location: registerDraft.location.trim(), language: (registerDraft.language.trim() || (typeof phoneLanguageName === "function" ? phoneLanguageName() : "") || ""), tz: browserTz(), relationship: registerDraft.relationship || undefined, military: !!registerDraft.military, roomName: soloRegistration ? (registerDraft.roomName || "").trim() || undefined : undefined })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        regBusy = false;
        if (!res.ok) {
          funnelPing("reg_err_server");
          // City not found (Mark, Dec 4): someone in Egypt typed their name
          // into the city box, was told "enter a city" five times and left.
          // Fill in the city from their connection once and let them carry
          // on with one tap; they can still change it first.
          if (res.data && res.data.error === "city_required" && !regCityFilled) {
            regCityFilled = true; regBusy = true; renderApp();
            var typedLoc = registerDraft.location.trim();
            var useCity = function (c) {
              regBusy = false;
              if (c && c.toLowerCase() !== typedLoc.toLowerCase()) {
                registerDraft.location = c; regErrField = "";
                regError = t("We couldn't find that city, so we filled in where you are now. Change it if it's wrong, then tap Continue.");
              } else {
                regErrField = "city";
                regError = t("Please enter a city, not just a state or country (for example, Los Angeles, CA).");
              }
              renderApp();
            };
            fetch("/api/ip-city").then(function (r) { return r.json(); }).then(function (d) { useCity((d && d.label) || tzCityGuess()); }).catch(function () { useCity(tzCityGuess()); });
            return;
          }
          if (res.data && res.data.error === "city_required") regErrField = "city";
          regError = res.data && res.data.error === "inappropriate_name"
            ? t("Please choose a different room name.")
            : res.data && res.data.error === "region_unavailable"
            ? t("Nearune isn't available in that location.")
            : res.data && res.data.error === "city_required"
            ? t("Please enter a city, not just a state or country (for example, Los Angeles, CA).")
            : res.data && res.data.error === "rate_limited"
            ? t("Too many attempts — wait a bit and try again.")
            : t("Couldn't register — try again.");
          renderApp(); return;
        }
        nrTrack("signed_up");
        metaSignup(soloRegistration ? "room" : "invite");
        lastConfirmUrl = res.data._confirmUrl || "";
        if (email) {
          lastConfirmEmail = email;
          try { localStorage.setItem(confirmEmailKey(), email); } catch (e) {}
        }
        state = res.data;
        showRegisterForm = false;
        if (ROOM) { try { localStorage.setItem(MY_ROOM_LS_KEY, ROOM); } catch (e) {} }
        regError = res.data._emailSent === false ? t("Registered, but the email failed to send — try again.") : "";
        renderApp();
        saveFirstAnswer();
        saveInviteAnswer();
      })
      .catch(function () { regBusy = false; regError = t("Something went wrong — try again."); renderApp(); });
  }

  var regShowEmail = false;
  // Logo + name (and a way back to the rooms screen) above the sign-up card.
  function regShell(card) {
    var top = h("div", { class: "reg-top" }, [
      // Someone opening an invite has no rooms yet: no "‹ Rooms" link.
      inviteParams ? null : h("a", { class: "reg-back", href: "/home", text: "\u2039 " + t("Rooms") }),
      h("img", { src: "/apple-touch-icon.png", alt: "" }),
      h("div", { class: "reg-name", text: "Nearune" })
    ]);
    var lv = inviteParams ? null : leaveRoomButton();
    return h("div", {}, [top, card, lv ? h("div", { class: "switch-row", style: "justify-content:center;margin-top:10px;" }, [lv]) : null]);
  }

  // Question first (new room creators): who it's for (picks the question
  // set) -> today's question and an answer box -> name, city, language.
  // The answer is saved right after sign-up.
  var QUESTION_FIRST = false;
  var fq = { step: "who", rel: "", text: "", q: "" };
  // Kept on this phone too, so leaving the app, going back or a reload
  // doesn't lose the choice or the answer they already typed.
  var FQ_LS_KEY = "nearuneFirstAnswer:" + ROOM;
  function saveFq() { try { localStorage.setItem(FQ_LS_KEY, JSON.stringify({ step: fq.step, rel: fq.rel, text: fq.text, q: fq.q, at: Date.now() })); } catch (e) {} }
  try {
    var fqSaved = JSON.parse(localStorage.getItem(FQ_LS_KEY) || "null");
    if (fqSaved && Date.now() - (fqSaved.at || 0) < 14 * 86400000 && fqSaved.step !== "done") {
      fq.rel = fqSaved.rel || ""; fq.text = fqSaved.text || ""; fq.q = fqSaved.q || "";
      fq.step = fqSaved.step === "details" && fq.text ? "details" : fq.rel ? "answer" : "who";
      if (fq.rel) registerDraft.relationship = fq.rel;
      if (fq.step === "details") registerDraft.showLanguage = true;
    }
  } catch (e) {}
  // Calm reassurance under the first screens: what Nearune does NOT ask for.
  function privacyNote(text) {
    return h("div", { class: "priv-note" }, [h("span", { class: "priv-lock", text: "\uD83D\uDD12" }), h("span", { text: text })]);
  }
  function firstQuestionFlow() {
    var card;
    if (!fq.rel) {
      funnelPing("fq_who");
      card = h("div", { class: "card" }, [
        h("p", { class: "reg-title", text: t("Who would you love to hear from every day?") }),
        h("p", { class: "reg-sub", text: t("Nearune gives you both one question a day. Pick one to see today's question.") })
      ]);
      var whoPriv = privacyNote(t("Nearune never saves the phone number or email you send your invite to."));
      var chips = h("div", { class: "reg-chips", style: "margin-top:14px;" });
      RELATIONSHIPS.forEach(function (pair) {
        var chip = h("button", { type: "button", class: "reg-chip", text: t(pair[1]) });
        chip.addEventListener("click", function () { fq.rel = pair[0]; registerDraft.relationship = pair[0]; fq.step = "answer"; saveFq(); renderApp(); });
        chips.appendChild(chip);
      });
      card.appendChild(chips);
      // Many people arrive from an ad with no one in mind yet: Make a friend
      // matches them with another person instead of leaving them stuck here.
      var notSure = h("button", { type: "button", class: "switch-link", text: "\uD83E\uDD1D " + t("Not sure yet? Match me with someone") });
      notSure.style.cssText = "display:block;margin:16px auto 0;font-size:0.95rem;";
      notSure.addEventListener("click", function () { funnelPing("fq_friend"); location.href = "/home?friend=1"; });
      card.appendChild(notSure);
      card.appendChild(whoPriv);
      return regShell(card);
    }
    funnelPing("fq_question");
    var key = dateKey(new Date());
    var q = questionForKey(key);
    card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Today's question") })]),
      h("p", { class: "question", text: q }),
      uiTranslateBlock(q, null)
    ]);
    var form = h("div", { class: "answer-form" });
    var ta = document.createElement("textarea");
    ta.placeholder = t("Type your answer…");
    ta.value = fq.text;
    ta.addEventListener("input", function () { fq.text = ta.value; saveFq(); if (ta.value.trim()) funnelPing("fq_typed"); });
    var send = h("button", { class: "send-btn", text: t("Send") });
    send.addEventListener("click", function () {
      if (!fq.text.trim()) { ta.focus(); return; }
      funnelPing("fq_sent");
      fq.q = q; fq.step = "details"; saveFq();
      registerDraft.showLanguage = true;
      renderApp();
      try { window.scrollTo(0, 0); } catch (e) {}
    });
    form.appendChild(ta); form.appendChild(send);
    card.appendChild(form);
    card.appendChild(h("p", { class: "puzzle-guess-note", style: "margin-top:10px;", text: t("They'll answer the same question, and you'll see each other's answers.") }));
    card.appendChild(privacyNote(t("No account, no password. Your answers are shared only with the person you invite.")));
    var back = h("button", { type: "button", class: "reg-more", text: "\u2039 " + t("Someone else") });
    back.addEventListener("click", function () { fq.rel = ""; registerDraft.relationship = ""; fq.step = "who"; saveFq(); renderApp(); });
    card.appendChild(back);
    return regShell(card);
  }
  // Right after sign-up: save the answer they wrote first. If the day turned
  // over in between (a different question now), it stays in the answer box.
  // Answer first (Mark, Dec 3): the invited friend answered on the invite
  // page before joining. Save it to the invite's question day right after
  // they join, then show both answers together (inviteRevealCard).
  var inviteRevealDay = "";
  function saveInviteAnswer() {
    if (!ROOM || !viewerKey) return;
    var k = "nearuneInviteAnswer:" + ROOM, saved = null;
    try { saved = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) {}
    try { localStorage.removeItem(k); } catch (e) {}
    if (!saved || !saved.text || !String(saved.text).trim()) return;
    var day = /^\d{4}-\d{2}-\d{2}$/.test(saved.qKey || "") ? saved.qKey : (state && state.todayKey) || dateKey(new Date());
    api("/api/answer", { date: day, who: viewerKey, text: String(saved.text).trim().slice(0, 2000) })
      .then(function () { return fetch(RP + "/api/state?who=" + encodeURIComponent(viewerKey)).then(function (r) { return r.json(); }); })
      .then(function (st) { if (st && st.people) state = st; funnelPing("friend_answered_first"); inviteRevealDay = day; renderApp(); })
      .catch(function () { draftText = String(saved.text); renderApp(); });
  }
  // Right after that: the question with both answers, the payoff for
  // answering first. Closes for good with "Got it".
  function inviteRevealCard() {
    if (!inviteRevealDay || !state || !state.answers) return null;
    var e = state.answers[inviteRevealDay] || {}, ok = otherKeyOf(viewerKey);
    var mine = e[viewerKey] && e[viewerKey].text, theirs = e[ok] && e[ok].text;
    if (!mine) return null;
    var name = personName(ok);
    var kids = [
      h("div", { class: "eyebrow" }, [h("span", { text: theirs ? t("You both answered") : t("Your answer is saved") })]),
      h("p", { class: "question", text: t(questionForKey(inviteRevealDay)) }),
      h("div", { style: "background:#F6EEE8;color:#1F1A17;text-shadow:none;border-radius:16px;padding:12px 14px;margin-top:8px;" }, [h("b", { text: name }), h("p", { style: "margin:4px 0 0;color:#3A2E26;text-shadow:none;", text: theirs || tTemplate("{name} hasn't answered yet. You'll see it the moment they do.", { name: name }) })]),
      h("div", { style: "background:#FBF3E6;color:#1F1A17;text-shadow:none;border-radius:16px;padding:12px 14px;margin-top:8px;" }, [h("b", { text: t("You") }), h("p", { style: "margin:4px 0 0;color:#3A2E26;text-shadow:none;", text: mine })])
    ];
    var got = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: t("Got it") });
    got.style.cssText = "width:100%;margin-top:12px;";
    got.addEventListener("click", function () { inviteRevealDay = ""; renderApp(); });
    kids.push(got);
    return h("div", { class: "picker-overlay", style: "z-index:55;" }, [h("div", { class: "picker-card" }, kids)]);
  }
  function saveFirstAnswer() {
    if (fq.step !== "details" || !fq.text.trim()) return;
    var text = fq.text.trim(), asked = fq.q;
    fq.step = "done";
    try { localStorage.removeItem(FQ_LS_KEY); } catch (e) {}
    var key = dateKey(new Date());
    if (questionForKey(key) !== asked) { draftText = text; return; }
    api("/api/answer", { date: key, who: viewerKey, text: text })
      .then(function () { return fetch(RP + "/api/state?who=" + encodeURIComponent(viewerKey)).then(function (r) { return r.json(); }); })
      .then(function (st) { if (st && st.people) state = st; renderApp(); })
      .catch(function () { draftText = text; renderApp(); });
  }

  function registrationFlow() {
    var mine = state.people && state.people[viewerKey];
    var awaiting = state.pendingConfirm && state.pendingConfirm[viewerKey];
    if (mine && awaiting && !showRegisterForm) {
      funnelPing("confirm_screen");
      var wait = h("div", { class: "card" }, [
        h("div", { class: "eyebrow" }, [h("span", { text: t("Almost there") })]),
        h("p", { class: "question", text: t("Check your email for a confirmation link.") }),
        h("p", { class: "puzzle-guess-note", text: t("Don't see it? Check your spam folder.") })
      ]);
      var sentTo = sentToEmail();
      if (sentTo) wait.insertBefore(h("p", { class: "puzzle-guess-note", style: "font-weight: 600; word-break: break-all;", text: tTemplate("Sent to {email}", { email: sentTo }) }), wait.children[2]);
      if (regError) wait.appendChild(h("p", { class: "puzzle-guess-note", text: t(regError) }));
      var rowBtns = [];
      var again = h("button", { class: "switch-link", style: "color: var(--ink); font-size: 0.9rem; padding: 6px;", text: t("Resend confirmation") });
      again.addEventListener("click", function () {
        if (!registerDraft.email) registerDraft.email = sentTo;
        if (!registerDraft.name && mine.name) registerDraft.name = mine.name;
        if (!registerDraft.location && mine.location) registerDraft.location = mine.location;
        showRegisterForm = true; renderApp();
      });
      rowBtns.push(again);
      var wrongEmail = h("button", { class: "switch-link", style: "color: var(--ink); font-size: 0.9rem; padding: 6px;", text: t("Wrong email? Use a different one") });
      wrongEmail.addEventListener("click", function () {
        registerDraft.email = "";
        if (!registerDraft.name && mine.name) registerDraft.name = mine.name;
        if (!registerDraft.location && mine.location) registerDraft.location = mine.location;
        showRegisterForm = true; renderApp();
      });
      rowBtns.push(wrongEmail);
      // No email provider configured (sandbox) or the email just failed to
      // send — either way this link finishes the same confirmation an email
      // would have, without waiting on one.
      if (lastConfirmUrl) rowBtns.push(copyLinkButton(lastConfirmUrl, t("Copy confirmation link")));
      wait.appendChild(h("div", { class: "switch-row" }, rowBtns));
      return wait;
    }
    var card = h("div", { class: "card" }, [
      h("p", { class: "reg-title", text: fq.step === "details" ? t("Last step: who's it from?") : soloRegistration ? t("Let's set up your Nearune") : tTemplate("You're registering as {name}.", { name: personName(viewerKey) }) }),
      h("p", { class: "reg-sub", text: fq.step === "details" ? t("Your name, city and language, so they know who's answering and where you are. Then you'll invite them.") : soloRegistration ? t("Just your name and city, then you can invite someone.") : "" })
    ]);
    if (soloRegistration) card.appendChild(privacyNote(t("A first name or nickname is fine, and just your city, never your exact location. They're used only inside Nearune and never sold or shared with advertisers.")));
    var form = h("div", { class: "puzzle-setup" });
    applySavedProfile(registerDraft);
    applyPhoneLanguage(registerDraft);
    funnelPing("reg_screen");
    // Sign-up asks only for a name and a city. The city is filled in ahead of
    // time from the phone's approximate location (their internet connection,
    // no permission pop-up) and can be changed. Language is worked out from
    // the city and the phone; who the room is for is asked on the invite
    // card; military time is a setting in the room.
    form.appendChild(h("div", { class: "reg-label", text: t("Your name") }));
    var nameInputEl = textField(registerDraft.name, "What your friend calls you", function (v) { registerDraft.name = v; if (v) funnelPing("reg_name"); if (v && regErrField === "name") { regErrField = ""; regError = ""; clearRegErrorShown(); } });
    form.appendChild(nameInputEl);
    if (!registerDraft.name && !registerDraft.nameFocusDone) { setTimeout(function () { try { if (document.contains(nameInputEl) && !registerDraft.name) { nameInputEl.focus(); registerDraft.nameFocusDone = true; } } catch (e) {} }, 150); }
    form.appendChild(h("div", { class: "reg-label", text: t("Your city") }));
    lastLocInputEl = textField(registerDraft.location, "City (e.g. Los Angeles, CA)", function (v) { registerDraft.location = v; registerDraft.locationTouched = true; if (v) funnelPing("reg_city"); if (v && regErrField === "city") { regErrField = ""; regError = ""; clearRegErrorShown(); } suggestLanguageFromLocation(registerDraft, v); });
    form.appendChild(lastLocInputEl);
    form.appendChild(makeLocButton(registerDraft));
    form.appendChild(makeLocNote());
    form.appendChild(makeLocChoices());
    if (!registerDraft.location && !registerDraft.ipCityTried) {
      registerDraft.ipCityTried = true;
      var fillCity = function (label) {
        if (!label || registerDraft.location || registerDraft.locationTouched) return;
        registerDraft.location = label;
        if (lastLocInputEl && document.body.contains(lastLocInputEl)) lastLocInputEl.value = label;
        suggestLanguageFromLocation(registerDraft, label);
      };
      // If the connection lookup comes back empty, fall back to the city in
      // the phone's time zone (America/Los_Angeles -> Los Angeles). It can
      // still be changed; it just means the box is rarely blank.
      fetch("/api/ip-city").then(function (r) { return r.json(); }).then(function (d) {
        fillCity((d && d.label) || tzCityGuess());
      }).catch(function () { fillCity(tzCityGuess()); });
    }
    if (registerDraft.showLanguage) {
      form.appendChild(h("div", { class: "reg-label", text: t("Language") }));
      form.appendChild(languageSelectField(registerDraft.language, function (v) { registerDraft.language = v; registerDraft.languageTouched = true; }));
    } else {
      var langLink = h("button", { type: "button", class: "reg-more", text: t("Language:") + " " + (registerDraft.language || "English") + " \u00b7 " + t("Change") });
      langLink.addEventListener("click", function () { registerDraft.showLanguage = true; renderApp(); });
      form.appendChild(langLink);
    }
    // Email is optional: only for getting the room back on a new phone.
    if (regShowEmail || registerDraft.email) {
      var regEmailInput = textField(registerDraft.email, "Email (optional)", function (v) { registerDraft.email = v; if (v) funnelPing("reg_email"); });
      regEmailInput.setAttribute("inputmode", "email");
      regEmailInput.setAttribute("autocapitalize", "off");
      regEmailInput.setAttribute("autocorrect", "off");
      regEmailInput.setAttribute("autocomplete", "email");
      form.appendChild(regEmailInput);
      form.appendChild(h("p", { class: "puzzle-guess-note", text: t("Only used to confirm it's you and help you find your room again.") }));
    } else {
      var more = h("button", { type: "button", class: "reg-more", text: t("Add an email to recover your room later") });
      more.addEventListener("click", function () { regShowEmail = true; renderApp(); });
      form.appendChild(more);
    }
    var regErrNote = regError ? h("p", { class: "puzzle-guess-note", style: "color: var(--danger, #B3361F);", text: t(regError) }) : null;
    if (regErrNote) form.appendChild(regErrNote);
    var errEl = regErrField === "name" ? nameInputEl : regErrField === "city" ? lastLocInputEl : null;
    if (errEl) {
      errEl.style.borderColor = "#B3361F";
      errEl.style.boxShadow = "0 0 0 3px rgba(179,54,31,0.18)";
      setTimeout(function () { try { errEl.focus(); errEl.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }, 60);
    }
    var btnLabel = regBusy ? t("Just a moment…") : regErrField === "name" ? t("Add your name to continue") : regErrField === "city" ? t("Add your city to continue") : fq.step === "details" ? t("Save my answer") : t("Continue");
    var btn = h("button", { class: "puzzle-upload-btn reg-cta", text: btnLabel });
    btn.disabled = regBusy;
    btn.addEventListener("click", submitRegister);
    form.appendChild(btn);
    // As soon as they type into the box that was missing, the red outline,
    // the error line and "Add your name to continue" go away. They used to
    // stay until the next tap, so people who had just typed their name still
    // saw it rejected, and many gave up there.
    clearRegErrorShown = function () {
      try {
        if (errEl) { errEl.style.borderColor = ""; errEl.style.boxShadow = ""; }
        if (regErrNote && regErrNote.parentNode) regErrNote.parentNode.removeChild(regErrNote);
        btn.textContent = fq.step === "details" ? t("Save my answer") : t("Continue");
      } catch (e) {}
    };
    if (fq.step === "details") {
      var backAns = h("button", { type: "button", class: "reg-more", text: "\u2039 " + t("Back to my answer") });
      backAns.addEventListener("click", function () { fq.step = "answer"; saveFq(); renderApp(); });
      form.appendChild(backAns);
    }
    card.appendChild(form);
    if (!soloRegistration) {
      var sw = h("button", { class: "switch-link", text: tTemplate("Not {name}? Switch", { name: personName(viewerKey) }) });
      sw.addEventListener("click", function () { viewerKey = null; previewKey = null; weatherExpanded = false; try { localStorage.removeItem(VIEWER_LS_KEY); } catch (e) {} renderApp(); });
      card.appendChild(h("div", { class: "switch-row" }, [sw]));
    }
    return regShell(card);
  }

  var lastInviteUrl = "";
  var lastAppStoreUrl = "";
  function submitInvite() {
    var email = inviteEmailDraft.trim();
    if (!email) { regError = t("Enter an email (or Instagram handle) first."); renderApp(); return; }
    regBusy = true; regError = ""; renderApp();
    fetch(RP + "/api/invite", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(withInviteQuestion({ who: viewerKey, contact: email }))
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        regBusy = false;
        if (!res.ok) {
          regError = res.data && res.data.error === "rate_limited"
            ? t("Too many attempts — wait a bit and try again.")
            : res.data && res.data.error === "email_unverified"
            ? t("Confirm your own email first to send an invite by email. Or use \"Send a link by text\" below.")
            : t("Couldn't send invite — try again.");
          renderApp(); return;
        }
        lastInviteUrl = res.data._inviteUrl || "";
        lastAppStoreUrl = res.data._appStoreUrl || "";
        if (!res.data._viaHandle) {
          lastInviteEmail = email;
        }
        state = res.data;
        showInviteForm = false;
        if (res.data._emailSent !== false) { showEmailInvite = false; inviteEmailDraft = ""; funnelPing("invite_emailed"); }
        regError = res.data._emailSent === false ? t("Saved, but the email failed to send — try again.") : "";
        renderApp();
      })
      .catch(function () { regBusy = false; regError = t("Something went wrong — try again."); renderApp(); });
  }

  function inviteStoreUrl() {
    if (lastAppStoreUrl) return lastAppStoreUrl;
    return APP_STORE_URL && !/^__APP/.test(APP_STORE_URL) ? APP_STORE_URL : "";
  }
  // The text a person sends: app link, invite link, and the room code so the
  // partner can still get in by typing it if the link gets lost.
  // Just the link: iMessage and WhatsApp only turn a message into a preview
  // card (logo + "Mark invited you to Nearune") when the link is all it holds.
  // What the Copy link button puts on the clipboard: a short note from the
  // sender, today's question, then the link. (The share sheet still sends the
  // bare link; Messages shows the invite page's preview card under it.)
  // The language the invite goes out in: the message they send, the chat
  // preview card and the invite page. Starts as the inviter's own language;
  // the "Invitation language" picker on the invite card can change it.
  var inviteLangName = "";
  var inviteMsgTr = {};
  // Opening line of a follow-up (the 1-hour / 1-day / 2-day reminders open
  // the "They haven't joined yet" card, and what it sends starts with this).
  // One per reminder: 1 hour, day 1, day 2, last day (link about to expire).
  var FOLLOWUP_LINES = [
    "Hey! Did you see my Nearune invite? It's really from me, not spam.",
    "Hey! Just making sure my Nearune invite didn't get lost. It's really from me, not spam.",
    "Today's question made me think of you. Want to answer it with me?",
    "Last nudge, I promise! My invite link stops working soon. I'd really love to do this with you."
  ];
  // The invite reads as a note from the person, not an app ad (Mark, Nov 28:
  // an invite should feel like a chance to stay close, not a favor). No app
  // name in the text: the link preview card under it already shows Nearune.
  var INVITE_OPENER = "I'd love to hear from you more. I saved us a spot where we each answer one question a day and see each other's answers.";
  // App first (Mark, Dec 8): the message itself says to get the app from the link.
  var INVITE_LINK_LINE = "Get Nearune and it opens right into our spot:";
  // Store links instead of a page link (Mark, Dec 8): /a/ goes to the App
  // Store, /g/ to Google Play, each then straight into this room.
  var INVITE_IPHONE = "iPhone:", INVITE_ANDROID = "Android:";
  function storeLink(url, kind) { return String(url || "").replace("/j/", "/" + kind + "/"); }
  var INVITE_ANSWERED_LINE = "I answered today's question for you:";
  var INVITE_UNLOCK_LINE = "Answer yours to see mine.";
  var INVITE_MSG_STRINGS = [INVITE_OPENER, "Happy Thanksgiving! I'm thankful for you. Nearune gives us one question a day, and we see each other's answers.", "Today's question:", INVITE_LINK_LINE, INVITE_IPHONE, INVITE_ANDROID, INVITE_ANSWERED_LINE, INVITE_UNLOCK_LINE].concat(FOLLOWUP_LINES);
  function myLanguageName() {
    var me = state && state.people && state.people[viewerKey];
    return (me && me.language && LANG_NAME_TO_CODE[String(me.language).toLowerCase()] && !/^(gib|tlh)$/.test(LANG_NAME_TO_CODE[String(me.language).toLowerCase()])) ? me.language : "English";
  }
  function inviteLanguage() { return inviteLangName || myLanguageName(); }
  function inviteLangCode() { return LANG_NAME_TO_CODE[inviteLanguage().toLowerCase()] || "en"; }
  // A line in the invite's language: the app's own translation when it's
  // the inviter's language, otherwise one fetched when they picked it.
  function tInvite(s) {
    if (inviteLanguage() === myLanguageName()) return t(s);
    var c = inviteLangCode();
    if (c === "en") return s;
    return (inviteMsgTr[c] && inviteMsgTr[c][s]) || s;
  }
  function loadInviteTranslations(code, extra) {
    if (code === "en") return;
    var texts = INVITE_MSG_STRINGS.concat(extra || []).filter(function (x) { return x && !(inviteMsgTr[code] && inviteMsgTr[code][x]); });
    if (!texts.length) return;
    fetch(RP + "/api/translate-batch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ target: code, texts: texts }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var out = (d && d.translated) || [];
        inviteMsgTr[code] = inviteMsgTr[code] || {};
        texts.forEach(function (x, i) { if (out[i]) inviteMsgTr[code][x] = out[i]; });
      }).catch(function () {});
  }
  function todaysQuestionText() {
    try { if (state && state.todayKey) return questionForKey(state.todayKey) || ""; } catch (e) {}
    return "";
  }
  // "Invitation language: [French ▾]" on the invite card.
  function inviteLangRow() {
    var sel = document.createElement("select");
    sel.className = "lang-select";
    sel.style.cssText = "width:auto !important;flex:0 1 auto;max-width:50%;min-width:0;padding:6px 10px;font-size:0.9rem;margin-left:8px;";
    LANGUAGES.filter(function (p) { return !/^(gib|tlh)$/.test(p[1]); }).slice().sort(function (a, b) { return a[0].localeCompare(b[0]); }).forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0]; opt.textContent = pair[0];
      if (pair[0] === inviteLanguage()) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", function () {
      inviteLangName = sel.value;
      loadInviteTranslations(inviteLangCode(), [todaysQuestionText()]);
      // The invite link stays the same; the server just notes the language
      // for the preview card and the invite page.
      fetch(RP + "/api/invite-lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, lang: inviteLangName }) }).catch(function () {});
      funnelPing("invite_lang_changed");
    });
    return h("div", { style: "display:flex;align-items:center;justify-content:center;margin-top:12px;font-size:0.9rem;color:var(--ink-soft,#6F6054);" }, [
      h("span", { style: "white-space:nowrap;", text: "\uD83C\uDF10 " + t("Invitation language") }), sel
    ]);
  }
  // US Thanksgiving weekend (Thu Nov 26 to Sun Nov 29, 2026), for people on
  // US time zones: a thankful invite card title and message.
  function thanksgivingNow() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (!/^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Boise|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Menominee|Juneau|Sitka|Nome|Adak)|Pacific\/Honolulu)$/.test(tz)) return false;
      var d = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      return d >= "2026-11-26" && d <= "2026-11-29";
    } catch (e) { return false; }
  }
  // Which app the iPhone share screen sent the invite through (1.04+).
  function shareActivityName(a) {
    a = String(a || "");
    if (/UIKit\.activity\.Message/i.test(a)) return "messages";
    if (/UIKit\.activity\.Mail|mobilemail|gmail|outlook/i.test(a)) return "mail";
    if (/CopyToPasteboard/i.test(a)) return "copy";
    if (/whatsapp/i.test(a)) return "whatsapp";
    if (/messenger/i.test(a)) return "messenger";
    if (/instagram/i.test(a)) return "instagram";
    if (/telegra/i.test(a)) return "telegram";
    if (/viber|line|kakao|wechat|signal|snapchat|facebook/i.test(a)) return "otherchat";
    return "other";
  }
  // A day after the invite went out: "Did they get your invite?" One tap,
  // so we learn whether invites reach people (most leave no trace).
  var REACH_KEY = "nearuneReach:" + ROOM;
  function reachQuestion() {
    var ans = "";
    try { ans = localStorage.getItem(REACH_KEY) || ""; } catch (e) {}
    var box = h("div", { style: "background:var(--cream,#FFF7EC);color:#1F1A17;text-shadow:none;border:1px solid var(--line,#E8D9C8);border-radius:14px;padding:12px 14px;margin:12px 0 0;text-align:center;" });
    if (ans) {
      box.appendChild(h("p", { style: "margin:0;font-size:0.92rem;", text: ans === "unsure" ? t("Thanks! A quick follow-up often helps. Tap Send it again below.") : ans === "notsent" ? t("Thanks! Tap Send it again below whenever you're ready.") : t("Thanks! We'll let you know as soon as they join.") }));
      return box;
    }
    box.appendChild(h("p", { style: "margin:0 0 8px;font-weight:700;", text: t("Did they get your invite?") }));
    [["yes", t("Yes, they saw it")], ["unsure", t("Not sure")], ["notsent", t("I didn't send it")]].forEach(function (o) {
      var b = h("button", { type: "button", class: "picker-btn", text: o[1] });
      b.style.cssText = "margin:4px;";
      b.addEventListener("click", function () { funnelPing("reach_" + o[0]); try { localStorage.setItem(REACH_KEY, o[0]); } catch (e) {} renderApp(); });
      box.appendChild(b);
    });
    return box;
  }
  // The inviter's own words at the top of the invite (Mark, Nov 29): a line
  // in their voice is the strongest sign it's really them, not spam.
  function myInviteLineKey() { return "nearuneInviteLine:" + (ROOM || "main"); }
  function myInviteLine() { try { return String(localStorage.getItem(myInviteLineKey()) || "").trim(); } catch (e) { return ""; } }
  function inviteMessage(url) {
    var q = todaysQuestionText();
    var own = myInviteLine();
    // Answer first (Mark, Dec 3): when the inviter already answered, the
    // message says so; the friend answers theirs to see it.
    var answered = q && iAnsweredToday();
    return (own ? own + "\n\n" : "") + (resendOpen && inviteWentOut() ? tInvite(FOLLOWUP_LINES[resendN] || FOLLOWUP_LINES[0]) + "\n\n" : "") +
      tInvite(thanksgivingNow() ? "Happy Thanksgiving! I'm thankful for you. Nearune gives us one question a day, and we see each other's answers." : INVITE_OPENER) +
      (q ? "\n\n" + tInvite(answered ? INVITE_ANSWERED_LINE : "Today's question:") + " \u201c" + tInvite(q) + "\u201d" + (answered ? " " + tInvite(INVITE_UNLOCK_LINE) : "") : "") +
      "\n\n" + tInvite(INVITE_LINK_LINE) + "\n\n" + tInvite(INVITE_IPHONE) + " " + storeLink(url, "a") + "\n\n" + tInvite(INVITE_ANDROID) + " " + storeLink(url, "g");
  }
  function iAnsweredToday() {
    try {
      var k = state && state.todayKey, a = k && state.answers && state.answers[k];
      return !!(a && viewerKey && a[viewerKey] && a[viewerKey].text);
    } catch (e) { return false; }
  }
  // Answer first (Mark, Dec 3): on the invite card, the inviter answers
  // today's question before sending. The invite then carries "I answered,
  // answer yours to see mine", a real reason to open it. Skippable.
  var inviteAnswerDraft = "", inviteAnswerBusy = false, inviteAnswerSkipped = false;
  function inviteAnswerBlock() {
    var q = todaysQuestionText();
    if (!q) return null;
    var box = h("div", { style: "margin-top:8px;padding:14px;border-radius:16px;background:#F6E6D6;color:#1F1A17;text-shadow:none;text-align:left;" });
    box.appendChild(h("p", { style: "margin:0 0 8px;font-weight:800;font-size:1.05rem;color:#1F1A17;", text: t(q) }));
    if (iAnsweredToday()) {
      box.appendChild(h("p", { style: "margin:0;color:#5C3A28;", text: "\u2713 " + t("Your answer is in. They'll see it once they answer theirs.") }));
      return box;
    }
    var ta = document.createElement("textarea");
    ta.rows = 3; ta.placeholder = t("Type your answer…"); ta.value = inviteAnswerDraft; ta.className = "inv-ans-ta";
    ta.style.cssText = "width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #D9B99B;border-radius:14px;background:#FFF8F1;color:#1F1A17;font:inherit;font-size:1rem;resize:vertical;";
    ta.addEventListener("input", function () { inviteAnswerDraft = ta.value; });
    box.appendChild(ta);
    var save = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: inviteAnswerBusy ? t("Saving…") : t("Save my answer") });
    // Fixed colors: this box is always cream, even on the sky look.
    save.style.cssText = "width:100%;margin-top:10px;background:#A8522A;color:#FFF8F1;border:0;";
    save.addEventListener("click", function () {
      var text = (inviteAnswerDraft || "").trim();
      if (!text || inviteAnswerBusy) { ta.focus(); return; }
      inviteAnswerBusy = true; renderApp();
      api("/api/answer", { date: state.todayKey, who: viewerKey, text: text }).then(function (d) {
        inviteAnswerBusy = false; inviteAnswerDraft = "";
        if (d && d.people) state = d;
        funnelPing("invite_answered_first");
        renderApp();
      }).catch(function () { inviteAnswerBusy = false; renderApp(); });
    });
    box.appendChild(save);
    box.appendChild(h("p", { style: "margin:8px 0 0;font-size:0.85rem;color:#5C3A28;text-align:center;", text: t("Your answer stays hidden until they answer theirs. That's the reason they'll open your invite.") }));
    return box;
  }
  // Today's question rides along with the invite so the invite page can
  // show it ("Here's today's question"). The server only shows it if it's
  // one of Nearune's own questions.
  function withInviteQuestion(body) {
    try {
      var k = state && state.todayKey;
      if (k) { body.q = questionForKey(k); body.qKey = k; }
    } catch (e) {}
    try { body.lang = inviteLanguage(); } catch (e) {}
    return body;
  }
  function submitInviteLink() {
    regBusy = true; regError = ""; renderApp();
    fetch(RP + "/api/invite", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(withInviteQuestion({ who: viewerKey, via: "link" }))
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        regBusy = false;
        if (!res.ok) {
          regError = res.data && res.data.error === "rate_limited"
            ? t("Too many attempts — wait a bit and try again.")
            : t("Couldn't get an invite link — try again.");
          renderApp(); return;
        }
        lastInviteUrl = res.data._inviteUrl || "";
        lastAppStoreUrl = res.data._appStoreUrl || "";
        state = res.data;
        showInviteForm = false;
        regError = "";
        renderApp();
      })
      .catch(function () { regBusy = false; regError = t("Something went wrong — try again."); renderApp(); });
  }

  // One server log line per Send tap: what the share screen reported.
  function shareLog(result, via) {
    try { fetch(RP + "/api/invite-share", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ result: result, via: via }) }).catch(function () {}); } catch (e) {}
  }
  function copyLinkButton(url, label, cls) {
    var labelText = label || t("Copy invite link");
    var btn = h("button", { class: cls || "switch-link", text: labelText });
    if (!cls) btn.style.cssText = "color: var(--ink); font-size: 0.9rem; padding: 6px;";
    btn.addEventListener("click", function () {
      var done = function () { btn.textContent = t("Copied!"); setTimeout(function () { btn.textContent = labelText; }, 3500); };
      var copyText = url === lastInviteUrl ? inviteMessage(url) : url;
      nrTrack("invite_sent"); markInviteShared();
      var mine = url === lastInviteUrl;
      if (mine) shareLog("tapped", "copy");
      if (mine) { funnelPing("invite_copied"); funnelPing("invite_via_copy"); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(copyText).then(function () { if (mine) shareLog("copied", "copy"); done(); }, function () { if (mine) shareLog("failed", "copy"); window.prompt(t("Copy this link:"), url); });
      else { window.prompt(t("Copy this link:"), url); done(); }
    });
    return btn;
  }

  // Opens the phone's share sheet (so the link can go out as an Instagram DM,
  // text, etc.) where the browser supports it; otherwise falls back to
  // copying the link.
  // Facebook/Instagram's built-in browsers (and some others) can't open the
  // phone's share sheet, so Send there used to just copy the link silently.
  // In that case we show direct WhatsApp and text-message buttons.
  function noShareSheet() {
    var ua = navigator.userAgent || "";
    return !navigator.share || /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|MicroMessenger/i.test(ua);
  }
  // Android: the phone's share sheet lost about half the people who opened it
  // (Nov 25-28: 12 of 26 closed it without sending), so the WhatsApp and text
  // buttons show there too, each opening a chat with the invite written in.
  // The share sheet stays as the next button for every other app.
  function directSendWanted() {
    // Every invite screen shows the WhatsApp and text buttons (Mark, Dec 10).
    return true;
  }
  // Email invite (Mark, Dec 8): a visible button on every invite screen.
  // Nearune sends the email itself, so it carries real App Store and Google
  // Play badges that go straight into this room (a share into Gmail is plain
  // text and can't show pictures).
  var emailInvOpen = false, emailInvDraft = "", emailInvBusy = false, emailInvMsg = "";
  function emailInviteBlock() {
    if (!lastInviteUrl || !viewerKey) return null;
    var wrap = h("div", { style: "margin-top:10px;" });
    if (!emailInvOpen) {
      var open = h("button", { type: "button", class: "picker-btn", text: "\u2709\uFE0F " + t("Email invite") });
      open.style.cssText = "display:block;width:100%;box-sizing:border-box;text-align:center;font-weight:800;";
      open.addEventListener("click", function () { emailInvOpen = true; emailInvMsg = ""; funnelPing("invite_email_open"); renderApp(); });
      wrap.appendChild(open);
      return wrap;
    }
    var inp = h("input", { type: "email", class: "cream-field", placeholder: t("Their email address"), value: emailInvDraft });
    inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off"); inp.setAttribute("autocomplete", "off");
    inp.style.cssText = "width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #D9B99B;border-radius:14px;background:#F6E6D6;color:#1F1A17;font:inherit;font-size:16px;";
    inp.addEventListener("input", function () { emailInvDraft = inp.value; });
    var send = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: emailInvBusy ? t("Sending…") : "\u2709\uFE0F " + t("Send email invite") });
    send.disabled = emailInvBusy;
    send.style.cssText = "width:100%;margin-top:8px;";
    send.addEventListener("click", function () {
      var em = (inp.value || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { emailInvMsg = t("Enter their email address."); renderApp(); return; }
      emailInvBusy = true; emailInvMsg = ""; renderApp();
      fetch(RP + "/api/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(withInviteQuestion({ who: viewerKey, contact: em })) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          emailInvBusy = false;
          if (res.ok && !(res.data && res.data._emailSent === false)) {
            if (res.data && res.data.people) state = res.data;
            nrTrack("invite_sent"); funnelPing("invite_emailed"); funnelPing("invite_via_email"); metaInviteSent();
            emailInvMsg = t("Sent! We emailed your invite to ") + em + "."; emailInvDraft = "";
            markInviteShared(); headsUpLater();
          } else {
            var er = res.data && res.data.error;
            emailInvMsg = er === "email_unverified" ? t("Confirm your own email first (check your inbox), then send this.") : er === "rate_limited" ? t("Too many invites just now. Try again in an hour.") : t("Couldn't send the email. Check the address and try again.");
          }
          renderApp();
        })
        .catch(function () { emailInvBusy = false; emailInvMsg = t("Couldn't send the email. Check the address and try again."); renderApp(); });
    });
    wrap.appendChild(inp); wrap.appendChild(send);
    wrap.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:6px 0 0;font-size:0.82rem;", text: t("Nearune emails them App Store and Google Play buttons that open right into your room.") }));
    if (emailInvMsg) wrap.appendChild(h("p", { style: "text-align:center;font-weight:700;margin:6px 0 0;", text: emailInvMsg }));
    return wrap;
  }
  // The one big Send invite button (Dec 12): the share sheet with the written
  // message (copies it where there is no share sheet). Same on every invite screen.
  function bigSendButton(label) {
    var b = shareLinkButton(lastInviteUrl, "📨 " + (label || t("Send invite")), "puzzle-upload-btn reg-cta invite-send-big");
    b.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:18px 16px;font-size:1.15rem;font-weight:800;";
    return b;
  }
  // The message exactly as it goes out, so they see what they're sending.
  function inviteMessagePreview() {
    return h("div", { style: "background:#F6E6D6;color:#1F1A17;text-shadow:none;border:1px solid #D9B99B;border-radius:16px;padding:12px 14px;margin:10px 0 0;text-align:left;font-size:0.9rem;line-height:1.4;white-space:pre-line;overflow-wrap:anywhere;", text: inviteMessage(lastInviteUrl) });
  }
  // WhatsApp first, then text, then Copy link: under the big button.
  function sendOptionsRow() {
    var wrap = h("div", {});
    wrap.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:12px 0 0;", text: t("Or send it with") }));
    var ds = directSendRow(lastInviteUrl, true);
    if (ds) wrap.appendChild(ds);
    var cp = copyLinkButton(lastInviteUrl, "🔗 " + t("Copy link"), "picker-btn invite-copy");
    cp.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;text-align:center;";
    cp.addEventListener("click", function () { headsUpLater(); });
    wrap.appendChild(cp);
    return wrap;
  }
  // "No one in mind? Make a friend instead" on every invite screen (Dec 12).
  function makeFriendLink(strong) {
    var b = h("button", { class: strong ? "puzzle-choose-btn" : "switch-link", type: "button", text: "🤝 " + (strong ? t("While you wait, get matched with someone now") : t("No one in mind? Make a friend instead")) });
    b.style.cssText = strong ? "display:block;width:100%;box-sizing:border-box;margin:14px 0 0;font-weight:700;" : "display:block;margin:14px auto 0;font-size:0.95rem;font-weight:700;";
    b.addEventListener("click", function () { funnelPing("invite_wait_friend"); location.href = "/home?friend=1"; });
    return b;
  }
  function directSendRow(url, always) {
    if (!url || (!always && !directSendWanted())) return null;
    var msg = inviteMessage(url);
    var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    var wa = h("a", { class: "picker-btn", href: "https://wa.me/?text=" + encodeURIComponent(msg), target: "_blank", rel: "noopener", text: "\uD83D\uDCAC " + t("Send on WhatsApp") });
    wa.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;text-decoration:none;text-align:center;background:#25D366;color:#111833;border-color:#25D366;font-weight:800;";
    var sms = h("a", { class: "picker-btn", href: "sms:" + (ios ? "&" : "?") + "body=" + encodeURIComponent(msg), text: "\u2709\uFE0F " + t("Send by text message") });
    sms.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;text-decoration:none;text-align:center;";
    [wa, sms].forEach(function (a) { a.addEventListener("click", function () { nrTrack("invite_sent"); markInviteShared(); funnelPing("invite_share_done"); metaInviteSent(); funnelPing(a === wa ? "invite_via_whatsapp" : "invite_via_sms"); shareLog("opened", a === wa ? "whatsapp" : "sms"); headsUpLater(); }); });
    return h("div", {}, [wa, sms]);
  }
  function shareLinkButton(url, label, cls) {
    var labelText = label || t("Share invite link");
    if (noShareSheet() && url === lastInviteUrl) labelText = t("Copy your invite");
    // Dec 12: the label and style passed in are kept. (It used to turn every Send
    // into a plain "More ways to send" once WhatsApp/text showed on every phone,
    // so no invite screen had one clear Send button.)
    var btn = h("button", { class: cls || "switch-link", text: labelText });
    btn.addEventListener("click", function () {
      var mine = url === lastInviteUrl;
      // Every tap is logged before anything else (Mark, Dec 14), so a tap that
      // goes nowhere shows up as "tapped" with no "completed"/"cancelled" after it,
      // instead of looking like nobody tapped at all.
      if (mine) shareLog("tapped", navigator.share ? "sheet" : (navigator.clipboard && navigator.clipboard.writeText ? "copy" : "none"));
      try {
      nrTrack("invite_sent"); markInviteShared();
      if (navigator.share) {
        // The browser's share screen. Anything but a finished share brings up
        // the "Didn't send it?" card, so a failure never looks like a send.
        var webShare = function () {
          // The invite always goes out as the message with its two store links,
          // never as a bare page link (Mark, Dec 8).
          var p;
          // Some Android web views have navigator.share but throw right away
          // instead of returning a promise: treat that as a failed share.
          try { p = navigator.share(mine ? { text: inviteMessage(url) } : { url: url }); }
          catch (e0) { if (mine) shareLog("failed", "sheet"); shareCancelled(url); return; }
          p.then(function () {
            funnelPing("invite_share_done"); metaInviteSent(); funnelPing("invite_via_sheet");
            if (mine) { shareLog("completed", "sheet"); headsUpLater(); }
          }, function (e) {
            var n = e && e.name;
            if (n === "InvalidStateError") return; // a share screen is already open
            funnelPing("invite_share_cancel");
            if (mine) shareLog(n === "AbortError" ? "cancelled" : "failed", "sheet");
            shareCancelled(url);
          });
        };
        // Inside the iPhone app, adding text made the share sheet flash and
        // close (Nov 14, 2026), so there it stays the bare link (Messages turns
        // it into a preview card). Everywhere else (Android, browsers) the
        // invite goes out with a short personal message and today's question:
        // a bare link from a number they may not have saved looked like spam,
        // and nobody opened those.
        var iosApp = isNativeApp() && /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
        // iPhone app 1.0.4 and later: native share sheet that can carry the
        // message (see NearuneSharePlugin in SceneDelegate.swift).
        var NS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NearuneShare;
        if (iosApp && url === lastInviteUrl && NS && NS.share) {
          var np;
          try { np = NS.share({ text: inviteMessage(url) }); } catch (e1) { webShare(); return; }
          np.then(function (r) {
            if (r && r.completed) { var via = shareActivityName(r.activity); funnelPing("invite_share_done"); headsUpLater(); metaInviteSent(); funnelPing("invite_via_" + via); shareLog("completed", via); }
            else { funnelPing("invite_share_cancel"); shareLog("cancelled", "sheet"); shareCancelled(url); }
          }, webShare);
          return;
        }
        webShare();
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url === lastInviteUrl ? inviteMessage(url) : url).then(function () { funnelPing("invite_copied"); funnelPing("invite_via_copy"); if (mine) { shareLog("copied", "copy"); headsUpLater(); } btn.textContent = t("Copied! Now paste it in a chat"); setTimeout(function () { btn.textContent = labelText; }, 1500); }, function () { if (mine) shareLog("failed", "copy"); });
      } else {
        if (mine) shareLog("failed", "none");
        window.prompt(t("Copy this link:"), url === lastInviteUrl ? inviteMessage(url) : url);
      }
      } catch (e2) {
        // Anything unexpected: log it and offer the "Didn't send it?" card.
        if (mine) shareLog("failed", "error");
        try { shareCancelled(url); } catch (e3) {}
      }
    });
    return btn;
  }

  var showEmailInvite = false;
  var inviteAutoTried = false;
  // Remembers (per room, on this device) that the invite went out, so the
  // invite card can follow up with the notification ask right away.
  function inviteSharedKey() { return "nearuneInviteShared:" + (ROOM || "main"); }
  function inviteWasShared() { try { return !!localStorage.getItem(inviteSharedKey()); } catch (e) { return false; } }
  // When this invite went out (0 = it hasn't). A send from before this link
  // was made belongs to an older, expired link; six hours' slack for phone clocks.
  function inviteOutAt(otherKey) {
    var f = (state && state.funnel) || {};
    var made = Date.parse((state && state.pendingInviteAt && state.pendingInviteAt[otherKey]) || "") || 0;
    var at = 0;
    try { at = parseInt(localStorage.getItem(inviteSharedKey()) || "0", 10) || 0; } catch (e) {}
    [f.invite_share_done, f.invite_copied, f.invite_emailed].forEach(function (x) { at = Math.max(at, Date.parse(x || "") || 0); });
    return at >= made - 6 * 3600 * 1000 ? at : 0;
  }
  function markInviteShared() {
    var first = !inviteWasShared();
    funnelPing("invite_shared");
    try { localStorage.setItem(inviteSharedKey(), String(Date.now())); } catch (e) {}
    if (first) setTimeout(renderApp, 1200);
  }
  // Push is the only way Nearune can reach someone who's waiting (email is
  // optional), so the invite card asks for it in context: "know the moment
  // they join". Shown whenever reminders are off, and it stays until they're on.
  function invitePushAsk() {
    if (!pushSupported() || pushState === "on") return null;
    var shared = inviteWasShared();
    var box = h("div", { style: "margin-top:16px;padding:14px 14px 12px;border-radius:16px;background:rgba(232,154,92,0.14);text-align:center;" }, [
      h("p", { style: "margin:0 0 8px;font-weight:600;", text: shared ? t("Want to know the moment they join?") : t("Get a heads-up when they join") }),
      h("p", { class: "puzzle-guess-note", style: "margin:0 0 10px;", text: t("Turn on notifications and we'll tell you when your partner joins, and remind you if they haven't yet.") })
    ]);
    if (pushError) box.appendChild(h("p", { class: "puzzle-guess-note", style: "color: var(--danger, #B3361F);margin:0 0 10px;", text: pushError }));
    var b = h("button", { class: "puzzle-upload-btn", type: "button", text: pushState === "busy" ? t("Working…") : t("Turn on notifications") });
    b.disabled = pushState === "busy";
    b.addEventListener("click", function () { dismissPushPrompt(); enablePush(); });
    box.appendChild(b);
    return box;
  }
  // Right after setting up a room: just the room code and the invite link, with
  // buttons to share or copy them. The link is fetched automatically (the
  // server keeps the same link every time, so asking again is harmless).
  // The invite, step by step (Mark's order): who -> or Make a friend -> tell
  // them it's coming -> send it -> answer your first question -> greet them
  // when they join. Done steps get a check; the next one is highlighted.
  function inviteSteps() {
    var chose = !!(state && (state.relationship || state.origin === "friend"));
    var sent = inviteWasShared();
    var answered = false;
    try { var a = state.answers && state.answers[dateKey(new Date())]; answered = !!(a && a[viewerKey] && a[viewerKey].text); } catch (e) {}
    var steps = [
      { text: t("Pick someone you know to be your Nearune partner"), done: chose },
      { text: t("Send the invite from Nearune"), done: sent },
      { text: t("Let them know your invite is coming, so they watch for it"), done: sent },
      { text: t("Answer your first question"), done: answered },
      { text: t("Greet your new Nearune partner when they join"), done: false }
    ];
    var nowIdx = -1;
    steps.forEach(function (st, i) { if (nowIdx < 0 && !st.done && !st.alt) nowIdx = i; });
    var ol = h("ol", { class: "inv-steps" });
    steps.forEach(function (st, i) {
      var li = h("li", { class: st.done ? "done" : i === nowIdx ? "now" : "" });
      li.appendChild(h("span", { class: "n", text: st.done ? "\u2713" : String(i + 1) }));
      if (st.alt && !st.skip) {
        var b = h("button", { type: "button", class: "alt", text: "\uD83E\uDD1D " + st.text });
        b.addEventListener("click", function () { funnelPing("invite_wait_friend"); location.href = "/home?friend=1"; });
        li.appendChild(b);
      } else {
        li.appendChild(h("span", { text: st.text }));
      }
      ol.appendChild(li);
    });
    return ol;
  }
  function inviteFlow(otherKey) {
    funnelPing("invite_screen");
    // Nearune only starts once the other person joins, so this card is the
    // one thing that matters on a new room. After a day of waiting it turns
    // into a gentle nudge (no push needed: it shows whenever the app opens).
    var ageMs = 0;
    try {
      var created = state && state.createdAt ? Date.parse(state.createdAt) : 0;
      if (!created) {
        var fk = "nearuneFirstSeen:" + ROOM;
        created = parseInt(localStorage.getItem(fk) || "0", 10);
        if (!created) { created = Date.now(); localStorage.setItem(fk, String(created)); }
      }
      ageMs = Date.now() - created;
    } catch (e) {}
    var stillWaiting = ageMs > 24 * 3600 * 1000;
    // Kept calm on purpose: one main button, two small ones, one optional
    // reminder line. Email is offered because many people only have their
    // partner's email, not a quick way to text them a link.
    // Once the invite has really gone out, the card says so and asks them to
    // tell the person to expect it (unexpected invites get ignored).
    var hasRel = !!(state && state.relationship);
    var opened = hasRel && !!(state.pendingInviteOpenedAt && state.pendingInviteOpenedAt[otherKey]);
    var out = hasRel && !opened && inviteOutAt(otherKey) > 0;
    var card = h("div", { class: "card" }, [
      h("p", { class: "reg-title", text: opened ? t("Opened, but not joined yet") : out ? t("Not opened yet. Send it again?") : stillWaiting ? t("Your invite is still waiting") : thanksgivingNow() ? t("Who are you thankful for? Send them your room.") : t("Invite someone to your room") }),
      h("p", { class: "puzzle-guess-note", style: "margin:0 0 10px;", text: t("To use the full version of Nearune, you need to join with a friend.") }),
      h("p", { class: "reg-sub", text: opened ? t("Someone opened your invite but hasn't joined yet. Send a quick message to help them finish.")
        : out ? t("We haven't seen anyone open your invite yet. Send it again, or try another way.") + (stillWaiting ? "" : " " + sentNowLine())
        : state && state.origin !== "friend" && !state.relationship
        ? t("First, who's this invite for? It picks your daily questions.")
        : stillWaiting
        ? t("They haven't joined yet. Send it again by text or email.")
        : t("Send your invite, then answer today's question below. They'll see your answer when they join.") })
    ]);
    if (state && state.origin !== "friend") card.appendChild(inviteSteps());
    // The link is made right away (Dec 12), before "who is it for", so the Send
    // button is ready the moment they choose. Same link either way; choosing
    // only updates today's question on it.
    if (!lastInviteUrl && !regBusy && !inviteAutoTried) {
      inviteAutoTried = true;
      setTimeout(submitInviteLink, 0);
    }
    // Who the invite is for, asked here instead of on the sign-up form. It
    // picks the daily question set, so it's chosen before the invite goes
    // out (and before today's question shows).
    if (state && state.origin !== "friend" && !state.relationship) {
      card.appendChild(h("div", { class: "reg-label", style: "margin-top:14px;", text: t("Who are you inviting?") }));
      var relChips = h("div", { class: "reg-chips" });
      RELATIONSHIPS.forEach(function (pair) {
        var chip = h("button", { type: "button", class: "reg-chip", text: t(pair[1]) });
        chip.addEventListener("click", function () {
          chip.disabled = true;
          fetch(RP + "/api/relationship", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, relationship: pair[0] }) })
            .then(function (r) { return r.json(); })
            .then(function (d) { if (d && d.people) state = d; renderApp(); if (lastInviteUrl && !regBusy) submitInviteLink(); })
            .catch(function () { chip.disabled = false; });
        });
        relChips.appendChild(chip);
      });
      card.appendChild(relChips);
      card.appendChild(makeFriendLink(false));
      return card;
    }
    if (lastInviteUrl) {
      if (stillWaiting) { var rq = reachQuestion(); if (rq) card.appendChild(rq); }
      card.appendChild(inviteLangRow());
      if (!inviteWasShared()) card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin-top:10px;", text: "\uD83D\uDCAC " + t("Tip: text or call them first so they know to expect it.") }));
      // One big Send invite button first (Dec 12), then WhatsApp and text, then
      // Email invite and Copy link.
      card.appendChild(bigSendButton(out || opened ? t("Send it again") : t("Send invite")));
      card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:12px 0 0;", text: t("Or send it with") }));
      card.appendChild(directSendRow(lastInviteUrl, true));
      card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:12px 0 0;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all;", text: lastInviteUrl }));
      card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin-top:6px;", text: t("Your invite link works for 5 days.") }));
      var emailBtn = h("button", { class: "puzzle-choose-btn", type: "button", text: "\u2709\uFE0F " + t("Email invite") });
      emailBtn.addEventListener("click", function () { showEmailInvite = !showEmailInvite; regError = ""; renderApp(); });
      card.appendChild(h("div", { style: "display:flex;gap:8px;justify-content:center;margin-top:10px;" }, [
        emailBtn,
        copyLinkButton(lastInviteUrl, t("Copy link"), "puzzle-choose-btn")
      ]));
      if (showEmailInvite) {
        // An email address or a phone number: a phone number opens a text message with the invite already in it
        // (people typed phone numbers here and got "invalid").
        var em = h("input", { type: "text", placeholder: t("Their email or phone number"), value: inviteEmailDraft });
        em.setAttribute("autocapitalize", "off"); em.setAttribute("autocorrect", "off"); em.setAttribute("autocomplete", "off");
        em.style.cssText = "width:100%;box-sizing:border-box;margin-top:12px;background:var(--surface-2);border:1px solid var(--line);border-radius:999px;padding:11px 16px;color:var(--ink);font:inherit;font-size:16px;outline:none;";
        em.addEventListener("input", function () { inviteEmailDraft = em.value; });
        var send = h("button", { class: "puzzle-upload-btn", type: "button", text: regBusy ? t("Sending…") : t("Send invite") });
        send.disabled = regBusy;
        send.style.marginTop = "8px";
        send.addEventListener("click", function () {
          var v = (inviteEmailDraft || "").trim();
          var digits = v.replace(/[^0-9]/g, "");
          if (/^[+0-9 ().\-]+$/.test(v) && digits.length >= 7 && digits.length <= 15) {
            // a phone number: open the phone's Messages app to that number with the invite written in
            var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
            var num = (v.charAt(0) === "+" ? "+" : "") + digits;
            regError = "";
            nrTrack("invite_sent"); markInviteShared(); funnelPing("invite_share_done"); funnelPing("invite_via_sms"); shareLog("opened", "sms");
            location.href = "sms:" + num + (ios ? "&" : "?") + "body=" + encodeURIComponent(inviteMessage(lastInviteUrl));
            return;
          }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
            regError = t("Enter their email address or phone number.");
            renderApp();
            return;
          }
          nrTrack("invite_sent"); markInviteShared(); submitInvite();
        });
        card.appendChild(em); card.appendChild(send);
        card.appendChild(privacyNote(t("Never saved. A phone number opens a text from your own phone, and an email address is used only to send this invite.")));
      } else if (lastInviteEmail && !regError) {
        card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin-top:8px;", text: "\u2713 " + t("Invite emailed to") + " " + lastInviteEmail }));
      }
      if (regError) card.appendChild(h("p", { class: "puzzle-guess-note", style: "color: var(--danger, #B3361F);text-align:center;", text: t(regError) }));
      if (ROOM) {
        var codeLine = h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:12px 0 0;cursor:pointer;", text: t("Room code") + ": " + displayCode() });
        codeLine.addEventListener("click", function () { try { navigator.clipboard.writeText(displayCode()); codeLine.textContent = t("Copied!"); setTimeout(function () { codeLine.textContent = t("Room code") + ": " + displayCode(); }, 1500); } catch (e) {} });
        card.appendChild(codeLine);
      }
      // One quiet line each: reminders (until they're on), and after a day,
      // something to do while waiting.
      if (pushSupported() && pushState !== "on") {
        var bell = h("button", { class: "switch-link", type: "button", text: pushState === "busy" ? t("Working…") : "\uD83D\uDD14 " + t("Tell me when they join") });
        bell.style.cssText = "display:block;margin:12px auto 0;font-size:0.9rem;";
        bell.addEventListener("click", function () { dismissPushPrompt(); enablePush(); });
        card.appendChild(bell);
        if (pushError) card.appendChild(h("p", { class: "puzzle-guess-note", style: "text-align:center;", text: pushError }));
      }
      // Offered from the start (not only after a day): many people install
      // without a specific person in mind, and a match gets them a real
      // second person right away instead of an empty room.
      // After the invite is out, this becomes a real button: Make a friend is what
      // gets new people a second person, and invites from ad visitors mostly go
      // unanswered. Before sending it's a link. (Dec 12: it used to show only after
      // sending; the "step 2" that offered it before sending was gone.)
      card.appendChild(makeFriendLink(stillWaiting || inviteWasShared()));
    } else if (regError) {
      card.appendChild(h("p", { class: "puzzle-guess-note", style: "color: var(--danger, #B3361F);", text: t(regError) }));
      var retry = h("button", { class: "puzzle-upload-btn reg-cta", text: t("Try again") });
      retry.addEventListener("click", submitInviteLink);
      card.appendChild(retry);
      card.appendChild(makeFriendLink(false));
    } else {
      card.appendChild(h("p", { class: "puzzle-guess-note", text: t("Getting your link…") }));
      card.appendChild(makeFriendLink(false));
    }
    return card;
  }

  // Full-screen "send your invite" step, shown right after sign-up until the
  // invite goes out. Many new rooms stopped with the link ready but never
  // sent, and nothing happens in Nearune until the other person joins.
  // It stays until they send, copy the link, or choose Make a friend.
  var ENVELOPE_SVG = '<svg viewBox="0 0 84 62" width="84" height="62" aria-hidden="true"><rect x="2" y="2" width="80" height="58" rx="8" fill="#FFF7EC" stroke="#C9A98A" stroke-width="2.5"/><path d="M4 6 L42 34 L80 6" fill="none" stroke="#C9A98A" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  // "Send it again": opened from an invite reminder (?resend=1). Matches
  // how the invite first went out: email -> one tap re-emails it (when this
  // phone remembers the address); Instagram -> "Send to @handle"; link ->
  // the share sheet, where their recent chat is usually at the top.
  var resendOpen = /[?&]resend=1/.test(location.search);
  // Which reminder opened it: 0 = 1 hour, 1 = day 1, 2 = day 2, 3 = day 3.
  var resendN = parseInt(((location.search.match(/[?&]n=([0-3])\b/) || [])[1]) || "0", 10);
  var resendBusy = false, resendDone = "";
  function closeResend() {
    resendOpen = false;
    try { history.replaceState(null, "", location.pathname + location.search.replace(/[?&]resend=1/, "").replace(/^&/, "?")); } catch (e) {}
    renderApp();
  }
  // Whether this invite really went out (shared, copied or emailed, from any phone,
  // or sent to an Instagram handle).
  function inviteWentOut() {
    var other = viewerKey === "mark" ? "nikita" : "mark";
    return inviteOutAt(other) > 0 || !!sentInviteEmail() || !!(state && state.pendingInviteHandle && state.pendingInviteHandle[other]);
  }
  function resendCard() {
    if (!resendOpen || !state || state.origin === "friend" || !viewerKey || !isConfirmedKey(viewerKey)) return null;
    var other = viewerKey === "mark" ? "nikita" : "mark";
    if (state.people && state.people[other] && state.people[other].confirmed) { resendOpen = false; return null; }
    if (!state.relationship) return null; // the send card above handles this
    var envelope = h("div", { style: "position:relative;width:84px;height:62px;margin:0 auto 12px;", html: ENVELOPE_SVG + '<div style="position:absolute;left:50%;top:54%;width:36px;height:36px;transform:translate(-50%,-50%);">' + LOGO_MARK_SVG.replace(/wmSky/g, "rsSky").replace(/wmHeartClip/g, "rsHeartClip") + '</div>' });
    var handle = state.pendingInviteHandle && state.pendingInviteHandle[other];
    var email = sentInviteEmail();
    // Dec 12: the Dec 11 "sorry" alert opens this card for people whose invite never
    // went out (the card was cut off). They get "send it now" wording, and the
    // message has no "did you see my invite?" line.
    var wasOut = inviteWentOut();
    var kids = [envelope, h("h2", { text: wasOut ? t("They haven't joined yet") : t("Your invite hasn't gone out yet") }),
      h("p", { text: wasOut ? t("Unexpected invites are easy to ignore, even from friends. Send a quick follow-up so they know it's really you.") : t("Send it now, and today's question opens for you both as soon as they join.") })];
    if (lastInviteUrl && !email) {
      kids.push(h("div", { style: "background:var(--cream,#FFF7EC);color:#1F1A17;text-shadow:none;border:1px solid var(--line,#E8D9C8);border-radius:16px;padding:12px 14px;margin:10px 0 4px;text-align:left;font-size:0.92rem;line-height:1.4;white-space:pre-line;overflow-wrap:anywhere;", text: inviteMessage(lastInviteUrl) }));
    }
    if (resendDone) {
      kids.push(h("p", { style: "font-weight:700;margin-top:10px;", text: resendDone }));
    } else if (email) {
      var eb = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: resendBusy ? t("Sending…") : t("Email it again to ") + email });
      eb.style.cssText = "width:100%;margin-top:8px;";
      eb.addEventListener("click", function () {
        if (resendBusy) return; resendBusy = true; renderApp();
        fetch(RP + "/api/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(withInviteQuestion({ who: viewerKey, contact: email })) })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (res) {
            resendBusy = false;
            if (res.ok) { if (res.data && res.data.people) state = res.data; nrTrack("invite_sent"); markInviteShared(); resendDone = t("Sent! We emailed your invite to ") + email + "."; }
            else resendDone = t("Couldn't send the email. Try sharing the link instead.");
            renderApp();
          }).catch(function () { resendBusy = false; resendDone = t("Couldn't send the email. Try sharing the link instead."); renderApp(); });
      });
      kids.push(eb);
      if (lastInviteUrl) { var sl = shareLinkButton(lastInviteUrl, t("Or share the link"), "picker-btn"); sl.style.cssText = "width:100%;margin-top:10px;"; kids.push(sl); }
    } else if (lastInviteUrl) {
      var sb = shareLinkButton(lastInviteUrl, "📨 " + (handle ? t("Send to @") + handle : wasOut ? t("Send a follow-up") : t("Send invite")), "puzzle-upload-btn reg-cta");
      sb.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:18px 16px;font-size:1.15rem;font-weight:800;";
      sb.addEventListener("click", function () { setTimeout(closeResend, 800); });
      // Big Send first, then WhatsApp and text, then Copy link.
      kids.push(sb);
      var dsRe = directSendRow(lastInviteUrl, true);
      if (dsRe) kids.push(dsRe);
      var cp = copyLinkButton(lastInviteUrl, "🔗 " + t("Copy link"), "picker-btn"); cp.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;text-align:center;"; kids.push(cp);
    } else {
      if (!regBusy && !inviteAutoTried) { inviteAutoTried = true; setTimeout(submitInviteLink, 0); }
      kids.push(h("p", { text: t("Getting your invite link ready…") }));
    }
    var nn = h("button", { class: "switch-link", type: "button", text: resendDone ? t("Done") : t("Not now") });
    nn.style.cssText = "display:block;margin:14px auto 0;font-size:0.9rem;";
    nn.addEventListener("click", closeResend);
    kids.push(nn);
    return h("div", { class: "picker-overlay", style: "z-index:51;" }, [h("div", { class: "picker-card" }, kids)]);
  }

  // Closed the share screen without sending (Mark, Dec 2: about half of
  // everyone who taps Send does this). They came back to the app, so they
  // still want to invite someone, just not in that moment. One small card:
  // direct buttons, or one reminder later today.
  var shareCatchOpen = false, shareCatchMsg = "";
  function shareCancelled(url) {
    if (url !== lastInviteUrl || !state || state.origin === "friend") return;
    // The tap marked the invite as sent; it wasn't.
    try { localStorage.removeItem(inviteSharedKey()); } catch (e) {}
    shareCatchOpen = true; shareCatchMsg = "";
    funnelPing("share_catch_shown");
    setTimeout(renderApp, 300);
  }
  function remindSlot() {
    var d = new Date(), hr = d.getHours();
    if (hr < 18) { d.setHours(19, 0, 0, 0); return { at: d, label: t("Remind me tonight") }; }
    d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0);
    return { at: d, label: t("Remind me tomorrow") };
  }
  // "Send it later" (Dec 12): closes the full-screen invite step for the rest of this
  // visit, so the room (its invite card has the same Send button) is right there.
  // "Not now" used to bring the full-screen step straight back, with no way into
  // the room except sending.
  var INVITE_LATER_KEY = "nearuneInviteLater:" + (ROOM || "main");
  function inviteLaterSet() { try { sessionStorage.setItem(INVITE_LATER_KEY, "1"); } catch (e) {} }
  function inviteLater() { try { return sessionStorage.getItem(INVITE_LATER_KEY) === "1"; } catch (e) { return false; } }
  function shareCatchCard() {
    if (!shareCatchOpen || !lastInviteUrl || !state || state.origin === "friend" || !viewerKey) return null;
    var close = function () { shareCatchOpen = false; inviteLaterSet(); funnelPing("share_catch_later"); renderApp(); };
    var kids = [h("h2", { text: t("Didn't send it? No rush.") }),
      h("p", { text: t("Send it another way, copy the link into any chat, or send it later. Your invite stays ready on your room screen.") })];
    if (shareCatchMsg) {
      kids.push(h("p", { style: "font-weight:700;margin-top:10px;", text: shareCatchMsg }));
    } else {
      // WhatsApp first, then text, then Copy link (same order as the invite screen).
      var ds = directSendRow(lastInviteUrl, true);
      if (ds) {
        Array.prototype.forEach.call(ds.querySelectorAll("a"), function (a) { a.addEventListener("click", function () { funnelPing("share_catch_sent"); shareCatchOpen = false; setTimeout(renderApp, 800); }); });
        kids.push(ds);
      }
      var cp = copyLinkButton(lastInviteUrl, "🔗 " + t("Copy link"), "picker-btn invite-copy");
      cp.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;text-align:center;font-weight:800;";
      cp.addEventListener("click", function () { funnelPing("share_catch_sent"); headsUpLater(); });
      kids.push(cp);
      var emCatch = emailInviteBlock(); if (emCatch) kids.push(emCatch);
      // Send it later: a reminder where notifications work. Without them (or if they
      // say no to notifications) it still works: the card closes into the room.
      var slot = remindSlot();
      var rm = h("button", { class: "picker-btn invite-later", type: "button", text: "⏰ " + (pushSupported() ? slot.label : t("Send it later")) });
      rm.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:14px;text-align:center;font-weight:700;";
      rm.addEventListener("click", function () {
        rm.disabled = true;
        inviteLaterSet();
        if (!pushSupported()) { close(); return; }
        var go = function () {
          fetch(RP + "/api/invite-remind-me", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, at: slot.at.toISOString() }) })
            .then(function (r) { return r.json(); })
            .then(function (d) { funnelPing("share_catch_remind"); shareCatchMsg = d && d.ok ? (slot.at.getDate() === new Date().getDate() ? t("Got it. We'll remind you at 7 PM.") : t("Got it. We'll remind you tomorrow at 10 AM.")) : t("Couldn't set the reminder. Your invite is waiting on your room screen."); renderApp(); })
            .catch(function () { shareCatchMsg = t("Couldn't set the reminder. Your invite is waiting on your room screen."); renderApp(); });
        };
        // The reminder is a notification, so turn them on first if needed.
        var after = function () { if (pushState === "on") go(); else { shareCatchMsg = t("No problem. Your invite is waiting on your room screen whenever you're ready."); renderApp(); } };
        if (pushState !== "on") { dismissPushPrompt(); Promise.resolve(enablePush()).then(after, after); } else go();
      });
      kids.push(rm);
    }
    var nn = h("button", { class: "switch-link", type: "button", text: shareCatchMsg ? t("Done") : t("Not now") });
    nn.style.cssText = "display:block;margin:12px auto 0;font-size:0.9rem;";
    nn.addEventListener("click", close);
    kids.push(nn);
    return h("div", { class: "picker-overlay", style: "z-index:52;" }, [h("div", { class: "picker-card" }, kids)]);
  }

  var inviteStepNeedsWho = false;
  // First choice after sign-up: invite someone you know, or get matched.
  // Most people from ads have no one in mind (38 of 45 invite links were
  // never put in a message), so Make a friend is an equal choice here.
  var inviteStepMode = "";
  // They already tapped "Invite someone you know" on the Rooms screen: don't ask
  // "How would you like to start?" again (Mark, Dec 8).
  try { if (sessionStorage.getItem("nearuneStartInvite") === "1") inviteStepMode = "invite"; } catch (e) {}
  // HEADS-UP: people are trained to ignore unexpected invites, even from
  // friends. Once the invite has really gone out, the invite card reminds the
  // inviter to tell them it's coming (sentNowLine below).
  var HU_KEY = "nearuneHeadsUp:" + ROOM;
  var headsUpState = "";
  try { headsUpState = localStorage.getItem(HU_KEY) || ""; } catch (e) {}
  function setHeadsUp(v) { headsUpState = v; try { localStorage.setItem(HU_KEY, v); } catch (e) {} }
  function headsUpLater() {
    if (headsUpState) return;
    setHeadsUp("pending");
    setTimeout(function () { renderApp(); }, 600);
    funnelPing("headsup_shown");
  }
  // After the invite really went out: a polite reminder on the invite card
  // to tell them it's coming, so it isn't ignored as an unexpected invite.
  function sentNowLine() {
    var rel = state && state.relationship;
    return rel === "significant_other" ? t("To be sure it isn't ignored, let your significant other know to expect it, and that you'd love to make Nearune a daily habit together.")
      : rel === "family" ? t("To be sure it isn't ignored, let your family member know to expect it, and that you'd love to make Nearune a daily habit together.")
      : rel === "friend" ? t("To be sure it isn't ignored, let your friend know to expect it, and that you'd love to make Nearune a daily habit together.")
      : rel === "its_complicated" ? t("To be sure it isn't ignored, let them (whatever you want to call them) know to expect it, and that you'd love to make Nearune a daily habit together.")
      : t("To be sure it isn't ignored, let them know to expect it, and that you'd love to make Nearune a daily habit together.");
  }
  var inviteEmailMsg = "", inviteEmailBusy = false, inviteStepPinged = false;
  function sendInviteStep() {
    if (!state || state.origin === "friend") return null;
    // The "Didn't send it?" card takes over; two see-through cards stacked
    // on top of each other were unreadable (Mark, Dec 2).
    if (shareCatchOpen) return null;
    if (!isConfirmedKey(viewerKey) || inviteWasShared()) return null;
    // Chose "Send it later" on the "Didn't send it?" card: the room shows, with its
    // invite card, for the rest of this visit. Also gone once the invite went out
    // from another phone (the server's record, not only this phone's).
    if (inviteLater() || inviteOutAt(viewerKey === "mark" ? "nikita" : "mark") > 0) return null;
    funnelPing("invite_step");
    if (!state.relationship && inviteStepMode !== "invite") return startChoiceCard();
    if (!state.relationship && !inviteStepPinged) { inviteStepPinged = true; funnelPing("start_choice_invite"); }
    var envelope = h("div", { style: "position:relative;width:84px;height:62px;margin:0 auto 12px;", html: ENVELOPE_SVG + '<div style="position:absolute;left:50%;top:54%;width:36px;height:36px;transform:translate(-50%,-50%);">' + LOGO_MARK_SVG.replace(/wmSky/g, "envSky").replace(/wmHeartClip/g, "envHeartClip") + '</div>' });
    // One card: who the invite is for (it picks the daily questions), then
    // send. Both sign-ups on Nov 22 stopped on the "who" choice when it was
    // a separate screen, so it lives on this card now.
    var chosen = state.relationship || "";
    // Who it's for can be changed until the inviter saves an answer (Dec 11: a first tap
    // used to lock it for good). After that it stays, since the question came from that choice.
    var canSwitch = !!chosen && !iAnsweredToday();
    var chips = h("div", { class: "reg-chips", style: "justify-content:center;margin-top:6px;" });
    RELATIONSHIPS.forEach(function (pair) {
      var on = chosen === pair[0];
      var chip = h("button", { type: "button", class: "reg-chip", text: (on ? "\u2713 " : "") + t(pair[1]) });
      if (on) chip.style.cssText = "background:#A8522A;color:#fff;border-color:#A8522A;";
      if (chosen && !canSwitch) { chip.disabled = true; if (!on) chip.style.opacity = "0.75"; }
      if (!chosen && inviteStepNeedsWho) chip.style.boxShadow = "0 0 0 3px rgba(179,54,31,0.25)";
      chip.addEventListener("click", function () {
        if (on) return;
        chip.disabled = true; inviteStepNeedsWho = false;
        fetch(RP + "/api/relationship", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, relationship: pair[0] }) })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (d && d.people) state = d;
            renderApp();
            // Same link; this just tells the server today's question for the new choice.
            if (lastInviteUrl && !regBusy) submitInviteLink();
          })
          .catch(function () { chip.disabled = false; });
      });
      chips.appendChild(chip);
    });
    // Dec 12: one big Send invite button, with the link already made (it is fetched
    // as soon as the room is set up, before "who is it for"), the written message
    // above it, and WhatsApp first under it. Send is never hidden behind the answer
    // step any more: answering first is optional and sits under the send buttons.
    function stepHead(n, text) {
      return h("div", { class: "reg-label", style: "margin-top:16px;text-align:center;", text: n + " · " + text });
    }
    var kids = [
      envelope,
      h("h2", { text: thanksgivingNow() ? t("Who are you thankful for? Send them your room.") : t("Who do you wish you talked to more?") }),
      h("p", { text: t("Send them your room. Each day you both answer one question and see each other's answers, wherever you are. Your link works for 5 days.") }),
      stepHead(1, t("Pick someone you know to be your Nearune partner")),
      chips
    ];
    if (!chosen && inviteStepNeedsWho) kids.push(h("p", { class: "puzzle-guess-note", style: "color:#B3361F;text-align:center;margin-top:8px;", text: t("Pick who it's for first. It sets your daily questions.") }));
    kids.push(stepHead(2, t("Send the invite from Nearune")));
    if (!chosen) {
      // Not chosen yet: a quiet outlined button that points back at step 1. (The accent
      // button at 55% opacity fell to about 2:1 contrast.)
      var pick = h("button", { type: "button", class: "puzzle-upload-btn reg-cta invite-send-big", text: "📨 " + t("Send invite") });
      pick.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:18px 16px;font-size:1.15rem;font-weight:800;background:var(--surface-2);color:var(--ink);border:1px solid var(--line);";
      pick.addEventListener("click", function () { inviteStepNeedsWho = true; renderApp(); });
      kids.push(pick);
    } else if (!lastInviteUrl) {
      if (regError && !regBusy) {
        kids.push(h("p", { class: "puzzle-guess-note", style: "color:#B3361F;text-align:center;margin-top:10px;", text: t(regError) }));
        var again = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: t("Try again") });
        again.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;";
        again.addEventListener("click", submitInviteLink);
        kids.push(again);
      } else {
        if (!regBusy && !inviteAutoTried) { inviteAutoTried = true; setTimeout(submitInviteLink, 0); }
        var wait = h("button", { type: "button", class: "puzzle-upload-btn reg-cta invite-send-big", text: t("Getting your link ready…") });
        wait.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:18px 16px;font-size:1.15rem;font-weight:800;background:var(--surface-2);color:var(--ink);border:1px solid var(--line);";
        kids.push(wait);
      }
    } else {
      // Send comes first so it's on the first screen of a small phone (375x667); the
      // message and the optional personal line sit right under the send buttons.
      var ownIn = h("input", { type: "text", class: "inv-ans-ta cream-field", maxlength: "140", placeholder: t("Add a line in your own words, or their email (optional)") });
      ownIn.value = myInviteLine();
      ownIn.style.cssText = "width:100%;box-sizing:border-box;margin-top:10px;padding:12px 14px;border:1px solid #D9B99B;border-radius:14px;background:#F6E6D6;color:#1F1A17;font:inherit;font-size:1rem;";
      // The message as it will go out; it follows the line typed in ownIn.
      var preview = inviteMessagePreview();
      var main = bigSendButton(t("Send invite"));
      var opts = sendOptionsRow();
      // An email address typed in the line above (Mark, Dec 2): people expect the
      // invite to go to that address, so offer to email it instead.
      var emailOf = function (v) { var m = String(v || "").match(/[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}/i); return m ? m[0] : ""; };
      var emailBtn = h("button", { type: "button", class: "puzzle-upload-btn reg-cta" });
      emailBtn.style.cssText = "width:100%;margin-top:12px;padding:18px 16px;font-size:1.1rem;font-weight:800;";
      var syncEmail = function () {
        var em = emailOf(ownIn.value);
        emailBtn.textContent = inviteEmailBusy ? t("Sending…") : "✉️ " + t("Email it to ") + em;
        emailBtn.style.display = em ? "" : "none";
        main.style.display = em ? "none" : "block";
        opts.style.display = em ? "none" : "";
        preview.style.display = em ? "none" : "";
      };
      ownIn.addEventListener("input", function () {
        try { localStorage.setItem(myInviteLineKey(), ownIn.value.slice(0, 140)); } catch (e) {}
        inviteEmailMsg = "";
        preview.textContent = inviteMessage(lastInviteUrl);
        syncEmail();
      });
      // The WhatsApp/text links carry the message as it was when drawn: redraw them
      // once typing stops so they carry the new line too.
      ownIn.addEventListener("change", function () { renderApp(); });
      emailBtn.addEventListener("click", function () {
        var em = emailOf(ownIn.value);
        if (!em || inviteEmailBusy) return;
        inviteEmailBusy = true; inviteEmailMsg = ""; syncEmail();
        fetch(RP + "/api/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(withInviteQuestion({ who: viewerKey, contact: em })) })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
          .then(function (res) {
            inviteEmailBusy = false;
            if (res.ok && !(res.data && res.data._emailSent === false)) {
              if (res.data && res.data.people) state = res.data;
              try { localStorage.setItem(myInviteLineKey(), ""); } catch (e) {}
              nrTrack("invite_sent"); funnelPing("invite_emailed"); funnelPing("invite_via_email"); metaInviteSent();
              inviteEmailMsg = t("Sent! We emailed your invite to ") + em + ".";
              markInviteShared(); headsUpLater();
            } else if (res.data && res.data.error === "email_unverified") {
              inviteEmailMsg = t("Confirm your own email first (check your inbox), or send the link another way.");
            } else {
              inviteEmailMsg = t("Couldn't send the email. Try sending the link another way.");
            }
            renderApp();
          })
          .catch(function () { inviteEmailBusy = false; inviteEmailMsg = t("Couldn't send the email. Try sending the link another way."); renderApp(); });
      });
      kids.push(main);
      kids.push(opts);
      var emStep = emailInviteBlock();
      if (emStep) kids.push(emStep);
      kids.push(h("div", { class: "reg-label", style: "margin-top:16px;text-align:center;", text: t("Your message") }));
      kids.push(inviteLangRow());
      kids.push(ownIn);
      kids.push(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:4px 0 0;font-size:0.82rem;", text: t("Like \"It's me! Try this with me.\" Your own words show it's really you.") }));
      // An email typed in the line: "Email it to ..." shows right here, where they typed it.
      if (inviteEmailMsg) kids.push(h("p", { style: "font-weight:700;margin-top:10px;text-align:center;", text: inviteEmailMsg }));
      kids.push(emailBtn);
      kids.push(preview);
      syncEmail();
    }
    kids.push(stepHead(3, t("Let them know your invite is coming")));
    kids.push(h("p", { class: "puzzle-guess-note", style: "text-align:center;margin:4px 0 0;", text: t("Text or call them so they watch for your invite.") }));
    // Optional: answer today's question for them. Once answered, the message says
    // "I answered today's question for you", a real reason to open it.
    if (chosen && todaysQuestionText()) {
      kids.push(stepHead(4, t("Optional: answer today's question for them")));
      var ab = inviteAnswerBlock();
      if (ab) kids.push(ab);
      if (!iAnsweredToday()) funnelPing("invite_answer_step");
    }
    kids.push(makeFriendLink(false));
    return h("div", { class: "picker-overlay", style: "z-index:50;" }, [h("div", { class: "picker-card" }, kids)]);
  }


  function startChoiceCard() {
    funnelPing("start_choice_shown");
    function option(emoji, title, sub, onClick) {
      var b = h("button", { type: "button", class: "start-opt" }, [
        h("span", { class: "start-emoji", text: emoji }),
        h("span", { class: "start-text" }, [h("strong", { text: title }), h("span", { text: sub })])
      ]);
      b.addEventListener("click", onClick);
      return b;
    }
    var kids = [
      h("h2", { text: t("How would you like to start?") }),
      h("p", { text: t("Nearune is two people answering one question a day, then seeing each other's answers.") }),
      option("💌", t("Invite someone you know"), t("Send them your room. It starts when they join."), function () {
        funnelPing("start_choice_invite"); inviteStepMode = "invite"; renderApp();
      }),
      option("🤝", t("Get matched with someone new"), t("No one in mind? We'll pair you with someone who also chose this. You'll get a notification when you're matched."), function () {
        funnelPing("invite_wait_friend"); location.href = "/home?friend=1";
      })
    ];
    return h("div", { class: "picker-overlay", style: "z-index:50;" }, [h("div", { class: "picker-card" }, kids)]);
  }

  // Home screen while your invited partner hasn't joined yet: your own clock,
  // "Pending" (with days since the invite) for them, your own weather and Local
  // Feel, and the invite card. Replaced by the full two-person screen the moment
  // they register.
  // The weather and Local Feel fetches run once when the page opens — before a
  // brand-new person has registered, so they come back empty. Re-run them once
  // the person's profile (location) exists, and again after the partner joins.
  var soloFeedKey = "";
  function ensureSoloFeed() {
    var me = state.people && state.people[viewerKey];
    var k = me ? viewerKey + "|" + (me.location || "") + "|" + (me.travelLocation || "") : "";
    if (!k || k === soloFeedKey) return;
    soloFeedKey = k;
    loadWeather(); loadNews(); loadHolidays(); loadMusic(); loadThemeSong(); loadMovies();
  }
  // SOLO START: until the partner joins, a confirmed person can still
  // answer today's question on their own. Their answers are saved under the
  // same day keys as usual (the server already accepts a solo answer), so
  // once the partner joins, today's answer is already waiting for them.
  function soloQuestionCard(otherKey) {
    var today = dateKey(new Date());
    var q = questionForKey(today);
    var entry = state.answers[today] || {};
    var mine = entry[viewerKey] && entry[viewerKey].text;
    var card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Today's question") }), h("span", { text: t(formatDateLabel(today)) })]),
      h("p", { class: "question", text: q }),
      uiTranslateBlock(q, null)
    ]);
    if (mine) {
      if (editingEntry === today) {
        card.appendChild(ownAnswerEditor(today));
      } else {
        var mineWrap = h("div", { class: "own-answer-visible" });
        mineWrap.appendChild(h("p", { class: "answer-text", text: mine }));
        var editBtn = h("button", { class: "edit-btn", text: t("Edit your answer") });
        editBtn.addEventListener("click", function () { startEdit(today); });
        mineWrap.appendChild(editBtn);
        card.appendChild(mineWrap);
      }
      var savedMsg = state.origin === "friend" ? t("Saved. Your match will see it as soon as they join, and you'll see theirs once they answer.") : t("Saved. Invite someone to see their answer to this question.");
      card.appendChild(h("div", { class: "waiting", html: PLANE_SVG + "<span>" + savedMsg + "</span>" }));
    } else {
      card.appendChild(h("p", { class: "puzzle-guess-note", text: state.origin === "friend" ? t("Answer now. When your match joins, you'll see each other's answers.") : t("Answer now. When the person you invite joins, you'll see each other's answers.") }));
      var form = h("div", { class: "answer-form" });
      var textarea = document.createElement("textarea");
      textarea.placeholder = t("Type your answer…");
      textarea.value = draftText;
      textarea.addEventListener("input", function () { draftText = textarea.value; });
      var btn = h("button", { class: "send-btn", text: t("Send") });
      btn.addEventListener("click", async function () {
        var text = textarea.value.trim();
        if (!text) return;
        btn.disabled = true;
        try { await api("/api/answer", { date: today, who: viewerKey, text: text }); draftText = ""; }
        catch (e) { if (e && e.code === "flag_cancelled") { btn.disabled = false; return; } if (e && e.code === "content_blocked") { blockedNotice(); return; } online = false; }
        renderApp();
      });
      form.appendChild(textarea); form.appendChild(btn);
      card.appendChild(form);
    }
    return card;
  }
  // Consecutive days (ending today, or yesterday if today isn't answered
  // yet) that YOU answered while solo.
  function soloStreakCard() {
    var today = dateKey(new Date());
    function answered(k) { var a = state.answers[k]; return !!(a && a[viewerKey] && a[viewerKey].text); }
    var count = 0;
    var cursor = answered(today) ? today : keyOffsetDays(today, -1);
    while (answered(cursor)) { count++; cursor = keyOffsetDays(cursor, -1); }
    // Hidden until there's a real streak (2+ days); empty dots are noise.
    if (count < 2) return null;
    var dots = h("div", { class: "streak-dots" });
    for (var i = 6; i >= 0; i--) dots.appendChild(h("span", { class: "streak-dot" + (answered(keyOffsetDays(today, -i)) ? " filled" : "") }));
    var label = count === 0 ? t("Answer today to start your streak.") : t("You've shown up");
    var text = h("div", { class: "streak-text" }, [
      document.createTextNode(label + " "),
      count > 0 ? h("strong", { text: t(count === 1 ? "{n} day" : "{n} days").split("{n}").join(String(count)) }) : null,
      count > 0 ? document.createTextNode(" " + t("in a row.")) : null
    ]);
    return h("div", { class: "streak-card" }, [text, dots]);
  }
  // A clearly labeled EXAMPLE of what a partner's answer looks like, so a
  // new solo user can see (and hear) the translation feature before anyone
  // has joined. It is never presented as a real person: the eyebrow says
  // Example, and there's no name.
  function sampleAnswerCard() {
    var mineLang = langCodeFor(viewerKey);
    var sample = mineLang === "es"
      ? { lang: "fr", text: "Un inconnu m'a tenu la porte sous la pluie. Ça m'a fait sourire toute la matinée." }
      : { lang: "es", text: "Mi vecino me regaló limones de su árbol. Pensé en ti cuando los vi." };
    var card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Example") }), h("span", { text: t("How their answer will look") })]),
      h("p", { class: "puzzle-guess-note", text: t("What small thing made you smile today?") }),
      h("p", { class: "answer-text", text: sample.text })
    ]);
    if (mineLang !== sample.lang) card.appendChild(translateBlock(sample.text, mineLang, sample.lang, null));
    card.appendChild(h("p", { class: "puzzle-guess-note", text: t("Their answer shows in your language, and you can hear it read aloud, in their own voice once they record a sample.") }));
    return card;
  }
  // ---- Rooms list + "Make a friend" rooms ----
  // The opening page (/home) keeps its list of rooms on this device; every
  // room a person is registered in adds itself here.
  var roomRemembered = false;
  function rememberRoom() {
    if (roomRemembered || !viewerKey || !state || !state.people || !state.people[viewerKey]) return;
    try {
      var list = JSON.parse(localStorage.getItem("nearuneRooms") || "[]");
      if (!Array.isArray(list)) list = [];
      var isFriend = state.origin === "friend";
      var found = null;
      for (var i = 0; i < list.length; i++) { if (list[i].id === ROOM) found = list[i]; }
      if (!found) list.push(isFriend ? { id: ROOM, friend: true } : { id: ROOM });
      else if (isFriend && !found.friend) found.friend = true;
      localStorage.setItem("nearuneRooms", JSON.stringify(list));
      roomRemembered = true;
    } catch (e) {}
  }
  function closedRoomCard() {
    if (state.closedBy === "no_show" || state.closedBy === "no_match") {
      var again = h("button", { class: "puzzle-upload-btn", type: "button", style: "margin-top: 14px;", text: t("Find me a new friend") });
      again.addEventListener("click", function () {
        try {
          var list = JSON.parse(localStorage.getItem("nearuneRooms") || "[]");
          if (Array.isArray(list)) localStorage.setItem("nearuneRooms", JSON.stringify(list.filter(function (r) { return r.id !== ROOM; })));
          localStorage.removeItem("nearuneFriend");
        } catch (e) {}
        location.href = "/home?friend=1";
      });
      return h("div", { class: "card", style: "margin: 60px 16px; text-align: center;" }, [
        h("p", { class: "puzzle-guess-note", text: state.closedBy === "no_match" ? t("We couldn't find you a match this time, so this room has closed. Sorry about that!") : t("Your match didn't join within a day, so this room has closed. Sorry about that!") }),
        again,
        h("div", { style: "margin-top: 10px;" }, [h("a", { class: "switch-link", href: "/home", text: t("Back to my rooms") })])
      ]);
    }
    // Make a friend room ended by the other person (often before this person
    // even opened it): say so plainly and offer a new match right here.
    if (state.origin === "friend" && state.closedBy && state.closedBy !== "admin" && state.closedBy !== viewerKey) {
      var again2 = h("button", { class: "puzzle-upload-btn", type: "button", style: "margin-top: 14px;", text: t("Find me a new friend") });
      again2.addEventListener("click", function () {
        try {
          var list2 = JSON.parse(localStorage.getItem("nearuneRooms") || "[]");
          if (Array.isArray(list2)) localStorage.setItem("nearuneRooms", JSON.stringify(list2.filter(function (r) { return r.id !== ROOM; })));
          localStorage.removeItem("nearuneFriend");
        } catch (e) {}
        location.href = "/home?friend=1";
      });
      return h("div", { class: "card", style: "margin: 60px 16px; text-align: center;" }, [
        h("p", { class: "puzzle-guess-note", text: t("Your match left this room before you two got to talk. Sorry about that! Tap below and we'll find you someone new.") }),
        again2,
        h("div", { style: "margin-top: 10px;" }, [h("a", { class: "switch-link", href: "/home", text: t("Back to my rooms") })])
      ]);
    }
    var msg = state.closedBy === "admin" ? t("This room was closed by Nearune.") : (state.closedBy && state.closedBy === viewerKey) ? t("You left this room.") : t("This room has ended.");
    return h("div", { class: "card", style: "margin: 60px 16px; text-align: center;" }, [
      h("p", { class: "puzzle-guess-note", text: msg }),
      h("a", { class: "switch-link", href: "/home", text: t("Back to my rooms") })
    ]);
  }
  // "Leave room": forget this room on this device and go back to the rooms
  // screen. Your partner's side and the room's history are not touched (use
  // "Delete my data" for that). Make a friend rooms end for both people.
  function leaveRoomLocal() {
    if (state && state.origin === "friend" && viewerKey) { leaveFriend(false); return; }
    if (!window.confirm(t("Leave this room? It will be removed from your rooms on this device. Your partner keeps the room, and you can rejoin with the room code."))) return;
    try {
      var list = JSON.parse(localStorage.getItem("nearuneRooms") || "[]");
      if (Array.isArray(list)) {
        list = list.filter(function (r) { return r.id !== ROOM; });
        localStorage.setItem("nearuneRooms", JSON.stringify(list));
      }
      localStorage.removeItem(VIEWER_LS_KEY);
      localStorage.removeItem(TAB_LS_KEY);
      if (localStorage.getItem(MY_ROOM_LS_KEY) === ROOM) localStorage.removeItem(MY_ROOM_LS_KEY);
    } catch (e) {}
    location.href = "/home";
  }
  function leaveRoomButton() {
    if (!ROOM) return null;
    var b = h("button", { class: "switch-link", type: "button", text: t("Leave room") });
    b.addEventListener("click", leaveRoomLocal);
    return b;
  }
  // Feedback sheet (Mark, Dec 2; Google Play Child Safety Standards): send
  // the Nearune team an idea, a problem or a safety concern without leaving
  // the app.
  function feedbackSheet() {
    var bg = document.createElement("div");
    bg.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,16,12,0.55);display:flex;align-items:flex-end;justify-content:center;padding:0 0 env(safe-area-inset-bottom,0px)";
    var sh = document.createElement("div");
    sh.style.cssText = "width:100%;max-width:520px;max-height:90vh;overflow:auto;background:#FBF7F1;color:#2A211B;border-radius:22px 22px 0 0;padding:20px 18px 18px;box-sizing:border-box;font:inherit";
    function para(text, css) { var p = document.createElement("p"); p.style.cssText = css; p.textContent = text; sh.appendChild(p); return p; }
    para(t("Send feedback or report a concern"), "margin:0 0 4px;font-weight:800;font-size:1.1rem");
    para(t("This goes straight to the Nearune team. The other person in your room never sees it."), "margin:0 0 12px;font-size:0.92rem;line-height:1.4;color:#5A4A3E");
    var picked = "";
    var kinds = [["idea", "Idea or feedback"], ["problem", "Something isn't working"], ["safety", "Safety concern"], ["child", "Child safety concern"]];
    var btns = [];
    var go;
    kinds.forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = t(k[1]);
      b.style.cssText = "display:block;width:100%;text-align:left;margin:0 0 8px;padding:12px 14px;border-radius:14px;border:1.5px solid #E2D6C8;background:#fff;color:#2A211B;font:inherit;font-size:0.98rem;cursor:pointer";
      b.addEventListener("click", function () {
        picked = k[0];
        btns.forEach(function (x) { x.style.borderColor = "#E2D6C8"; x.style.boxShadow = "none"; });
        b.style.borderColor = "#2A211B"; b.style.boxShadow = "0 0 0 2px rgba(42,33,27,0.15)";
        check();
      });
      btns.push(b); sh.appendChild(b);
    });
    var msg = document.createElement("textarea");
    msg.rows = 4; msg.maxLength = 2000;
    msg.placeholder = t("Tell us what happened or what you'd like to see");
    msg.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:4px 0 8px;padding:10px 12px;border-radius:12px;border:1.5px solid #E2D6C8;background:#fff;color:#2A211B;font:inherit;font-size:0.95rem;resize:vertical";
    sh.appendChild(msg);
    var reply = document.createElement("input");
    reply.type = "email"; reply.maxLength = 200;
    reply.placeholder = t("Your email, if you'd like a reply (optional)");
    reply.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:10px 12px;border-radius:12px;border:1.5px solid #E2D6C8;background:#fff;color:#2A211B;font:inherit;font-size:0.95rem";
    sh.appendChild(reply);
    var urgent = para(t("If a child is in immediate danger, call your local emergency number first."), "display:none;margin:0 0 12px;font-size:0.88rem;line-height:1.4;color:#B3361F;font-weight:600");
    go = document.createElement("button");
    go.type = "button"; go.disabled = true; go.textContent = t("Send");
    go.style.cssText = "display:block;width:100%;padding:14px;border:0;border-radius:14px;background:#2A211B;color:#fff;font:inherit;font-weight:700;font-size:1rem;cursor:pointer;opacity:0.45";
    function check() {
      var ok = !!picked && msg.value.trim().length >= 3;
      go.disabled = !ok; go.style.opacity = ok ? "1" : "0.45";
      urgent.style.display = picked === "child" ? "block" : "none";
    }
    msg.addEventListener("input", check);
    var cancel = document.createElement("button");
    cancel.type = "button"; cancel.textContent = t("Cancel");
    cancel.style.cssText = "display:block;width:100%;margin-top:8px;padding:12px;border:0;background:transparent;color:#5A4A3E;font:inherit;font-size:0.95rem;cursor:pointer";
    function close() { if (bg.parentNode) bg.parentNode.removeChild(bg); }
    cancel.addEventListener("click", close);
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); });
    go.addEventListener("click", function () {
      if (go.disabled) return;
      go.disabled = true; go.textContent = t("Sending…");
      fetch(RP + "/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, kind: picked, message: msg.value, replyTo: reply.value }) })
        .then(function (r) { if (!r.ok) throw new Error("bad"); return r.json(); })
        .then(function () {
          while (sh.firstChild) sh.removeChild(sh.firstChild);
          para(t("Thank you. Your message reached the Nearune team."), "margin:6px 0 14px;font-weight:700;font-size:1.05rem");
          var done = document.createElement("button");
          done.type = "button"; done.textContent = t("Done");
          done.style.cssText = go.style.cssText.replace("opacity:0.45", "opacity:1");
          done.addEventListener("click", close);
          sh.appendChild(done);
        })
        .catch(function () { go.disabled = false; go.textContent = t("Send"); try { window.alert(t("Couldn't send that. Please try again.")); } catch (e) {} });
    });
    sh.appendChild(go); sh.appendChild(cancel);
    bg.appendChild(sh);
    document.body.appendChild(bg);
  }
  // Report sheet (Mark, Nov 30): pick a reason, add a note if you like, then
  // report and leave. The reason goes to the Nearune team only.
  function reportSheet() {
    var bg = document.createElement("div");
    bg.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,16,12,0.55);display:flex;align-items:flex-end;justify-content:center;padding:0 0 env(safe-area-inset-bottom,0px)";
    var sh = document.createElement("div");
    sh.style.cssText = "width:100%;max-width:520px;max-height:90vh;overflow:auto;background:#FBF7F1;color:#2A211B;border-radius:22px 22px 0 0;padding:20px 18px 18px;box-sizing:border-box;font:inherit";
    var title = document.createElement("p");
    title.style.cssText = "margin:0 0 4px;font-weight:800;font-size:1.1rem";
    title.textContent = t("Report and leave");
    var sub = document.createElement("p");
    sub.style.cssText = "margin:0 0 12px;font-size:0.92rem;line-height:1.4;color:#5A4A3E";
    sub.textContent = t("What happened? Only the Nearune team sees this. The room ends for both of you, and you won't be matched again.");
    sh.appendChild(title); sh.appendChild(sub);
    var picked = "";
    var reasons = [["spam", "Spam or scam"], ["abuse", "Rude, hateful or sexual"], ["fake", "Fake profile or lying about who they are"], ["minor", "Seems to be under 18"], ["other", "Something else"]];
    var btns = [];
    reasons.forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = t(r[1]);
      b.style.cssText = "display:block;width:100%;text-align:left;margin:0 0 8px;padding:12px 14px;border-radius:14px;border:1.5px solid #E2D6C8;background:#fff;color:#2A211B;font:inherit;font-size:0.98rem;cursor:pointer";
      b.addEventListener("click", function () {
        picked = r[0];
        btns.forEach(function (x) { x.style.borderColor = "#E2D6C8"; x.style.boxShadow = "none"; });
        b.style.borderColor = "#B3361F"; b.style.boxShadow = "0 0 0 2px rgba(179,54,31,0.2)";
        go.disabled = false; go.style.opacity = "1";
      });
      btns.push(b); sh.appendChild(b);
    });
    var note = document.createElement("textarea");
    note.rows = 2; note.maxLength = 300;
    note.placeholder = t("Anything else we should know? (optional)");
    note.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:4px 0 12px;padding:10px 12px;border-radius:12px;border:1.5px solid #E2D6C8;background:#fff;color:#2A211B;font:inherit;font-size:0.95rem;resize:vertical";
    sh.appendChild(note);
    var go = document.createElement("button");
    go.type = "button"; go.disabled = true;
    go.textContent = t("Report and leave");
    go.style.cssText = "display:block;width:100%;padding:14px;border:0;border-radius:14px;background:#B3361F;color:#fff;font:inherit;font-weight:700;font-size:1rem;cursor:pointer;opacity:0.45";
    var cancel = document.createElement("button");
    cancel.type = "button"; cancel.textContent = t("Cancel");
    cancel.style.cssText = "display:block;width:100%;margin-top:8px;padding:12px;border:0;background:transparent;color:#5A4A3E;font:inherit;font-size:0.95rem;cursor:pointer";
    function close() { if (bg.parentNode) bg.parentNode.removeChild(bg); }
    cancel.addEventListener("click", close);
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); });
    go.addEventListener("click", function () {
      if (!picked || go.disabled) return;
      go.disabled = true; go.textContent = t("Sending…");
      fetch(RP + "/api/leave-friend", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, report: true, reason: picked, note: note.value }) })
        .then(function (r) { if (!r.ok) throw new Error("bad"); return r.json(); })
        .then(function (d) { close(); state = d; renderApp(); })
        .catch(function () { go.disabled = false; go.textContent = t("Report and leave"); try { window.alert(t("Couldn't do that. Please try again.")); } catch (e) {} });
    });
    sh.appendChild(go); sh.appendChild(cancel);
    bg.appendChild(sh);
    document.body.appendChild(bg);
  }
  // What to tell someone whose picture or words were blocked (Mark, Nov 30):
  // which part, and in plain terms why.
  function blockedMsg(b, kind) {
    var words = b && b.part === "text";
    if (words) return kind === "puzzle" ? t("That question or answer can't be used here. Please change it.") : t("That comment can't be shared here. Please change it.");
    var thing = kind === "video" ? t("That video") : t("That picture");
    if (b && b.why === "sexual") return thing + " " + t("looks too revealing for Nearune. Try cropping it or choosing another.");
    return thing + " " + t("can't be shared on Nearune. Please choose another.");
  }
  function leaveFriend(report) {
    if (report && state && !state.friendWaiting) { reportSheet(); return; }
    var q = report
      ? t("Report this person and leave? This ends the room for both of you, and you won't be matched again.")
      : t("Leave this room? This ends it for both of you, and you won't be matched again.");
    // Matched only minutes ago: the other person was just notified and may
    // not have opened Nearune yet, so say that before they give up.
    if (state && state.friendWaiting) q = t("Stop looking for a friend? This room will close.");
    else try {
      var ageMin = state && state.createdAt ? (Date.now() - new Date(state.createdAt).getTime()) / 60000 : 999;
      if (!report && ageMin < 120) q = t("Your match was notified when you were paired and may not have opened Nearune yet. Most people join within a few hours. Leave anyway? This ends the room for both of you.");
    } catch (e) {}
    if (!window.confirm(q)) return;
    fetch(RP + "/api/leave-friend", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, report: report }) })
      .then(function (r) { if (!r.ok) throw new Error("bad"); return r.json(); })
      .then(function (d) { state = d; renderApp(); })
      .catch(function () { try { window.alert(t("Couldn't do that. Please try again.")); } catch (e) {} });
  }
  // What a room with someone you already know has that a Make a friend room doesn't.
  function friendFeaturesNote() {
    return h("p", { class: "puzzle-guess-note", style: "margin: 0 0 8px;", text: t("Rooms with someone you know also have the photo puzzle, photo and video sharing, and shared links.") });
  }
  // Become friends (Mark, Nov 28): after 3 days of both answering, either
  // person can ask; when the other says yes, photos, the photo puzzle and
  // links turn on for both. Until then the room stays limited.
  var FRIENDS_AFTER_DAYS = 3;
  function friendLimited() { return !!(state && state.origin === "friend" && !state.friendsAt); }
  function daysBothAnswered() {
    var a = (state && state.answers) || {}, n = 0;
    Object.keys(a).forEach(function (d) { var x = a[d]; if (x && x.mark && x.mark.text && x.nikita && x.nikita.text) n++; });
    return n;
  }
  var friendBusy = false;
  function sayFriends(yes) {
    if (friendBusy) return;
    friendBusy = true;
    api("/api/become-friends", { who: viewerKey, yes: yes })
      .then(function () { friendBusy = false; renderApp(); })
      .catch(function () { friendBusy = false; try { window.alert(t("Couldn't do that. Please try again.")); } catch (e) {} });
  }
  function friendAskDismissKey() { return "nearuneFriendAsk:" + (ROOM || "main"); }
  // top: the card above today's question (only when there's something to do).
  function becomeFriendsBlock(top) {
    if (!state || state.origin !== "friend" || state.friendsAt || state.closed || state.friendWaiting || !viewerKey || !isConfirmedKey(viewerKey)) return null;
    var other = otherKeyOf(viewerKey), name = personName(other), n = daysBothAnswered();
    var req = state.friendRequest;
    var box = h("div", { class: top ? "card friend-ask" : "friend-ask-inline" });
    var row = h("div", { class: "friend-ask-row" });
    function b(text, cls, fn) { var x = h("button", { type: "button", class: cls, text: text }); x.addEventListener("click", fn); return x; }
    if (req && req.by === other) {
      box.appendChild(h("p", { class: "friend-ask-t", text: "\uD83E\uDD1D " + tTemplate("{name} wants to become friends", { name: name }) }));
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:0 0 10px;", text: t("Saying yes turns on photos, the photo puzzle and shared links for both of you. You can still report or leave at any time.") }));
      row.appendChild(b(t("Become friends"), "picker-btn friend-yes", function () { funnelPing("friend_ask_yes"); sayFriends(true); }));
      row.appendChild(b(t("Not now"), "picker-btn", function () { sayFriends(false); }));
      box.appendChild(row);
      return box;
    }
    if (req && req.by === viewerKey) {
      if (top) return null;
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:0 0 6px;", text: tTemplate("You asked {name} to become friends. Waiting for them to say yes.", { name: name }) }));
      row.appendChild(b(t("Cancel request"), "switch-link", function () { sayFriends(false); }));
      box.appendChild(row);
      return box;
    }
    if (n < FRIENDS_AFTER_DAYS) {
      if (top) return null;
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:0 0 8px;", text: tTemplate("After {n} days of answering together, you can become friends and turn on photos, the photo puzzle and links.", { n: String(FRIENDS_AFTER_DAYS) }) + " (" + Math.min(n, FRIENDS_AFTER_DAYS) + "/" + FRIENDS_AFTER_DAYS + ")" }));
      return box;
    }
    if (top) { try { if (localStorage.getItem(friendAskDismissKey())) return null; } catch (e) {} }
    funnelPing("friend_ask_shown");
    box.appendChild(h("p", { class: "friend-ask-t", text: "\uD83E\uDD1D " + tTemplate("Become friends with {name}?", { name: name }) }));
    box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:0 0 10px;", text: tTemplate("You've answered together for {n} days. If you both say yes, photos, the photo puzzle and shared links turn on.", { n: String(n) }) }));
    row.appendChild(b(t("Ask to become friends"), "picker-btn friend-yes", function () { funnelPing("friend_ask_sent"); sayFriends(true); }));
    if (top) row.appendChild(b(t("Not now"), "picker-btn", function () { try { localStorage.setItem(friendAskDismissKey(), "1"); } catch (e) {} renderApp(); }));
    box.appendChild(row);
    return box;
  }
  function friendAskCard() { return becomeFriendsBlock(true); }
  function friendBanner() {
    if (!state || state.origin !== "friend" || !viewerKey) return null;
    var box = h("div", { class: "card" });
    if (state.friendWaiting) {
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin: 0 0 8px;", text: t("Make a friend matches you with someone new. When you're matched, be kind and keep personal details private.") }));
      box.appendChild(friendFeaturesNote());
      var stop = h("button", { class: "switch-link", type: "button", style: "color:#4A3B30; font-size:0.9rem; opacity:1;", text: t("Stop looking") });
      stop.addEventListener("click", function () { leaveFriend(false); });
      box.appendChild(h("div", { class: "switch-row" }, [stop]));
      return box;
    }
    if (state.friendsAt) {
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin: 0 0 8px;", text: tTemplate("You and {name} are friends on Nearune. Photos, the photo puzzle and links are on. Keep being kind, and share personal details only when you're comfortable.", { name: personName(otherKeyOf(viewerKey)) }) }));
    } else {
      box.appendChild(h("p", { class: "puzzle-guess-note", style: "margin: 0 0 8px;", text: t("You met this person through Make a friend. Be kind and keep personal details private. Photo sharing is off in this room.") }));
      var bf = becomeFriendsBlock(false);
      if (bf) box.appendChild(bf);
    }
    var row = h("div", { class: "switch-row" });
    // Fixed colors: this row sits in a light card, so the night-sky light link
    // color would make these safety links nearly invisible.
    var rep = h("button", { class: "switch-link", type: "button", style: "color:#B3361F; font-size:0.9rem; font-weight:600; opacity:1;", text: t("Report and leave") });
    rep.addEventListener("click", function () { leaveFriend(true); });
    var lv = h("button", { class: "switch-link", type: "button", style: "color:#4A3B30; font-size:0.9rem; opacity:1;", text: t("Leave this room") });
    lv.addEventListener("click", function () { leaveFriend(false); });
    row.appendChild(rep);
    row.appendChild(lv);
    box.appendChild(row);
    return box;
  }
  var soloFeedOpen = false;
  // "Higher or lower" — a tiny game for the days before a partner joins.
  // Pairs come from one category, so the comparison is always fair. Streak and
  // best streak stay on this device.
  var HL_SETS = [
    { q: "Which is taller?", unit: "m", items: [["Eiffel Tower", 330], ["Statue of Liberty (with base)", 93], ["Big Ben", 96], ["Burj Khalifa", 828], ["Golden Gate Bridge towers", 227], ["Space Needle", 184], ["Empire State Building (with antenna)", 443]] },
    { q: "Which mountain is higher?", unit: "m", items: [["Mount Everest", 8849], ["K2", 8611], ["Mont Blanc", 4806], ["Mount Fuji", 3776], ["Kilimanjaro", 5895], ["Denali", 6190], ["The Matterhorn", 4478], ["Ben Nevis", 1345]] },
    { q: "Which river is longer?", unit: "km", items: [["The Nile", 6650], ["The Amazon", 6400], ["The Mississippi", 3730], ["The Thames", 346], ["The Mekong", 4350]] },
    { q: "Which animal is faster?", unit: "km/h", items: [["Cheetah", 110], ["Peregrine falcon (diving)", 390], ["Horse (gallop)", 88], ["Usain Bolt (top speed)", 44], ["Greyhound", 72]] },
    { q: "Which came later?", unit: "", items: [["The Eiffel Tower opening", 1889], ["The Golden Gate Bridge opening", 1937], ["The first iPhone", 2007], ["The first Moon landing", 1969], ["The Titanic sinking", 1912], ["The fall of the Berlin Wall", 1989], ["The Statue of Liberty dedication", 1886], ["The Wright brothers' first flight", 1903]] }
  ];
  var hlState = null;
  function hlLoad() { try { return JSON.parse(localStorage.getItem("nearuneHL") || "{}") || {}; } catch (e) { return {}; } }
  function hlSave(o) { try { localStorage.setItem("nearuneHL", JSON.stringify(o)); } catch (e) {} }
  function hlFmt(set, v) { return (set.unit === "" ? String(v) : v.toLocaleString() + " " + set.unit); }
  function hlNewRound() {
    var set = HL_SETS[Math.floor(Math.random() * HL_SETS.length)];
    var i = Math.floor(Math.random() * set.items.length), j = i;
    while (j === i) j = Math.floor(Math.random() * set.items.length);
    hlState = { set: set, a: set.items[i], b: set.items[j], picked: null };
  }
  function waitingGameCard() {
    if (!hlState) hlNewRound();
    var saved = hlLoad();
    var streak = saved.streak || 0, best = saved.best || 0;
    var g = hlState;
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "eyebrow" }, [h("span", { text: t("While you wait") })]));
    card.appendChild(h("p", { class: "reg-title", text: t("Higher or lower?") }));
    card.appendChild(h("p", { class: "puzzle-guess-note", text: t(g.set.q) }));
    card.appendChild(h("p", { style: "font-weight:700;font-size:1.05rem;margin:6px 0 2px;", text: g.a[0] + ": " + hlFmt(g.set, g.a[1]) }));
    card.appendChild(h("p", { style: "margin:0 0 12px;", text: g.set.unit === "" ? t("Did this come later or earlier?") + " " + g.b[0] : t("Is") + " " + g.b[0] + " " + t("higher or lower?") }));
    function pick(guessHigher) {
      if (g.picked !== null) return;
      var higher = g.b[1] > g.a[1];
      g.picked = (guessHigher === higher) ? "right" : "wrong";
      var cur = hlLoad();
      if (g.picked === "right") { cur.streak = (cur.streak || 0) + 1; if (cur.streak > (cur.best || 0)) cur.best = cur.streak; }
      else cur.streak = 0;
      hlSave(cur);
      renderApp();
    }
    if (g.picked === null) {
      var up = h("button", { class: "puzzle-upload-btn reg-cta", style: "margin-right:8px;", text: "↑ " + (g.set.unit === "" ? t("Later") : t("Higher")) });
      var down = h("button", { class: "puzzle-choose-btn", text: "↓ " + (g.set.unit === "" ? t("Earlier") : t("Lower")) });
      up.addEventListener("click", function () { pick(true); });
      down.addEventListener("click", function () { pick(false); });
      card.appendChild(h("div", { class: "inv-actions" }, [up, down]));
    } else {
      card.appendChild(h("p", { style: "font-weight:700;margin:0 0 4px;", text: (g.picked === "right" ? t("Right!") : t("Not quite.")) + " " + g.b[0] + ": " + hlFmt(g.set, g.b[1]) }));
      var nxt = h("button", { class: "puzzle-upload-btn reg-cta", text: t("Next one") });
      nxt.addEventListener("click", function () { hlNewRound(); renderApp(); });
      card.appendChild(nxt);
    }
    if (streak || best) card.appendChild(h("p", { class: "puzzle-guess-note", style: "margin-top:10px;", text: t("Streak") + " " + streak + " · " + t("Best") + " " + best }));
    return card;
  }

  function renderSoloHome(app, otherKey) {
    if (showDeleteConfirm) { app.appendChild(deleteConfirmScreen()); return; }
    if (settingsOpen) { app.appendChild(settingsSheet()); return; }
    ensureSoloFeed();
    // Solo order (per Mark): clocks, traveling, partner invite, weather,
    // daily question, Local Feel, and the email-confirm reminder last.
    app.appendChild(header());
    var travelRow = travelBlock();
    if (travelRow) app.appendChild(travelRow);
    var confirmed = isConfirmedKey(viewerKey);
    // Registered by email under the old flow and not yet confirmed: the
    // "check your email" card stands in for the invite card (the server
    // only lets confirmed people send invites).
    if (!confirmed) app.appendChild(registrationFlow());
    else if (state.origin === "friend" && state.friendWaiting) {
      app.appendChild(h("div", { class: "card" }, [
        h("div", { class: "eyebrow" }, [h("span", { text: t("Finding you a friend") })]),
        h("p", { class: "puzzle-guess-note", text: t("We're looking for someone to match you with. Answer today's question now, and your match will see your answer as soon as they join.") })
      ]));
    } else if (state.origin === "friend") {
      app.appendChild(h("div", { class: "card" }, [
        h("div", { class: "eyebrow" }, [h("span", { text: t("Waiting for your match") })]),
        h("p", { class: "puzzle-guess-note", text: t("Your match hasn't joined yet. They'll show up here as soon as they do. You can answer today's question in the meantime.") })
      ]));
    } else {
      var invCard = inviteFlow(otherKey);
      app.appendChild(invCard);
      var invStep = sendInviteStep();
      if (invStep) app.appendChild(invStep);
      var rsCard = invStep ? null : resendCard();
      if (rsCard) app.appendChild(rsCard);
      var scCard = shareCatchCard();
      if (scCard) app.appendChild(scCard);
      var irCard = inviteRevealCard();
      if (irCard) app.appendChild(irCard);
    }
    // Today's question sits right under the invite, so there's an obvious
    // next step after sending it.
    // Today's question waits until they've said who the room is for (it
    // picks the question set: partner, family or friend).
    if (confirmed) { var hc = safePart("holiday", holidayCard); if (hc) app.appendChild(hc); }
    if (confirmed && (state.relationship || state.origin === "friend")) app.appendChild(soloQuestionCard(otherKey));
    if (confirmed) { var qv = questionVoteCard(); if (qv) app.appendChild(qv); }
    var weatherBlock = weatherWidgetBlock();
    if (weatherBlock) app.appendChild(weatherBlock);
    if (confirmed) {
      if (state.origin !== "friend") app.appendChild(waitingGameCard());
      var streak = soloStreakCard();
      if (streak) app.appendChild(streak);
      // The example only helps until they've answered once themselves.
      var everAnswered = Object.keys(state.answers || {}).some(function (k) { var a = state.answers[k]; return !!(a && a[viewerKey] && a[viewerKey].text); });
      if (!everAnswered) app.appendChild(sampleAnswerCard());
    }
    // Local Feel collapsed to one line while solo; tap to open.
    var feedBlocks = [themeSongBlock(), newsLineBlock(), musicLineBlock(), moviesLineBlock()].filter(Boolean);
    if (feedBlocks.length) {
      var feedToggle = h("button", { class: "journal-toggle" + (soloFeedOpen ? " open" : ""), html: '<span class="chevron">›</span><span>' + t(soloFeedOpen ? "Hide your city" : "See what's happening in your city") + "</span>" });
      feedToggle.addEventListener("click", function () { soloFeedOpen = !soloFeedOpen; renderApp(); });
      app.appendChild(feedToggle);
      if (soloFeedOpen) feedBlocks.forEach(function (b) { app.appendChild(b); });
    }
    var meNow = state.people && state.people[viewerKey];
    if (confirmed && meNow && meNow.emailVerified === false) {
      app.appendChild(h("div", { class: "card" }, [
        h("div", { class: "eyebrow" }, [h("span", { text: t("Confirm your email") })]),
        h("p", { class: "puzzle-guess-note", text: t("We sent you a link. Confirm it so you can get back into your room if you ever lose your link. It's only used for that. Until you confirm (up to 7 days) we keep your email so we can send a reminder; after that Nearune doesn't save it.") })
      ]));
    }
    // Report / Leave sit at the bottom, out of the way of the first
    // question (Mark, Nov 26).
    if (confirmed && state.origin === "friend") { var fbSolo = friendBanner(); if (fbSolo) app.appendChild(fbSolo); }
    app.appendChild(settingsButtonRow());
    if (!online) app.appendChild(h("p", { class: "offline-note", text: t("Having trouble syncing — check your connection.") }));
  }

  // Draws one section of the room page. If that section throws (bad or
  // unexpected room data), it's skipped so the rest of the page still shows,
  // and the error goes to the server log once per page load.
  var clientErrorsSent = {};
  function reportClientError(part, e) {
    try {
      var msg = (e && e.message) || String(e);
      var key = part + ":" + msg;
      if (clientErrorsSent[key]) return;
      clientErrorsSent[key] = true;
      fetch(RP + "/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ part: part, msg: msg, stack: (e && e.stack) || "", who: viewerKey || "" }) }).catch(function () {});
    } catch (x) {}
  }
  function safePart(part, fn) {
    try { return fn(); } catch (e) { reportClientError(part, e); return null; }
  }
  function addPart(app, part, fn) {
    var el = safePart(part, fn);
    if (el) app.appendChild(el);
  }
  // Typing guard: background refreshes (weather, news, polling) used to
  // rebuild the page while someone was typing, which dropped the cursor
  // out of the answer box. Now they wait until the person leaves the box,
  // and any render that does happen puts the cursor back where it was.
  var renderWaiting = false;
  function typingNow() {
    var a = document.activeElement;
    if (!a) return false;
    if (a.tagName === "TEXTAREA") return true;
    return a.tagName === "INPUT" && /^(text|email|tel|search|url|number|)$/i.test(a.getAttribute("type") || "");
  }
  function backgroundRender() {
    if (typingNow()) { renderWaiting = true; return; }
    renderApp();
  }
  document.addEventListener("focusout", function () {
    setTimeout(function () {
      if (renderWaiting && !typingNow()) { renderWaiting = false; safeRerender(); }
    }, 400);
  });
  function fieldSig(el) {
    return el.tagName + "|" + (el.className || "") + "|" + (el.getAttribute("placeholder") || "") + "|" + (el.getAttribute("name") || "");
  }
  function renderApp() {
    var app = document.getElementById("app");
    var a = document.activeElement;
    var keep = null;
    if (app && a && typingNow() && app.contains(a)) {
      var sig = fieldSig(a);
      var same = Array.prototype.filter.call(app.querySelectorAll(a.tagName), function (x) { return fieldSig(x) === sig; });
      keep = { sig: sig, tag: a.tagName, idx: same.indexOf(a), value: a.value, s: a.selectionStart, e: a.selectionEnd, top: a.scrollTop };
    }
    // A popup the person has scrolled keeps its place: the app redraws every few
    // seconds, and each redraw used to send a tall card (the invite card) back to the top.
    // (Only the same popup: matched by its heading, so a new popup starts at its top.)
    var ovSig = function (o) { var hd = o.querySelector("h2"); return hd ? hd.textContent : ""; };
    var ovOld = document.querySelectorAll(".picker-overlay"), ovKept = [];
    for (var oi = 0; oi < ovOld.length; oi++) ovKept.push({ sig: ovSig(ovOld[oi]), top: ovOld[oi].scrollTop });
    renderAppNow();
    var ovNew = document.querySelectorAll(".picker-overlay");
    for (var oj = 0; oj < ovNew.length && oj < ovKept.length; oj++) { if (ovKept[oj].top && ovKept[oj].sig === ovSig(ovNew[oj])) ovNew[oj].scrollTop = ovKept[oj].top; }
    if (!keep || !app) return;
    var again = Array.prototype.filter.call(app.querySelectorAll(keep.tag), function (x) { return fieldSig(x) === keep.sig; });
    var el = again[keep.idx] || (again.length === 1 ? again[0] : null);
    if (!el) return;
    try {
      if (el.value !== keep.value && keep.value) { el.value = keep.value; el.dispatchEvent(new Event("input", { bubbles: true })); }
      el.focus({ preventScroll: true });
      if (keep.s != null) el.setSelectionRange(keep.s, keep.e);
      el.scrollTop = keep.top;
    } catch (e) {}
  }
  function renderAppNow() {
    nrCheckState();
    var app = document.getElementById("app");
    if (!app) return;
    app.innerHTML = "";
    if (state && state.error === "region_unavailable") {
      var rb = document.createElement("div");
      rb.style.margin = "60px 24px"; rb.style.textAlign = "center"; rb.style.fontSize = "18px";
      rb.textContent = t("Nearune isn't available in that location.");
      app.appendChild(rb); return;
    }

    if (ROOM && state && state.closed) { app.appendChild(closedRoomCard()); return; }
    if (inviteParams) { app.appendChild(acceptInviteForm()); return; }
    // A brand-new room (not the legacy one) with nobody registered yet has
    // only one real person so far — whoever has the link. This stays true
    // across every render (not just the one where viewerKey gets assigned),
    // since state.people is what actually tells us nobody's registered.
    var nobodyRegisteredYet = !!(ROOM && (!state.people || (!state.people.mark && !state.people.nikita)));
    soloRegistration = nobodyRegisteredYet;
    if (!viewerKey) {
      // Skip the "who's here" picker (it would show placeholder names, not
      // anyone real) and put the first visitor straight into registering.
      if (nobodyRegisteredYet) {
        viewerKey = "mark";
        soloRegistration = true;
        try { localStorage.setItem(VIEWER_LS_KEY, "mark"); } catch (e) {}
      } else {
        app.appendChild(pickerOverlay()); return;
      }
    }

    rememberProfile();
    rememberRoom();
    // The legacy room (no ROOM id) predates this registration/confirm
    // system entirely — Mark and Nikita have real hardcoded placeholder
    // identities there (see PEOPLE) and have always used the app without
    // ever going through it, so it never gates them. Every other room
    // (created via /new) is registration-required from the start.
    if (ROOM) {
      var mine = state.people && state.people[viewerKey];
      var otherKey = viewerKey === "mark" ? "nikita" : "mark";
      if (mine && !mine.confirmed && state.pendingConfirm && state.pendingConfirm[viewerKey] && !showRegisterForm && !isConfirmedKey(otherKey)) {
        renderSoloHome(app, otherKey); { var spSolo = sharePanel(); if (spSolo) app.appendChild(spSolo); } return;
      }
      // Someone starting a brand-new room sees today's question first and
      // answers it; name, city and language come after they tap Send.
      // Question-first sign-up (who it's for -> today's question -> name and
      // city) is switched off for now: nobody finished it on Nov 23. New rooms
      // go back to name and city first; "who it's for" is asked with the
      // invite. Set QUESTION_FIRST = true to bring it back.
      if (QUESTION_FIRST && !mine && soloRegistration && state.origin !== "friend" && fq.step !== "details") { app.appendChild(firstQuestionFlow()); return; }
      if (!mine || !mine.confirmed) { app.appendChild(registrationFlow()); return; }

      var other = state.people && state.people[otherKey];
      var otherConfirmedYet = !!(other && other.confirmed);

      // One-time "want a daily reminder?" dialog — shown as soon as YOUR OWN
      // registration is confirmed, which for whoever registers first is
      // before they've even sent their partner's invite (not after, like it
      // used to be — that left them no way to turn push on until their
      // partner had already joined, so the "your partner joined!" push
      // below had nobody to send to). pushPromptDialog() is told whether the
      // partner's already in yet so it can say the right thing either way.
      // isPushPromptDismissed() is set the first time this is answered,
      // either way, so it never shows again to THIS person; the persistent
      // pushToggleRow link further down stays as the ongoing way back in.
      // Whoever starts the room is asked only after their invite is out (Mark, Dec 8):
      // asking first added a step before the invite and promised news of an
      // invite that didn't exist yet. Matched ("friend") rooms still ask right away.
      var pushAskNow = otherConfirmedYet || inviteWasShared() || state.origin === "friend";
      if (pushAskNow && pushSupported() && pushState === "off" && !pushCarrying && !isPushPromptDismissed() && !friendFirstPending() && !inviteRevealDay) {
        app.appendChild(pushPromptDialog(!otherConfirmedYet)); return;
      }

      if (!otherConfirmedYet) { renderSoloHome(app, otherKey); { var spSolo = sharePanel(); if (spSolo) app.appendChild(spSolo); } return; }
      if (soloFeedKey) { soloFeedKey = ""; loadWeather(); loadNews(); loadHolidays(); loadMusic(); loadThemeSong(); loadMovies(); }
    }

    if (showDeleteConfirm) { app.appendChild(deleteConfirmScreen()); return; }
    if (settingsOpen) { app.appendChild(settingsSheet()); return; }
    if (viciniForm) { app.appendChild(viciniFormCard()); return; }

    addPart(app, "header", header);
    addPart(app, "matchWelcome", matchWelcomeCard);
    addPart(app, "notice", noticeCard);
    addPart(app, "depthNote", depthNoteCard);
    if (activeTab !== "local") addPart(app, "albaPill", albaPillCard);
    // Traveling button sits right under the clock/timezone block at the
    // very top of the page. The "enable notifications" link used to sit
    // right under it too — moved to the bottom of the page, under the
    // voice-recording box, per feedback (see its new call site below).
    addPart(app, "travel", travelBlock);
    addPart(app, "status", statusRow);
    addPart(app, "crowns", crownRow);
    if (activeTab === "today") addPart(app, "viciniLink", viciniLink);
    // SANDBOX EXPERIMENT: the weather badge + blurb now sit here (where the
    // "next question" countdown used to be), right under the status row.
    addPart(app, "weather", weatherWidgetBlock);
    addPart(app, "tabs", tabBar);
    // The fun local-news line, the music/movies chart lines, and the shared
    // photo card live on their own "Local Feel" tab now (per feedback — the
    // Today tab was getting cluttered), with nothing else alongside them.
    // Today and Puzzle stay focused on the question/journal and the puzzle
    // itself, respectively.
    if (activeTab === "puzzle" && friendLimited()) activeTab = "today";
    if (activeTab === "local") {
      addPart(app, "vicini", viciniCard);
      addPart(app, "viciniCode", viciniCodeCard);
      addPart(app, "themesong", themeSongBlock);
      addPart(app, "news", newsLineBlock);
      addPart(app, "music", musicLineBlock);
      addPart(app, "movies", moviesLineBlock);
      addPart(app, "photo", photoCardBlock);
      addPart(app, "links", linkCardBlock);
    } else if (activeTab === "never") {
      addPart(app, "nhie", nhieSection);
    } else {
      addPart(app, "countdown", function () { return h("p", { class: "cdt", id: "cd-note", text: countdownText() }); });
      if (activeTab === "puzzle") {
        addPart(app, "puzzleFlash", puzzleFlashBanner);
        addPart(app, "puzzle", puzzleSection);
      } else {
        addPart(app, "voiceNew", voiceNewBanner);
        addPart(app, "holiday", holidayCard);
        // Milestone celebration sits right above today's question, where
        // people already are when they finish answering (Mark, Nov 28).
        addPart(app, "celebrate", celebrateBanner);
        addPart(app, "friendAsk", friendAskCard);
        addPart(app, "question", questionCard);
        addPart(app, "depthToday", depthTodayRow);
        addPart(app, "viciniJoin", viciniJoinCard);
        addPart(app, "friendStreakInvite", friendStreakInviteCard);
        // Streak right under today's answers (the reward for answering),
        // then tomorrow's vote as the next step (Mark, Nov 28).
        addPart(app, "streak", streakCard);
        addPart(app, "voiceNudge", voiceNudgeBlock);
        addPart(app, "qvote", questionVoteCard);
        addPart(app, "journal", journalSection);
      }
      // Moved below the Today/Puzzle content (and "Look back at past days" on
      // the Today tab specifically) per feedback — used to sit right under
      // the status row at the very top of the page. Shown on the Today tab
      // only — on the Puzzle and Local Feel tabs it read as unrelated
      // clutter (it's an account-level voice setting, not tied to either).
      // Your voice stays on the Today page (Mark: a feature to spotlight,
      // not a setting).
      if (activeTab === "today" && !voiceNudgeWanted()) {
        addPart(app, "voice", voiceRecorderBlock);
      }
    }
    // The "enable notifications" link — now sits here, under the
    // voice-recording box, instead of up under the traveling button (see
    // that call site above). Only renders while notifications are actually
    // off (pushToggleRow() returns null once they're on).
    if (activeTab === "today") addPart(app, "friendInvite", friendInviteLine);
    // Report / Leave for Make a friend rooms: at the bottom, not above the
    // question (Mark, Nov 26).
    addPart(app, "friendBanner", friendBanner);
    addPart(app, "switchRow", switchRow);
    addPart(app, "sharePanel", sharePanel);
    addPart(app, "inviteReveal", inviteRevealCard);
    if (!online) app.appendChild(h("p", { class: "offline-note", text: t("Having trouble syncing — check your connection.") }));
    var appOffer = appOfferCard();
    if (appOffer) app.appendChild(appOffer);
  }

  // Someone who joined from an invite in the browser is asked to get the app right after their first answer: the
  // reason is real by then (the app is what tells them when the other person answers). The app opens straight into
  // this room as them: the room is held for this network for 48 hours, and the link is also copied as a backup.
  var appOfferOpen = false;
  function appOfferKey() { return "nearuneAppOffer:" + (ROOM || "main"); }
  function maybeOfferApp() {
    if (IN_NATIVE_APP || !ROOM || !viewerKey) return;
    try {
      if (!localStorage.getItem("nearuneJoinedWeb:" + ROOM) || localStorage.getItem(appOfferKey())) return;
      localStorage.setItem(appOfferKey(), String(Date.now()));
    } catch (e) { return; }
    appOfferOpen = true;
    nrTrack("app_offer_shown");
    setTimeout(renderApp, 600);
  }
  function appOfferCard() {
    if (!appOfferOpen || IN_NATIVE_APP || !state || !viewerKey) return null;
    var other = viewerKey === "mark" ? "nikita" : "mark";
    var op = state.people && state.people[other];
    var oName = op && op.name ? String(op.name).split(" ")[0] : t("they");
    var today = dateKey(new Date());
    var theyAnswered = !!(state.answers && state.answers[today] && state.answers[today][other] && state.answers[today][other].text);
    var ua = navigator.userAgent || "";
    var android = /Android/i.test(ua);
    var ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var appleUrl = inviteStoreUrl() || "https://apps.apple.com/app/id6815887440";
    var playUrl = "https://play.google.com/store/apps/details?id=com.nearune.app";
    var dest = "/r/" + ROOM + "/?viewer=" + viewerKey;
    function go(url) {
      nrTrack("app_offer_store");
      try { navigator.clipboard && navigator.clipboard.writeText(location.origin + dest).catch(function () {}); } catch (e) {}
      var done = false;
      var leave = function () { if (done) return; done = true; location.href = url; };
      try {
        fetch("/api/deferred-invite", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ dest: dest }) })
          .then(leave, leave);
      } catch (e) { leave(); }
      setTimeout(leave, 1500);
    }
    var kids = [
      h("div", { style: "font-size:2.4rem;line-height:1;margin-bottom:8px;", text: "\uD83D\uDD14" }),
      h("h2", { text: t("Get the Nearune app") }),
      h("p", { text: theyAnswered
        ? tTemplate("So you'll know when tomorrow's question is up, and the moment {name} answers it.", { name: oName })
        : tTemplate("So you'll know the moment {name} answers today's question.", { name: oName }) }),
      h("p", { class: "puzzle-guess-note", text: t("It opens right into this room. Your answers come with you.") })
    ];
    var stores = ios ? [["the App Store", appleUrl]] : android ? [["Google Play", playUrl]] : [["the App Store", appleUrl], ["Google Play", playUrl]];
    stores.forEach(function (s) {
      var b = h("button", { type: "button", class: "puzzle-upload-btn reg-cta", text: tTemplate("Get it on {store}", { store: s[0] }) });
      b.style.cssText = "width:100%;margin-top:10px;";
      b.addEventListener("click", function () { go(s[1]); });
      kids.push(b);
    });
    var nn = h("button", { class: "switch-link", type: "button", text: t("Not now") });
    nn.style.cssText = "display:block;margin:14px auto 0;font-size:0.9rem;";
    nn.addEventListener("click", function () { appOfferOpen = false; renderApp(); });
    kids.push(nn);
    return h("div", { class: "picker-overlay", style: "z-index:52;" }, [h("div", { class: "picker-card" }, kids)]);
  }

  // In a Make a friend room: a reminder that they can also start a room with someone they already know. It opens Home,
  // which makes the new room and goes straight to its invite.
  // After a few good days in a Make a friend room (Mark, Dec 2): most people
  // try Nearune with a stranger first, and only once they know what it's
  // like are they ready to invite someone they know. Shown right after they
  // answer, from their 4th answered day (day 3 has "Become friends?"); "Not now" hides it for a week,
  // and it shows at most twice per room.
  function friendStreakKey() { return "nearuneStreakInvite:" + (ROOM || "main"); }
  function friendStreakSeen() { try { return JSON.parse(localStorage.getItem(friendStreakKey()) || "{}"); } catch (e) { return {}; } }
  function myAnsweredDays() {
    var a = (state && state.answers) || {}, n = 0;
    Object.keys(a).forEach(function (d) { var x = a[d]; if (x && x[viewerKey] && x[viewerKey].text) n++; });
    return n;
  }
  function friendStreakWanted() {
    if (!state || state.origin !== "friend" || state.friendWaiting || state.closed || !viewerKey || !isConfirmedKey(viewerKey)) return false;
    var other = state.people && state.people[otherKeyOf(viewerKey)];
    if (!other || !other.confirmed) return false;
    if (myAnsweredDays() < 4) return false; // day 3 already asks "Become friends?"
    var today = state.answers && state.answers[dateKey(new Date())];
    if (!(today && today[viewerKey] && today[viewerKey].text)) return false; // right after answering
    var seen = friendStreakSeen();
    if ((seen.n || 0) >= 2) return false;
    if (seen.until && Date.now() < seen.until) return false;
    return true;
  }
  function friendStreakInviteCard() {
    if (!friendStreakWanted()) return null;
    funnelPing("friend_streak_invite_shown");
    var name = personName(otherKeyOf(viewerKey));
    var card = h("div", { class: "card", style: "border:2px solid var(--accent);" }, [
      h("p", { class: "reg-title", style: "margin-top:0;", text: t("Who would you love to do this with every day?") }),
      h("p", { class: "reg-sub", text: tTemplate("You've answered {n} days with {name}. Start a room with someone you know too. Your room with {name} stays just as it is.", { n: String(myAnsweredDays()), name: name }) })
    ]);
    var go = h("a", { class: "puzzle-upload-btn reg-cta", href: "/home?invite=1&from=streak", text: "\uD83D\uDC8C " + t("Start a room with them") });
    go.style.cssText = "display:block;box-sizing:border-box;width:100%;text-align:center;text-decoration:none;margin-top:12px;";
    go.addEventListener("click", function () { nrTrack("friend_streak_invite"); funnelPing("friend_streak_invite_tap"); var s0 = friendStreakSeen(); s0.n = 2; try { localStorage.setItem(friendStreakKey(), JSON.stringify(s0)); } catch (e) {} });
    var nn = h("button", { class: "switch-link", type: "button", text: t("Not now") });
    nn.style.cssText = "display:block;margin:10px auto 0;font-size:0.9rem;";
    nn.addEventListener("click", function () { var s1 = friendStreakSeen(); s1.n = (s1.n || 0) + 1; s1.until = Date.now() + 7 * 86400000; try { localStorage.setItem(friendStreakKey(), JSON.stringify(s1)); } catch (e) {} renderApp(); });
    card.appendChild(go); card.appendChild(nn);
    return card;
  }
  function friendInviteLine() {
    if (!state || state.origin !== "friend" || !viewerKey || !isConfirmedKey(viewerKey)) return null;
    if (friendStreakWanted()) return null; // the card above says it
    var a = h("a", { class: "switch-link", href: "/home?invite=1&from=line", text: "\uD83D\uDC8C " + t("Have someone in mind too? Start a room with them") + " \u2192" });
    a.style.cssText = "display:block;text-align:center;margin:14px auto 4px;font-size:0.95rem;font-weight:700;";
    a.addEventListener("click", function () { nrTrack("friend_room_invite"); });
    return a;
  }

  // Make a friend: until you've answered once in this room, a card right under the clocks says who you're matched
  // with and takes you straight to today's question (people were landing in a busy room and never finding it).
  // Make a friend rooms: until the viewer has answered once, the match card
  // carries today's question and the answer box itself (Mark, Dec 1: 24 of 49
  // matched rooms never got an answer; the old "Answer now" button sat far
  // above the question, with Traveling and other links in between).
  // ---- One new friend at a time (Mark, Dec 6) ----
  // Make a friend waits until someone has answered in their newest Make a
  // friend room. The room says so plainly while they haven't answered yet.
  var oneFriendArrived = /[?&]onefriend=1/.test(location.search);
  function oneFriendText() {
    if (!friendFirstPending()) return "";
    return t("Answer here, and then you can make another friend whenever you like.");
  }
  function friendFirstPending() {
    if (!state || state.origin !== "friend" || state.friendWaiting || state.closed || !viewerKey) return false;
    var other = state.people && state.people[otherKeyOf(viewerKey)];
    if (!other || !other.confirmed) return false;
    var answers = state.answers || {};
    return !Object.keys(answers).some(function (k) { var a = answers[k]; return !!(a && a[viewerKey] && a[viewerKey].text); });
  }
  function matchWelcomeCard() {
    if (!friendFirstPending()) return null;
    var otherKey = otherKeyOf(viewerKey);
    var other = state.people[otherKey];
    var name = personName(otherKey);
    var title = other.location ? tTemplate("You're matched with {name} from {city}!", { name: name, city: other.location }) : tTemplate("You're matched with {name}!", { name: name });
    var wrap = h("div", { class: "card match-first", style: "border:2px solid var(--accent);" }, [
      h("p", { class: "reg-sub", style: "margin:0 0 4px;font-weight:700;", text: title })
    ]);
    var ofl = oneFriendText();
    if (ofl) wrap.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:0 0 8px;" + (oneFriendArrived ? "font-weight:700;" : ""), text: ofl }));
    var qc = questionCard(true);
    if (qc) { qc.style.margin = "0"; qc.style.padding = "0"; qc.style.border = "0"; qc.style.boxShadow = "none"; qc.style.background = "transparent"; wrap.appendChild(qc); }
    // The usual "turn on notifications" question waits until after the first
    // answer here, so someone who leaves without answering could never be
    // reached. Offer it in the card instead, without getting in the way.
    if (pushSupported() && pushState !== "on") {
      var nb = h("button", { class: "puzzle-upload-btn", type: "button", text: pushState === "busy" ? t("Working…") : tTemplate("Let me know when {name} answers", { name: name }) });
      nb.style.marginTop = "10px";
      nb.disabled = pushState === "busy";
      nb.addEventListener("click", function () { nrTrack("notif_asked"); dismissPushPrompt(); enablePush(); });
      wrap.appendChild(nb);
      if (pushError) wrap.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:6px 0 0;", text: pushError }));
    }
    return wrap;
  }

  // A one-time note from Nearune (state.notice), shown at the top until this phone taps OK.
  function noticeCard() {
    var n = state && state.notice;
    if (!n || !n.id || !viewerKey) return null;
    var key = "nearuneNotice:" + (ROOM || "main") + ":" + n.id;
    try { if (localStorage.getItem(key)) return null; } catch (e) {}
    var ok = h("button", { class: "puzzle-upload-btn", type: "button", text: t("OK") });
    ok.style.marginTop = "10px";
    ok.addEventListener("click", function () { try { localStorage.setItem(key, "1"); } catch (e) {} renderApp(); });
    var kids = [
      h("p", { class: "question", style: "margin:0 0 6px;", text: t(n.title || "") }),
      h("p", { class: "reg-sub", style: "margin:0;", text: t(n.body || "") })
    ];
    // Invite alerts ask them to send the invite again (Dec 12): the note says so, so
    // it gets the button too, while the room is still waiting on its second person.
    var other = viewerKey === "mark" ? "nikita" : "mark";
    if (/^alert-(invite|resend)/.test(String(n.id)) && state.origin !== "friend" && isConfirmedKey(viewerKey) && !(state.people && state.people[other] && state.people[other].confirmed)) {
      var go = h("button", { class: "puzzle-upload-btn reg-cta", type: "button", text: "📨 " + t("Send my invite") });
      go.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:10px;";
      go.addEventListener("click", function () { try { localStorage.setItem(key, "1"); } catch (e) {} resendOpen = true; resendDone = ""; renderApp(); });
      kids.push(go);
      ok.className = "switch-link"; ok.textContent = t("Not now"); ok.style.cssText = "display:block;margin:10px auto 0;font-size:0.9rem;";
    }
    kids.push(ok);
    return h("div", { class: "card", style: "border:2px solid var(--accent);" }, kids);
  }

  // A registered person shows their real name ("I'm Dan"). The legacy room
  // (no ROOM id) keeps real placeholder names too, so it can always say
  // "I'm Mark"/"I'm Nikita" even before anyone's gone through registration.
  // Any other room's not-yet-registered slot can't say "I'm Person B" in
  // the first person, so it offers to register instead.
  function pickerButtonLabel(key) {
    var p = state.people && state.people[key];
    if (p && p.name) return "I'm " + p.name;
    if (!ROOM) return "I'm " + PEOPLE[key].name;
    return t("I haven't registered yet");
  }
  function pickerOverlay() {
    return h("div", { class: "picker-overlay" }, [
      h("div", { class: "picker-card" }, [
        h("h2", { text: "Who's here?" }),
        h("p", { text: "So Nearune knows whose answer is whose." }),
        h("div", { class: "picker-choices" }, [
          h("button", { class: "picker-btn", onclick: function () { chooseViewer("mark"); } }, [document.createTextNode(pickerButtonLabel("mark"))]),
          h("button", { class: "picker-btn", onclick: function () { chooseViewer("nikita"); } }, [document.createTextNode(pickerButtonLabel("nikita"))])
        ])
      ])
    ]);
  }
  // Sets your ACTUAL identity for this device — everything you do (answer,
  // edit your status, comment, guess the puzzle) posts as this from here
  // on. Only called from the "who's here?" picker (first use) and the
  // explicit "Not {name}? Switch" link — never from a status-chip tap, see
  // previewAsPartner below, so nothing short of deliberately re-picking
  // who you are can change who you answer as.
  function chooseViewer(key) {
    viewerKey = key;
    previewKey = null;
    weatherExpanded = false;
    try { localStorage.setItem(VIEWER_LS_KEY, key); } catch (e) {}
    if (ROOM) { try { localStorage.setItem(MY_ROOM_LS_KEY, ROOM); } catch (e) {} }
    applyWeatherSky(); // instant, from whatever weather data is already loaded
    renderApp();
    loadWeather(); // refreshes it too — wasn't known yet during initialLoad's call, now it is
    loadNews();
    loadHolidays();
    loadMusic();
    loadThemeSong();
    loadMovies();
  }

  // Toggles PREVIEWING your partner's weather/background (see
  // effectiveViewKey below) without touching viewerKey — tapping their
  // status chip again, or your own, clears it. Purely cosmetic: it never
  // changes who you answer, comment, or edit your status as.
  // Picks WHOSE world (weather, Local Feel, quirky story, charts) the main
  // screen shows: tap your own chip/clock for your own world, or your
  // partner's for theirs (the default). previewKey holds your own key only
  // while your own world is selected; null means your partner's.
  function previewAsPartner(key) {
    previewKey = key === viewerKey ? (previewKey === viewerKey ? null : viewerKey) : null;
    weatherExpanded = false;
    musicExpanded = false;
    moviesExpanded = false;
    photoExpanded = false;
    applyWeatherSky();
    renderApp();
  }

  // Whose weather/background is being shown right now — the previewed
  // partner if you tapped their status chip (see previewAsPartner), your
  // own otherwise. Deliberately separate from viewerKey (your real,
  // device-pinned identity, set only by chooseViewer): this is cosmetic
  // only, so previewing a partner's screen can never make you answer,
  // comment, or edit a status as them.
  function effectiveViewKey() { return previewKey || viewerKey; }
  // True while YOU are registered but your invited partner hasn't joined yet
  // (never in the legacy room). The main screen then shows YOUR own weather
  // and Local Feel, and your partner's slot reads "Pending".
  function isConfirmedKey(key) {
    var p = state.people && state.people[key];
    return !!(p && p.confirmed);
  }
  function soloMode() {
    return !!(ROOM && viewerKey && state.people && state.people[viewerKey] && !isConfirmedKey(otherKeyOf(viewerKey)));
  }
  // Whose world (weather / local story / charts) the main screen shows: your
  // own while solo, otherwise your partner's (or the previewed person's partner).
  function worldKey() { return soloMode() ? viewerKey : (previewKey || otherKeyOf(viewerKey)); }
  function worldLabel(key) {
    if (soloMode()) return t("you");
    return personName(key) + (personIsTraveling(key) ? " (traveling)" : "");
  }
  // The weather that SHOULD be tinting the background right now: whoever's
  // screen is effectively being shown, this is the weather at THEIR
  // partner's location — same rule the real app always applies, just
  // possibly applied to the previewed person instead of you.
  function currentSkyWeather() {
    var key = effectiveViewKey();
    if (!key) return null;
    return weatherByPerson[worldKey()] || null;
  }
  // SANDBOX EXPERIMENT: same "other person's" rule as currentSkyWeather(),
  // for the top local news line instead of the weather badge.
  function currentPartnerNews() {
    var key = effectiveViewKey();
    if (!key) return null;
    return newsByPerson[worldKey()] || null;
  }
  // SANDBOX EXPERIMENT: a single muted line — "Quirky story near <name>:
  // ..." — sitting between the Today/Puzzle content and the "next
  // question" countdown. A real story (see localnews.ts), so it links out
  // to the actual article — that's the point, so you can both open and
  // read/laugh over the same real thing. Returns null when there's no
  // on-theme story for today (see localnews.ts — it skips the line rather
  // than showing something that isn't actually quirky).
  function newsLineBlock() {
    var story = currentPartnerNews();
    if (!story || !story.headline) return null;
    var shownName = worldLabel(worldKey());
    var line = h("p", { class: "news-line" });
    // A story from a nearby town says which one ("from Dayton").
    line.appendChild(document.createTextNode(story.near
      ? tTemplate("🤪 Quirky story near {name}, from {town}: ", { name: shownName, town: String(story.near).split(",")[0] })
      : tTemplate("🤪 Quirky story near {name}: ", { name: shownName })));
    line.appendChild(
      h("a", { class: "news-link", href: story.url || "#", target: "_blank", rel: "noopener noreferrer", text: story.headline })
    );
    if (story.source) line.appendChild(document.createTextNode(" (" + story.source + ")"));
    // Headlines come from English-language news; show the reader's own
    // language underneath, same as exchanged answers do.
    var ul = otherUiLang();
    return h("div", {}, [line, translateBlock(story.headline, ul || "en", "en", soloMode() ? null : otherKeyOf(viewerKey))]);
  }
  // SANDBOX EXPERIMENT: same "other person's" rule as currentPartnerNews(),
  // for the top-songs/top-movies charts.
  function currentPartnerMusic() {
    var key = effectiveViewKey();
    if (!key) return null;
    return musicByPerson[worldKey()] || null;
  }
  function currentPartnerMovies() {
    var key = effectiveViewKey();
    if (!key) return null;
    return moviesByPerson[worldKey()] || null;
  }
  // Renders the ranked top-5 list for either chart — shared by
  // musicLineBlock/moviesLineBlock's "Show top 5" expansion. labelFor
  // formats each entry's line (song: "title — artist", movie: just title).
  function chartExpandList(chart, labelFor, kind) {
    var list = h("ul", { class: "chart-list" });
    for (var i = 0; i < chart.length; i++) {
      var entry = chart[i];
      var li = h("li");
      li.appendChild(h("span", { class: "chart-rank", text: String(entry.rank) + "." }));
      li.appendChild(h("span", { class: "chart-title", text: labelFor(entry) }));
      if (entry.previewUrl) {
        var btn = chartPlayButton(entry.previewUrl, (kind === "video" ? "Watch " : "Play ") + labelFor(entry), kind);
        if (btn) li.appendChild(btn);
      }
      list.appendChild(li);
    }
    return list;
  }
  // The song/movie titles link to a plain YouTube search, NOT Apple's own
  // page (that opens Apple Music / Apple TV, which needs an Apple ID setup
  // and has caused trouble for people without one).
  // SANDBOX EXPERIMENT: collapsed line — "🎵 Popular near <name>: <title> —
  // <artist>" with a play button for the #1 song's 30s preview, plus a
  // "Show top 5"/"Show less" toggle that expands into the full chart (see
  // chartExpandList). Same "peek into their world" idea as the weather
  // badge and news line. Returns null when there's no chart data yet for
  // the partner's location.
  // Song for today: the song Alba picked for the other person's morning
  // (yours, when you're on your own) — same "peek into their world" idea as
  // the weather and charts. Album art pinches to zoom like every photo here;
  // the reason shows in the reader's language too, like answers do.
  // Alba is on both stores: send phones straight to theirs, computers to Alba's site.
  function albaStoreLink() {
    var ua = navigator.userAgent || "";
    if (/android/i.test(ua)) return "https://play.google.com/store/apps/details?id=ai.nearune.alba";
    if (/iphone|ipad|ipod/i.test(ua)) return "https://apps.apple.com/app/id6843095706";
    return "https://alba.nearune.ai";
  }
  // "New: Alba" pill (Mark, Dec 10): under the clocks, in the same look as
  // the Alba ad tag. Tapping it goes straight to the song for today on the
  // Local Feel tab (where the Alba link is); with no song in the room yet it
  // opens Alba (App Store, Google Play, or its site on a computer). A red NEW
  // on the Local Feel tab points there too. It stays: no close button (Mark,
  // Dec 10), so it is always the way to Alba from a room.
  function albaNewBadge() {
    if (!viewerKey) return false;
    try { return !localStorage.getItem("nearuneAlbaTabSeen"); } catch (e) { return false; }
  }
  var ALBA_PILL_ICON = '<svg width="32" height="32" viewBox="0 0 120 120" fill="none" aria-hidden="true"><path d="M26 72 V62 a34 34 0 0 1 68 0 V72" stroke="#131A3B" stroke-width="8" stroke-linecap="round"/><rect x="18" y="64" width="16" height="28" rx="7" fill="#131A3B"/><rect x="86" y="64" width="16" height="28" rx="7" fill="#131A3B"/><path d="M44 94 a16 16 0 0 1 32 0 Z" fill="#131A3B"/><path d="M38 94 H82" stroke="#131A3B" stroke-width="5" stroke-linecap="round"/><path d="M60 68 V73 M47 74 L50 78 M73 74 L70 78" stroke="#131A3B" stroke-width="5" stroke-linecap="round"/></svg>';
  function albaPillCard() {
    if (!viewerKey) return null;
    function done(step) { try { localStorage.setItem("nearuneAlbaTabSeen", "1"); } catch (e) {} funnelPing(step); }
    var wk = worldKey();
    var hasSong = !!(themeSongs && wk && themeSongs[wk] && themeSongs[wk].title);
    if (!hasSong && albaHiddenHere()) return null; // it would open the App Store, where Alba isn't yet
    var open = h("a", { class: "alba-pill", href: hasSong ? "#" : albaStoreLink(), "aria-label": "Alba by Nearune. " + t("Your daily theme song") });
    if (!hasSong) { open.setAttribute("target", "_blank"); open.setAttribute("rel", "noopener noreferrer"); }
    open.addEventListener("click", function (e) {
      done("alba_pill_tap");
      if (!hasSong) { setTimeout(renderApp, 0); return; }
      e.preventDefault();
      setActiveTab("local");
      setTimeout(function () {
        var card = document.querySelector(".theme-song");
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    });
    open.appendChild(h("span", { class: "alba-pill-left" }, [
      h("span", { class: "alba-pill-name", text: "Alba" }),
      h("span", { class: "alba-pill-icon", html: ALBA_PILL_ICON }),
    ]));
    open.appendChild(h("span", { class: "alba-pill-text" }, [
      h("span", { class: "alba-pill-new", text: t("NEW") + " \u2014" }),
      h("span", { class: "alba-pill-by", text: "by Nearune" }),
      h("span", { class: "alba-pill-sub", text: t("Your daily theme song") }),
    ]));
    funnelPing("alba_pill_shown");
    return h("div", { class: "alba-pill-wrap" }, [open]);
  }
  function themeSongBlock() {
    var key = worldKey();
    var s = themeSongs && key ? themeSongs[key] : null;
    if (!s || !s.title) return null;
    var shownName = worldLabel(key);
    var wrap = h("div", { class: "theme-song" });
    var row = h("div", { class: "theme-song-row" });
    if (s.artworkUrl) row.appendChild(h("img", { class: "theme-song-art zoomable", src: s.artworkUrl, alt: s.title, loading: "lazy" }));
    var col = h("div", { class: "theme-song-text" });
    var label = h("p", { class: "theme-song-label", text: soloMode() ? t("🎧 Your song for today") : tTemplate("🎧 {name}'s song for today", { name: shownName }) });
    // Sent by their own Alba app, so picked with their day (Mark, Dec 10).
    if (s.fromAlba) label.appendChild(h("span", { class: "theme-song-tag", text: t("Picked in Alba") }));
    col.appendChild(label);
    var line = h("p", { class: "music-line theme-song-line" });
    line.appendChild(
      h("a", { class: "music-link", href: "https://www.youtube.com/results?search_query=" + encodeURIComponent(s.artist + " - " + s.title + " official audio"), target: "_blank", rel: "noopener noreferrer", text: s.title + " — " + s.artist })
    );
    var playBtn = chartPlayButton(s.previewUrl, "Play " + s.title, "audio");
    if (playBtn) { line.appendChild(document.createTextNode(" ")); line.appendChild(playBtn); }
    col.appendChild(line);
    row.appendChild(col);
    wrap.appendChild(row);
    if (s.reason) {
      wrap.appendChild(h("p", { class: "theme-song-reason", text: s.reason }));
      // Like the quirky story (Mark, Dec 10): the line in the viewer's language, then the other
      // person's language underneath, with 🔊 in the song owner's voice in both languages.
      var lineLang = s.lang || langCodeFor(key);
      var mineLang = langCodeFor(viewerKey);
      var secondLang = soloMode() ? mineLang : (lineLang === mineLang ? langCodeFor(otherKeyOf(viewerKey)) : mineLang);
      wrap.appendChild(translateBlock(s.reason, secondLang, lineLang, soloMode() ? null : key));
    }
    wrap.appendChild(albaConnectBlock(key, s));
    return wrap;
  }
  // Under the song: for the person viewing, either "your song comes from your
  // Alba app" (linked) or the offer of a more personal song, with a code and an
  // "Open Alba" button to connect (Mark, Dec 10). See albalink.ts.
  var albaCode = null, albaCodeOpen = false, albaCodeLoading = false, albaLinkOn = false, albaIosLive = false;
  // Alba isn't in the App Store yet (Mark, Dec 10): on iPhone, no Get Alba until ALBA_IOS_LIVE=on.
  function albaHiddenHere() { return /iphone|ipad|ipod/i.test(navigator.userAgent || "") && !albaIosLive; }
  var ALBA_CONNECT_BASE = "https://alba.nearune.ai/c/";
  function albaButton(label, href) {
    var a = h("a", { class: "alba-btn", href: href || "#" });
    if (href && !/^alba:/.test(href)) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); }
    a.appendChild(h("span", { class: "alba-btn-icon", html: ALBA_PILL_ICON }));
    a.appendChild(h("span", { text: label }));
    return a;
  }
  function albaConnectBlock(songKey, song) {
    var box = h("div", { class: "theme-song-alba" });
    if (!viewerKey) return box;
    var linked = !!(state && state.albaLinked && state.albaLinked[viewerKey]);
    // Whether the person whose song this is has connected Alba (Mark, Dec 10).
    if (songKey && songKey !== viewerKey && !soloMode()) {
      var theyLinked = !!(state && state.albaLinked && state.albaLinked[songKey]);
      var nm = personName(songKey);
      if (theyLinked || (albaLinkOn && !albaHiddenHere())) {
        box.appendChild(h("p", { class: "alba-partner", text: theyLinked
          ? (song && song.fromAlba
              ? tTemplate("{name} has Alba connected, so this song was picked from {name}'s own day.", { name: nm })
              : tTemplate("{name} has Alba connected. Until {name}'s Alba song comes in today, this one is picked from the weather and place.", { name: nm }))
          : tTemplate("{name} hasn't connected Alba, so this song is picked from the weather and place.", { name: nm }) }));
      }
    }
    // iPhone before Alba is in the App Store (ALBA_IOS_LIVE off): no offer, no Get Alba.
    if (!linked && albaHiddenHere()) return box;
    // Before Alba 1.3.0 is in the stores (ALBA_LINK off): only the offer and Get Alba.
    if (!albaLinkOn && !linked) {
      box.appendChild(h("p", { class: "alba-more", text: t("Want a more personal song? Alba can pick yours from your sleep, stress, calendar and music taste.") }));
      box.appendChild(h("div", { class: "alba-links" }, [albaButton(t("Get Alba"), albaStoreLink())]));
      return box;
    }
    if (linked) {
      box.appendChild(document.createTextNode(t("Your own song comes from your Alba app.") + " "));
      var off = h("a", { href: "#", text: t("Disconnect") });
      off.addEventListener("click", function (e) {
        e.preventDefault();
        if (!window.confirm(t("Disconnect Alba? From tomorrow, Nearune picks your song from your city's weather again."))) return;
        fetch(RP + "/api/alba-unlink", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey }) })
          .then(function () { if (state.albaLinked) state.albaLinked[viewerKey] = false; albaCode = null; albaCodeOpen = false; renderApp(); })
          .catch(function () {});
      });
      box.appendChild(off);
      return box;
    }
    box.appendChild(h("p", { class: "alba-more", text: t("Want a more personal song? Alba can pick yours from your sleep, stress, calendar and music taste.") }));
    // One button (Mark, Dec 10): Alba's connect link opens Alba if it's installed, otherwise the
    // store, and Alba picks the code up on its first open. The code below is only a backup.
    if (!albaCode && !albaCodeLoading) {
      albaCodeLoading = true;
      fetch(RP + "/api/alba-code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey }) })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.code) { albaCode = d.code; renderApp(); } })
        .catch(function () {})
        .then(function () { albaCodeLoading = false; });
    }
    var get = albaButton(t("Get Alba"), albaCode ? ALBA_CONNECT_BASE + encodeURIComponent(albaCode) : albaStoreLink());
    get.addEventListener("click", function () { if (!albaCodeOpen) { albaCodeOpen = true; setTimeout(renderApp, 400); } });
    box.appendChild(h("div", { class: "alba-links" }, [get]));
    if (albaCodeOpen && albaCode) {
      box.appendChild(h("p", { class: "alba-backup", text: tTemplate("Didn't connect? In Alba, go to Settings, tap Connect Nearune and enter {code}.", { code: albaCode }) }));
    }
    return box;
  }
  function musicLineBlock() {
    var chart = currentPartnerMusic();
    if (!chart || !chart.length) return null;
    var shownName = worldLabel(worldKey());
    var top = chart[0];
    var wrap = h("div");
    var line = h("p", { class: "music-line" });
    line.appendChild(document.createTextNode(tTemplate("🎵 Popular near {name}: ", { name: shownName })));
    line.appendChild(
      h("a", { class: "music-link", href: "https://www.youtube.com/results?search_query=" + encodeURIComponent((top.artist ? top.artist + " - " : "") + top.title + " official video") + "&sp=EgIQAQ%3D%3D", target: "_blank", rel: "noopener noreferrer", text: top.title + (top.artist ? " — " + top.artist : "") })
    );
    var playBtn = chartPlayButton(top.previewUrl, "Play " + top.title, "audio");
    if (playBtn) line.appendChild(document.createTextNode(" "));
    if (playBtn) line.appendChild(playBtn);
    wrap.appendChild(line);
    if (chart.length > 1) {
      var toggle = h("button", { class: "chart-expand-btn", type: "button", text: musicExpanded ? t("Show less") : t("Show top 5") });
      toggle.addEventListener("click", function () { musicExpanded = !musicExpanded; renderApp(); });
      var toggleRow = h("p", { style: "text-align:center;margin:2px 0 0;" });
      toggleRow.appendChild(toggle);
      wrap.appendChild(toggleRow);
      if (musicExpanded) {
        wrap.appendChild(chartExpandList(chart, function (e) { return e.title + (e.artist ? " — " + e.artist : ""); }, "audio"));
      }
    }
    return wrap;
  }
  // SANDBOX EXPERIMENT: same idea as musicLineBlock(), for the top-movies
  // chart.
  function moviesLineBlock() {
    var chart = currentPartnerMovies();
    if (!chart || !chart.length) return null;
    var shownName = worldLabel(worldKey());
    var top = chart[0];
    var wrap = h("div");
    var line = h("p", { class: "movie-line" });
    line.appendChild(document.createTextNode(tTemplate("🎬 Popular near {name}: ", { name: shownName })));
    line.appendChild(
      h("a", { class: "movie-link", href: top.previewUrl || ("https://www.youtube.com/results?search_query=" + encodeURIComponent(top.title + " trailer")), target: "_blank", rel: "noopener noreferrer", text: top.title })
    );
    var playBtn = chartPlayButton(top.previewUrl, "Watch trailer for " + top.title, "video");
    if (playBtn) line.appendChild(document.createTextNode(" "));
    if (playBtn) line.appendChild(playBtn);
    wrap.appendChild(line);
    if (chart.length > 1) {
      var toggle = h("button", { class: "chart-expand-btn", type: "button", text: moviesExpanded ? t("Show less") : t("Show top 5") });
      toggle.addEventListener("click", function () { moviesExpanded = !moviesExpanded; renderApp(); });
      var toggleRow = h("p", { style: "text-align:center;margin:2px 0 0;" });
      toggleRow.appendChild(toggle);
      wrap.appendChild(toggleRow);
      if (moviesExpanded) {
        wrap.appendChild(chartExpandList(chart, function (e) { return e.title; }, "video"));
      }
    }
    return wrap;
  }
  // SANDBOX EXPERIMENT: the weather badge (#weather-widget) — built inline
  // as part of renderApp() now (per feedback: moved out of its old fixed
  // upper-left overlay and into the main flow, where the "next question"
  // countdown used to sit), so it only shows on the main app view, not the
  // picker/registration/invite screens. Returns null when there's nothing
  // to show yet (no weather loaded, or viewerKey not known). The blurb and
  // tile sit side by side in a row; tapping the tile expands a full-width
  // detail card below the row with the place name and full condition;
  // tapping again collapses it.
  function weatherWidgetBlock() {
    var w = currentSkyWeather();
    if (!w || !viewerKey) return null;
    var icon = (w.theme && w.theme.icon) || "";
    var shownKey = worldKey();
    var solo = soloMode();
    var shownName = solo ? t("you") : personName(shownKey);
    var shownTraveling = personIsTraveling(shownKey);
    var sky = (w.theme && w.theme.sky) || ["#888", "#666"];
    var wrap = h("div", { id: "weather-widget" });
    var skyOn = skyMode();
    if (skyOn && !weatherExpanded) return null;
    // Which unit leads the big number: based on whoever is actually
    // holding THIS device (viewerKey — their real, device-pinned identity,
    // not previewKey/effectiveViewKey, so peeking at a partner's screen
    // never changes your own units), never on which city's weather is
    // being shown. weatherByPerson[viewerKey] is the weather at the
    // viewer's own effective location (see effectiveLocation in util.ts),
    // so its unit field tells us where the viewer lives, independent of w
    // (whichever city this tile's weather happens to be for). A viewer
    // outside the US sees Celsius only, full stop, no matter which city's
    // weather is on screen. A US-based viewer sees Fahrenheit as the big
    // number with Celsius underneath as the secondary, again no matter
    // which city is shown.
    var viewerWeather = weatherByPerson[viewerKey];
    var viewerIsUS = !!(viewerWeather && viewerWeather.unit === "F");
    var primaryUnit = viewerIsUS ? "F" : "C";
    var primaryTemp = viewerIsUS ? w.tempF : w.tempC;
    var secondaryTemp = w.tempC;
    var secondaryUnit = "C";
    var showSecondary = viewerIsUS && typeof secondaryTemp === "number";
    // Styled like a small native weather widget (colored gradient tile,
    // icon + big temp), not a plain pill button — tap it to expand the
    // detail card below, which sits with its own gap rather than crowding
    // the tile.
    var tile = h(
      "button",
      {
        type: "button",
        class: "weather-widget-tile" + (weatherExpanded ? " weather-widget-open" : ""),
        style: "background: linear-gradient(160deg, " + sky[0] + ", " + sky[1] + ")",
        "aria-expanded": weatherExpanded ? "true" : "false",
        onclick: function (e) {
          e.stopPropagation();
          weatherExpanded = !weatherExpanded;
          renderApp();
        },
      },
      [
        h("span", { class: "weather-widget-tile-icon", html: icon }),
        h(
          "span",
          { class: "weather-widget-tile-temp-wrap" },
          [
            h("span", { class: "weather-widget-tile-temp", text: primaryTemp + "°" + primaryUnit }),
            showSecondary
              ? h("span", { class: "weather-widget-tile-temp-secondary", text: secondaryTemp + "°" + secondaryUnit })
              : null,
            typeof w.humidity === "number"
              ? h("span", { class: "weather-widget-tile-humidity", text: "💧 " + w.humidity + "%" })
              : null,
          ].filter(Boolean)
        ),
        h("span", { class: "weather-widget-tile-label", text: t(w.theme.label) }),
      ]
    );
    // The why-is-the-background-doing-this blurb — next to the tile, always
    // shown once weather's loaded, not just when expanded. The "this is
    // whose sky" part is bolded so it stands out from the whimsical lead-in.
    var blurb = h("p", { class: "sky-line" }, [
      document.createTextNode(
        t("Whether the weather be hot, or whether the weather be cold — we'll be together whatever the weather, whether you like it or not.") + " "
      ),
      h("strong", { text: solo ? t("The sky over your head right now.") : tTemplate("The sky over {name}'s head right now.", { name: (shownTraveling ? "✈️ " : "") + shownName }) }),
    ]);
    if (!skyOn) wrap.appendChild(h("div", { class: "weather-widget-row" }, [blurb, tile]));
    // Apple requires WeatherKit data to carry the Apple Weather mark and a
    // link to its data-source page. The Apple logo character only draws on
    // Apple devices, so everyone else sees the words "Apple Weather".
    if (w.source === "apple" && !skyOn) {
      var appleUa = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || "");
      wrap.appendChild(h("a", {
        class: "weather-attribution",
        href: "https://weatherkit.apple.com/legal-attribution.html",
        target: "_blank",
        rel: "noopener noreferrer",
        text: appleUa ? "\uF8FF Weather" : "Apple Weather",
      }));
    }
    if (weatherExpanded) {
      var detailKids = [
        h("div", { class: "weather-widget-detail-place", text: w.location || "" }),
        h("div", { text: t(w.theme.label) + " · " + (w.isDay ? t("daytime") : t("nighttime")) }),
        h("div", { class: "weather-widget-detail-sub", text: (solo ? t("Your sky right now") : tTemplate("{name}'s sky right now", { name: shownName })) + (shownTraveling ? " — " + t("traveling") : "") }),
      ];
      if (typeof w.humidity === "number") {
        detailKids.splice(2, 0, h("div", { text: t("Humidity") + " " + w.humidity + "%" }));
      }
      if (w.recentHours && w.recentHours.length > 1) {
        var temps = w.recentHours.map(function (p) { return p.temp; });
        var lo = Math.min.apply(null, temps);
        var hi = Math.max.apply(null, temps);
        var span = Math.max(1, hi - lo);
        var milHours = isMilitaryKey(shownKey);
        var bars = w.recentHours.map(function (p) {
          var hourText = milHours ? militaryHourLabel(p.hour) : p.hour;
          var pct = Math.round(((p.temp - lo) / span) * 100);
          // The temperature used to only show as a tap-and-hold tooltip
          // (title attribute), which doesn't work on a phone tap — so the
          // chart looked like bare bars with no visible numbers. Now the
          // actual reading sits above each bar, same way a native weather
          // app's hourly strip does.
          return h("div", { class: "trend-bar-col", title: hourText + ": " + p.temp + "°" + w.unit + (typeof p.humidity === "number" ? ", " + p.humidity + "% humidity" : "") }, [
            h("div", { class: "trend-bar-temp", text: p.temp + "°" }),
            h("div", { class: "trend-bar-fill", style: "height:" + Math.max(pct, 8) + "%" }),
            h("div", { class: "trend-bar-hour", text: milHours ? hourText : p.hour.replace(/\s?[AP]M/i, "") }),
            typeof p.humidity === "number" ? h("div", { class: "trend-bar-hum", text: "💧" + p.humidity + "%" }) : null,
          ].filter(Boolean));
        });
        detailKids.push(h("div", { class: "weather-widget-trend-label", text: tTemplate("Temperature (bars) and humidity (💧), last 6 hours ({who} local time, °{unit})", { who: solo ? t("your") : shownName + "'s", unit: w.unit }) }));
        detailKids.push(h("div", { class: "trend-bars" }, bars));
      }
      wrap.appendChild(h("div", { class: "weather-widget-detail" }, detailKids));
    }
    return wrap;
  }
  function clockBlock(key) {
    var cityText = effectiveClockLocation(key);
    var cityLabel = personIsTraveling(key) ? ("✈️ " + cityText) : cityText;
    var isMe = key === (soloMode() ? viewerKey : (previewKey || otherKeyOf(viewerKey)));
    var block = h("div", { class: "clock-block" + (isMe ? " clock-me" : "") }, [
      h("div", { class: "clock-city", text: cityLabel }),
      h("div", { class: "clock-time", "data-key": key, text: clockFor(effectiveClockTz(key), isMilitaryKey(key)) }),
    ]);
    // Tapping a clock switches the view the same way tapping that person's
    // status chip does (preview only — never changes who you are).
    if (!soloMode() && viewerKey && !inviteParams) {
      block.style.cursor = "pointer";
      block.addEventListener("click", function () { previewAsPartner(key); });
    }
    return block;
  }
  // Stand-in for a partner who hasn't registered yet: "Pending" plus how long
  // ago the invite went out (a placeholder city/time would be misleading).
  function pendingClockBlock(key) {
    var at = state.pendingInviteAt && state.pendingInviteAt[key];
    // a link made but not yet sent (only picking who it's for) isn't an invite yet
    if (at && !inviteWasShared()) at = null;
    var days = at ? Math.floor((Date.now() - Date.parse(at)) / 86400000) : 0;
    var sub = state && state.friendWaiting ? t("Finding your match") : !at ? t("Not invited yet") : days < 1 ? t("Invited today") : days === 1 ? t("Invited 1 day ago") : tTemplate("Invited {n} days ago", { n: String(days) });
    return h("div", { class: "clock-block" }, [
      h("div", { class: "clock-city", text: t("Pending") }),
      h("div", { class: "clock-time", text: "—" }),
      h("div", { class: "puzzle-guess-note", style: "margin: 2px 0 0;", text: sub }),
    ]);
  }
  // The live-sky layout applies once this viewer is signed up and the sky
  // we show (the partner's, or your own while solo) has loaded.
  var skyMoreOpen = false;
  function skyMode() {
    var me = viewerKey && state && state.people && state.people[viewerKey];
    return !!(me && me.confirmed && currentSkyWeather());
  }
  var SKY_ICONS = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    local: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    puzzle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z"/></svg>',
    never: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10l-1 9a4 4 0 0 1-8 0z"/><path d="M12 16v5M8 21h8"/></svg>'
  };
  function shortCity(loc) { return String(loc || "").split(",")[0].trim(); }
  function skyHeader() {
    var w = currentSkyWeather();
    var solo = soloMode();
    var key = worldKey();
    var code = displayCode() || "q7mvx3ke";
    var back = h("a", { class: "sky-pill", href: "/home", html: SKY_ICONS.back + "<span></span>" });
    back.lastChild.textContent = t("Rooms");
    var codePill = h("button", { class: "sky-pill code", type: "button", title: "Tap to copy", text: tTemplate("Room code: {code}", { code: code }) });
    codePill.addEventListener("click", function () {
      try { navigator.clipboard.writeText(code); codePill.textContent = t("Copied!"); setTimeout(function () { codePill.textContent = tTemplate("Room code: {code}", { code: code }); }, 1500); } catch (e) {}
    });
    var more = h("button", { class: "sky-pill round", type: "button", "aria-label": t("More"), "aria-expanded": skyMoreOpen ? "true" : "false", html: SKY_ICONS.more });
    more.addEventListener("click", function () { skyMoreOpen = !skyMoreOpen; renderApp(); });
    var top = h("div", { class: "sky-top" }, [back, h("div", { class: "sky-spacer" }), codePill, more]);
    var city = shortCity(effectiveClockLocation(key)) || (w && w.location) || "";
    var label = solo
      ? tTemplate("Your sky in {city}", { city: city })
      : tTemplate("{name}'s sky in {city}", { name: (personIsTraveling(key) ? "✈️ " : "") + personName(key), city: city });
    var viewerWeather = weatherByPerson[viewerKey];
    var viewerIsUS = !!(viewerWeather && viewerWeather.unit === "F");
    var temp = viewerIsUS ? (w.tempF + "°F · " + w.tempC + "°C") : (w.tempC + "°C");
    var phaseWord = w.phase === "dawn" ? t("Sunrise") : w.phase === "dusk" ? t("Sunset") : "";
    var wx = h("button", { class: "sky-hero-weather", type: "button", "aria-expanded": weatherExpanded ? "true" : "false", html: (w.theme && w.theme.icon) || "" });
    wx.appendChild(document.createTextNode((phaseWord ? phaseWord + " · " : "") + t(w.theme.label) + " · " + temp));
    // Humidity, as on the old weather tile (WeatherKit, or Open-Meteo as backup).
    if (typeof w.humidity === "number") {
      // Spelled out: a drop icon alone reads as "chance of rain".
      wx.appendChild(document.createTextNode(" · " + tTemplate("{n}% humidity", { n: w.humidity })));
    }
    wx.addEventListener("click", function () { weatherExpanded = !weatherExpanded; renderApp(); });
    var hero = h("div", { class: "sky-hero" }, [
      h("div", { class: "sky-hero-label", text: label }),
      h("div", { class: "sky-hero-time clock-time", "data-key": key, text: clockFor(effectiveClockTz(key), isMilitaryKey(key)) }),
      wx,
    ]);
    if (!solo) {
      hero.appendChild(h("div", { class: "sky-hero-you" }, [
        document.createTextNode(t("You") + " · " + shortCity(effectiveClockLocation(viewerKey)) + " "),
        h("span", { class: "clock-time", "data-key": viewerKey, text: clockFor(effectiveClockTz(viewerKey), isMilitaryKey(viewerKey)) }),
      ]));
    } else {
      hero.appendChild(h("div", { class: "sky-hero-you", text: t("Your partner's sky shows here once they join.") }));
    }
    if (w.source === "apple") {
      var appleUa = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || "");
      hero.appendChild(h("a", { class: "sky-credit", href: "https://weatherkit.apple.com/legal-attribution.html", target: "_blank", rel: "noopener noreferrer", text: appleUa ? "\uF8FF Weather" : "Apple Weather" }));
    }
    var kids = [top];
    if (state && state.roomName) kids.push(h("div", { class: "sky-room-name", text: state.roomName }));
    kids.push(hero);
    return h("div", {}, kids);
  }
  function header() {
    if (skyMode()) return skyHeader();
    var wordmark = h("div", { class: "wordmark", html: LOGO_MARK_SVG + "<span>Nearune</span>" });
    var solo = soloMode();
    var markClock = solo && !isConfirmedKey("mark") ? pendingClockBlock("mark") : clockBlock("mark");
    var nikitaClock = solo && !isConfirmedKey("nikita") ? pendingClockBlock("nikita") : clockBlock("nikita");
    var divider = h("div", { class: "clock-divider", html: PLANE_SVG });
    var clocks = h("div", { class: "clocks" }, [markClock, divider, nikitaClock]);
    var code = displayCode() || "q7mvx3ke";
    var roomLine = h("div", { class: "room-code", title: "Tap to copy", text: tTemplate("Room code: {code}", { code: code }) });
    roomLine.addEventListener("click", function () {
      try { navigator.clipboard.writeText(code); roomLine.textContent = t("Copied!"); setTimeout(function () { roomLine.textContent = tTemplate("Room code: {code}", { code: code }); }, 1500); } catch (e) {}
    });
    var titleLine = state && state.roomName ? h("div", { class: "room-code", style: "font-size: 1rem; font-weight: 700; color: var(--ink); margin-bottom: 2px;", text: state.roomName }) : null;
    var back = h("a", { href: "/home", style: "display:inline-block; align-self:flex-start; margin:0 0 6px -4px; padding:10px 12px; font-size:1.05rem; font-weight:800; color:var(--accent); text-decoration:none;", text: "\u2039 " + t("Rooms") });
    return h("div", {}, [back, wordmark, titleLine, roomLine, clocks]);
  }

  // Mic-recording state for the "record your voice" card below — module-
  // level like puzzleBatchItems/puzzleGuessDraft above, since it needs to
  // survive the re-renders that happen every second while a recording is
  // in progress.
  // howtoOpen persists here (not as a DOM attribute read back from the
  // element) because renderApp() rebuilds the whole voice card from scratch
  // on every call, including the ones triggered by the background poll()
  // every 6s — without this, each rebuild recreated a fresh <details> with
  // no "open" attribute, which is exactly why the instructions kept closing
  // on their own mid-read.
  var voiceRecordState = { recording: false, mediaRecorder: null, chunks: [], seconds: 0, timer: null, uploading: false, error: "", howtoOpen: false };

  function stopVoiceRecording(cb) {
    var mr = voiceRecordState.mediaRecorder;
    if (voiceRecordState.timer) { clearInterval(voiceRecordState.timer); voiceRecordState.timer = null; }
    voiceRecordState.recording = false;
    if (mr && mr.state !== "inactive") {
      mr.addEventListener("stop", function once() {
        mr.removeEventListener("stop", once);
        if (mr.stream) mr.stream.getTracks().forEach(function (t) { t.stop(); });
        cb && cb();
      });
      mr.stop();
    } else {
      cb && cb();
    }
  }

  function uploadVoiceSample(key, blobOverride) {
    var blob = blobOverride;
    if (!blob) {
      var mimeType = (voiceRecordState.mediaRecorder && voiceRecordState.mediaRecorder.mimeType) || "audio/webm";
      // Drop codec details ("audio/webm;codecs=opus" -> "audio/webm"): the
      // server only needs the container type.
      blob = new Blob(voiceRecordState.chunks, { type: String(mimeType).split(";")[0] });
    }
    voiceRecordState.chunks = [];
    voiceRecordState.mediaRecorder = null;
    if (!blob.size) {
      voiceRecordState.error = t("That recording came out empty — try again.");
      renderApp();
      return;
    }
    voiceRecordState.uploading = true;
    voiceRecordState.error = "";
    renderApp();
    // Cloning the voice is a slow call out to ElevenLabs (a few seconds) —
    // long enough that the 6s background poll() can round-trip in the
    // middle of it and overwrite the result with pre-upload state right
    // after we apply it. Suppress poll() for the duration plus a buffer for
    // any poll that was already in flight when we finish.
    suppressPollUntil = Date.now() + 20000;
    var reader = new FileReader();
    reader.onload = function () {
      fetch(RP + "/api/voice-sample", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: key, dataUrl: reader.result }),
      })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, status: res.status, body: body || {} }; }); })
        .then(function (result) {
          voiceRecordState.uploading = false;
          if (result.ok && !(result.body && result.body.error)) { nrTrack("voice_recorded"); voiceExpanded = false; }
          if (!result.ok || result.body.error) {
            var verr = result.body && result.body.error;
            voiceRecordState.error = verr === "too_short"
              ? t("That was too short — try recording at least 15-20 seconds.")
              : verr === "rate_limited"
              ? t("That's a lot of recordings for one day — try again tomorrow.")
              : verr === "too_large"
              ? t("That recording is too long — about 30 seconds is plenty.")
              : result.status >= 500
              ? t("Voice saving isn't working on our end right now. Please try again later.")
              : t("Couldn't read that recording — please try again.");
            try { fetch(RP + "/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ part: "voice", msg: "voice-sample failed: " + (verr || "unknown") + " type=" + (blob && blob.type) + " size=" + (blob && blob.size), who: key }) }).catch(function () {}); } catch (e) {}
            suppressPollUntil = 0;
            renderApp();
            return;
          }
          state = result.body;
          online = true;
          suppressPollUntil = Date.now() + 3000;
          renderApp();
        })
        .catch(function () {
          voiceRecordState.uploading = false;
          voiceRecordState.error = t("Upload failed — check your connection and try again.");
          suppressPollUntil = 0;
          renderApp();
        });
    };
    reader.readAsDataURL(blob);
  }

  // The vocalizer (translateBlock's 🔊 buttons) will use whichever cloned
  // voice is on file for each person the moment it exists — this card is
  // just how one gets recorded. Lives right under the status row, visible
  // to the signed-in viewer for their own voice only (never lets one person
  // record a sample "as" the other).
  // Once a voice is saved, the card collapses to one row; "Edit your voice
  // recording" opens the full recorder again.
  var voiceExpanded = false;
  function voiceRecorderBlock() {
    var card = voiceRecorderCard();
    var me = viewerKey && state.people && state.people[viewerKey];
    var busyNow = voiceRecordState && (voiceRecordState.recording || voiceRecordState.uploading || voiceRecordState.error);
    if (!card || !(me && me.hasVoice) || !voiceExpanded || busyNow) return card;
    // Open after a voice is saved: the same toggle above folds it away again.
    var fold = h("div", { class: "voice-fold" });
    var hide = h("button", { type: "button", class: "journal-toggle open", html: '<span class="chevron">\u203A</span><span>' + t("Edit your voice recording") + "</span>" });
    hide.addEventListener("click", function () { voiceExpanded = false; renderApp(); });
    fold.appendChild(hide);
    fold.appendChild(card);
    return fold;
  }
  function voiceRecorderCard() {
    if (!viewerKey) return null;
    var key = viewerKey;
    var person = state.people && state.people[key];
    var hasVoice = !!(person && person.hasVoice);
    var partnerName = personName(otherKeyOf(key));
    var busyNow = voiceRecordState && (voiceRecordState.recording || voiceRecordState.uploading || voiceRecordState.error);
    if (hasVoice && !voiceExpanded && !busyNow) {
      // Collapsed (Mark, Nov 26): "Edit your voice recording" sits above a
      // one-line "Your voice is saved" row; either one opens the recorder.
      var fold = h("div", { class: "voice-fold" });
      var edit = h("button", { type: "button", class: "journal-toggle", html: '<span class="chevron">\u203A</span><span>' + t("Edit your voice recording") + "</span>" });
      var row = h("button", { type: "button", class: "voice-collapsed" });
      row.appendChild(h("span", { class: "vc-left", text: "\uD83C\uDF99\uFE0F " + t("Your voice is saved") + " \u2713" }));
      [edit, row].forEach(function (b) { b.addEventListener("click", function () { voiceExpanded = true; renderApp(); }); });
      fold.appendChild(edit);
      fold.appendChild(row);
      return fold;
    }
    var wrap = h("div", { class: "voice-card" });
    wrap.appendChild(h("div", { class: "voice-card-title", text: tTemplate("Let {name} hear your voice", { name: partnerName }) }));
    wrap.appendChild(h("p", {
      class: "voice-card-desc",
      text: hasVoice
        ? tTemplate("Your voice is saved. Whenever {name} taps 🔊, they hear your words in your own voice.", { name: partnerName })
        : tTemplate("Record about 30 seconds so that when {name} taps 🔊, they hear your words in your own voice instead of a computer's.", { name: partnerName }),
    }));
    if (voiceRecordState.error) {
      wrap.appendChild(h("p", { class: "voice-card-error", text: voiceRecordState.error }));
    }
    var btnRow = h("div", { class: "voice-card-actions" });
    // Capacitor's iOS WKWebView (the native app) has no MediaRecorder at
    // all — that's not a permissions issue, just a missing API — so rather
    // than dead-ending there, fall back to a plain file picker. Unlike
    // mobile Safari, WKWebView's file-picker sheet does NOT offer a
    // "Record Audio" option (only Photo Library / Take Video / Choose
    // File — confirmed from an actual device), so there's no in-sheet way
    // to record. The two-step workaround below (record in Apple's own
    // Voice Memos app, save that recording to Files, then pick it up here
    // via "Choose File") uses only stock iOS apps — no native rebuild or
    // Capacitor plugin needed.
    var canRecordLive = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== "undefined");
    if (!canRecordLive) {
      var fileInput = document.createElement("input");
      fileInput.type = "file";
      // No accept filter — WKWebView's file-picker sheet has a known bug
      // where "audio/*" greys out files it fails to classify exactly right
      // (seen on an actual device with a genuine Voice Memos recording),
      // so every file type is left selectable here and the actual
      // validation happens server-side (see /api/voice-sample), which
      // already checks the MIME type on the uploaded data.
      fileInput.style.display = "none";
      fileInput.addEventListener("change", function () {
        var file = fileInput.files && fileInput.files[0];
        fileInput.value = "";
        if (!file) return;
        voiceRecordState.error = "";
        uploadVoiceSample(key, file);
      });
      var pickBtn = h("button", {
        class: "mini-btn primary",
        type: "button",
        text: hasVoice ? t("Choose a new recording") : t("Choose my recording"),
      });
      pickBtn.disabled = voiceRecordState.uploading;
      pickBtn.addEventListener("click", function () { fileInput.click(); });
      // Collapsed by default, right under the first paragraph — the
      // instructions are a few steps long (Voice Memos → Save to Files →
      // come back here), which read as clutter to anyone who's done this
      // before or is just skimming; tapping the summary reveals them for
      // anyone who actually needs the walkthrough. Still appears above the
      // button itself, since it opens a file picker, not a recorder — the
      // steps only make sense read before tapping it.
      var howto = h("details", { class: "voice-card-howto" });
      if (voiceRecordState.howtoOpen) howto.setAttribute("open", "");
      // See voiceRecordState.howtoOpen's comment above — this is what keeps
      // it open across the background poll's re-renders instead of
      // snapping shut every few seconds.
      howto.addEventListener("toggle", function () { voiceRecordState.howtoOpen = howto.open; });
      var howtoSummary = h("summary", {});
      howtoSummary.appendChild(document.createTextNode(t("How do I record this?")));
      howtoSummary.appendChild(h("span", { class: "voice-card-howto-chevron" }));
      howto.appendChild(howtoSummary);
      var howtoApp = h("div", { class: "voice-card-howto-app" });
      howtoApp.appendChild(h("img", { src: VOICE_MEMOS_ICON_DATA_URL, alt: "", class: "voice-card-howto-icon" }));
      howtoApp.appendChild(document.createTextNode(
        t("Voice Memos — this one. It's already on your iPhone (Apple put it there), not something you need to download.")
      ));
      howto.appendChild(howtoApp);
      var howtoSteps = h("ol", { class: "voice-card-howto-steps" });
      [
        t("Find a quiet room and hold the phone 6-12 inches from your mouth — background noise and a far-away mic are the biggest reasons a clone comes out sounding off."),
        t("Open Voice Memos and tap the red record button."),
        tTemplate("Read this out loud, at a natural, unhurried pace: “{script}”", { script: VOICE_SAMPLE_SCRIPT }),
        t("Tap the record button again to stop, then tap Done."),
        t("Tap the ••• menu, then Save to Files."),
        t("Choose “On My iPhone” (not iCloud Drive) so it saves instantly, instead of showing a sync error."),
        t("Come back here and tap the button below to choose that recording."),
      ].forEach(function (step) { howtoSteps.appendChild(h("li", { text: step })); });
      howto.appendChild(howtoSteps);
      wrap.appendChild(howto);
      btnRow.appendChild(pickBtn);
      btnRow.appendChild(fileInput);
      wrap.appendChild(btnRow);
      if (voiceRecordState.uploading) {
        wrap.appendChild(h("p", { class: "voice-card-status-text", text: t("Uploading your voice sample…") }));
      }
      return wrap;
    }
    var recordBtn = h("button", {
      class: "mini-btn primary",
      type: "button",
      text: voiceRecordState.recording
        ? tTemplate("Stop ({seconds}s)", { seconds: voiceRecordState.seconds })
        : (hasVoice ? t("Re-record") : t("Record my voice")),
    });
    recordBtn.disabled = voiceRecordState.uploading;
    recordBtn.addEventListener("click", function () {
      if (voiceRecordState.recording) {
        stopVoiceRecording(function () { uploadVoiceSample(key); });
        renderApp();
        return;
      }
      voiceRecordState.error = "";
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var mr;
        try {
          mr = new MediaRecorder(stream);
        } catch (e) {
          voiceRecordState.error = t("Couldn't start recording.");
          stream.getTracks().forEach(function (t) { t.stop(); });
          renderApp();
          return;
        }
        voiceRecordState.chunks = [];
        mr.addEventListener("dataavailable", function (e) { if (e.data && e.data.size) voiceRecordState.chunks.push(e.data); });
        voiceRecordState.mediaRecorder = mr;
        voiceRecordState.recording = true;
        voiceRecordState.seconds = 0;
        mr.start();
        voiceRecordState.timer = setInterval(function () {
          voiceRecordState.seconds++;
          // Hard cap so nobody accidentally leaves this running for
          // minutes — a clean clone only needs well under a minute anyway.
          if (voiceRecordState.seconds >= 60) {
            stopVoiceRecording(function () { uploadVoiceSample(key); });
          }
          renderApp();
        }, 1000);
        renderApp();
      }).catch(function () {
        voiceRecordState.error = t("Microphone access was denied.");
        renderApp();
      });
    });
    btnRow.appendChild(recordBtn);
    wrap.appendChild(btnRow);
    if (voiceRecordState.recording) {
      wrap.appendChild(h("p", {
        class: "voice-card-prompt",
        text: tTemplate("Read this out loud: “{script}”", { script: VOICE_SAMPLE_SCRIPT }),
      }));
    }
    if (voiceRecordState.uploading) {
      wrap.appendChild(h("p", { class: "voice-card-status-text", text: t("Uploading your voice sample…") }));
    }
    return wrap;
  }

  // SANDBOX EXPERIMENT: "share a recent photo" — resize-client-side then
  // POST as base64, same approach as uploadVoiceSample above (and
  // puzzleBatch's image handling). suppressPollUntil guards the upload the
  // same way: the background poll() could otherwise round-trip mid-upload
  // and overwrite the freshly-saved photoAt with pre-upload state.
  function uploadPhoto(key, file, caption) {
    photoUploadState.error = "";
    readAndCompressImage(file, 1600, 0.85, function (dataUrl) {
      photoUploadState.uploading = true;
      renderApp();
      suppressPollUntil = Date.now() + 15000;
      fetch(RP + "/api/photo-upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: key, dataUrl: dataUrl, caption: caption || "" }),
      })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, status: res.status, body: body || {} }; }); })
        .then(function (result) {
          photoUploadState.uploading = false;
          photoCaptionDraft = null;
          if (!result.ok || result.body.error) {
            photoUploadState.error = result.body && result.body.error === "inappropriate"
              ? blockedMsg(result.body, "photo")
              : (result.body && result.body.error === "moderation_unavailable"
                ? t("Couldn't check that photo right now — please try again in a minute.")
                : t("Couldn't share that photo — try again."));
            suppressPollUntil = 0;
            renderApp();
            return;
          }
          state = result.body;
          online = true;
          suppressPollUntil = Date.now() + 3000;
          renderApp();
        })
        .catch(function () {
          photoUploadState.uploading = false;
          photoUploadState.error = t("Upload failed — check your connection and try again.");
          suppressPollUntil = 0;
          renderApp();
        });
    });
  }
  function deletePhoto(key) {
    suppressPollUntil = Date.now() + 8000;
    fetch(RP + "/api/photo-delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ who: key }),
    })
      .then(function (res) { return res.json(); })
      .then(function (body) {
        state = body;
        online = true;
        myPhotoExpanded = false;
        photoCaptionDraft = null;
        suppressPollUntil = Date.now() + 3000;
        renderApp();
      })
      .catch(function () { suppressPollUntil = 0; });
  }
  // Sits under the movies line on the Today tab (per feedback) — same
  // "peek into their world" + "share something of your own" pairing as the
  // weather/music/movies widgets and the voice-recorder card: your
  // partner's most recent shared photo collapses behind a "Show photo"
  // toggle (same inline-expand pattern as the chart lists above — tap to
  // reveal it below, tap again to collapse), and your own share/replace
  // control sits underneath it, always visible.
  // A micro thumbnail (tap to enlarge) with the sharer's comment beside it.
  // Shown for BOTH people so each can see what the other sees.
  // Pinch-to-zoom for a shared photo: the page-level pinch is disabled (see the
  // viewport note up top), so this mirrors the puzzle's handler. Pinching, or
  // double-tapping, lifts the photo into a full-screen overlay where you can
  // pan; the close button or zooming back out returns it inline.
  // Shares a video in the photo slot. Checks length (60s) and size (60MB),
  // takes 3 still frames (start, middle, end) for the thumbnail and the
  // safety check, then uploads with a progress readout.
  var VIDEO_MAX_SECONDS = 60;
  var VIDEO_MAX_BYTES = 60 * 1024 * 1024;
  function videoFrames(file, done) {
    var url = "";
    try { url = URL.createObjectURL(file); } catch (e) { done(null, "unreadable"); return; }
    var v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto";
    var frames = [], times = [], idx = 0, finished = false;
    var timer = setTimeout(function () { finish(frames.length ? null : "unreadable"); }, 15000);
    function finish(err) {
      if (finished) return; finished = true; clearTimeout(timer);
      try { URL.revokeObjectURL(url); } catch (e) {}
      if (err) done(null, err); else done({ frames: frames, duration: v.duration || 0 }, "");
    }
    function grab() {
      try {
        var w = v.videoWidth, hh = v.videoHeight;
        if (!w || !hh) { finish("unreadable"); return; }
        var scale = Math.min(1, 1280 / Math.max(w, hh));
        var c = document.createElement("canvas");
        c.width = Math.round(w * scale); c.height = Math.round(hh * scale);
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (b) frames.push(b);
          idx++;
          if (idx < times.length) v.currentTime = times[idx]; else finish(frames.length ? "" : "unreadable");
        }, "image/jpeg", 0.82);
      } catch (e) { finish("unreadable"); }
    }
    v.addEventListener("seeked", grab);
    v.addEventListener("error", function () { finish("unreadable"); });
    v.addEventListener("loadedmetadata", function () {
      var d = v.duration;
      if (!isFinite(d) || d <= 0) d = 1;
      if (d > VIDEO_MAX_SECONDS + 1) { finish("too_long"); return; }
      times = [Math.min(0.5, d / 4), d / 2, Math.max(0, d - 0.5)];
      v.currentTime = times[0];
    });
    v.src = url;
    try { v.load(); } catch (e) {}
  }
  function uploadVideo(key, file, caption) {
    photoUploadState.error = "";
    if (file.size > VIDEO_MAX_BYTES) {
      photoUploadState.error = t("That video is too big. Please share one under a minute long.");
      renderApp();
      return;
    }
    photoUploadState.uploading = true;
    photoUploadState.video = true;
    photoUploadState.progress = 0;
    renderApp();
    videoFrames(file, function (res, err) {
      if (!res) {
        photoUploadState.uploading = false;
        photoUploadState.error = err === "too_long"
          ? t("That video is longer than a minute. Please trim it or choose a shorter one.")
          : t("Couldn't open that video. Please try a different one.");
        renderApp();
        return;
      }
      var fd = new FormData();
      fd.append("who", key);
      fd.append("caption", caption || "");
      fd.append("video", file, file.name || "video");
      for (var i = 0; i < res.frames.length; i++) fd.append("frame", res.frames[i], "frame" + i + ".jpg");
      suppressPollUntil = Date.now() + 120000;
      var xhr = new XMLHttpRequest();
      xhr.open("POST", RP + "/api/video-upload");
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable) {
          var pct = Math.round((e.loaded / e.total) * 100);
          if (pct !== photoUploadState.progress) {
            photoUploadState.progress = pct;
            var st = document.getElementById("video-upload-status");
            if (st) st.textContent = tTemplate("Sharing your video… {n}%", { n: pct });
          }
        }
      };
      xhr.onload = function () {
        var body = {};
        try { body = JSON.parse(xhr.responseText) || {}; } catch (e) {}
        photoUploadState.uploading = false;
        photoUploadState.video = false;
        photoUploadState.progress = -1;
        photoCaptionDraft = null;
        if (xhr.status < 200 || xhr.status >= 300 || body.error) {
          photoUploadState.error = body.error === "inappropriate"
            ? blockedMsg(body, "video")
            : body.error === "too_large"
            ? t("That video is too big. Please share one under a minute long.")
            : body.error === "moderation_unavailable"
            ? t("Couldn't check that video right now — please try again in a minute.")
            : t("Couldn't share that video — try again.");
          suppressPollUntil = 0;
          renderApp();
          return;
        }
        state = body;
        online = true;
        suppressPollUntil = Date.now() + 3000;
        renderApp();
      };
      xhr.onerror = function () {
        photoUploadState.uploading = false;
        photoUploadState.video = false;
        photoUploadState.progress = -1;
        photoUploadState.error = t("Upload failed — check your connection and try again.");
        suppressPollUntil = 0;
        renderApp();
      };
      xhr.send(fd);
    });
  }
  // A shared video with simple custom controls (tap to play or pause, a
  // mute button, a progress bar you can tap to jump). No native controls,
  // so two-finger pinch-to-zoom isn't swallowed by them (house standard).
  // The page redraws every few seconds (new answers, weather). Reusing the
  // same video element across redraws keeps a playing video playing (the
  // element is moved into the new layout instead of being rebuilt).
  var liveVideoWraps = {};
  function zoomableVideo(src, poster, alt) {
    if (liveVideoWraps[src]) return liveVideoWraps[src];
    for (var oldSrc in liveVideoWraps) {
      if (oldSrc.split("&v=")[0] === src.split("&v=")[0]) delete liveVideoWraps[oldSrc];
    }
    var wrap = h("div", { class: "photo-zoom-wrap video-wrap" });
    liveVideoWraps[src] = wrap;
    var v = h("video", { class: "shared-photo shared-video zoomable", src: src, poster: poster, preload: "metadata", "aria-label": alt });
    v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
    var playBtn = h("button", { class: "video-play", type: "button", "aria-label": t("Play"), text: "▶" });
    var muteBtn = h("button", { class: "video-mute", type: "button", "aria-label": t("Sound on or off"), text: "🔊" });
    var bar = h("div", { class: "video-bar" });
    var fill = h("div", { class: "video-bar-fill" });
    bar.appendChild(fill);
    function toggle() {
      if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
    }
    v.addEventListener("click", toggle);
    playBtn.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
    v.addEventListener("play", function () { playBtn.hidden = true; });
    v.addEventListener("pause", function () { playBtn.hidden = false; });
    v.addEventListener("ended", function () { playBtn.hidden = false; });
    v.addEventListener("timeupdate", function () { if (v.duration) fill.style.width = (100 * v.currentTime / v.duration) + "%"; });
    muteBtn.addEventListener("click", function (e) { e.stopPropagation(); v.muted = !v.muted; muteBtn.textContent = v.muted ? "🔇" : "🔊"; });
    bar.addEventListener("click", function (e) {
      e.stopPropagation();
      var r = bar.getBoundingClientRect();
      if (v.duration && r.width) v.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * v.duration;
    });
    wrap.appendChild(v);
    wrap.appendChild(playBtn);
    wrap.appendChild(muteBtn);
    wrap.appendChild(bar);
    return wrap;
  }
  function zoomablePhoto(src, alt) {
    var wrap = h("div", { class: "photo-zoom-wrap" });
    wrap.appendChild(h("img", { class: "shared-photo zoomable", src: src, alt: alt }));
    return wrap;
  }
  function photoRow(personKey, label, photoAt, caption, expanded, onToggle, canReport) {
    var isVideo = !!(state.people && state.people[personKey] && state.people[personKey].photoKind === "video");
    var box = h("div", {});
    var row = h("div", { class: "photo-row" });
    var thumbSrc = RP + "/api/photo?who=" + personKey + "&v=" + encodeURIComponent(photoAt);
    var img = h("img", { class: "photo-thumb zoomable", src: thumbSrc, alt: label });
    img.addEventListener("click", onToggle);
    if (isVideo) {
      var tw = h("span", { class: "video-thumb-wrap" }, [img, h("span", { class: "video-thumb-play", "aria-hidden": "true", text: "▶" })]);
      tw.addEventListener("click", function (e) { if (e.target !== img) onToggle(); });
      row.appendChild(tw);
    } else {
      row.appendChild(img);
    }
    var meta = h("div", { class: "photo-meta" });
    meta.appendChild(h("div", { class: "photo-who", text: (isVideo ? "🎬 " : "📷 ") + label }));
    if (caption) {
      meta.appendChild(h("p", { class: "photo-caption", text: caption }));
      meta.appendChild(translateBlock(caption, langCodeFor(otherKeyOf(personKey)), langCodeFor(personKey), personKey, true));
    }
    meta.appendChild(h("p", { class: "photo-hint", text: isVideo
      ? (expanded ? t("Tap the small picture to close the video") : t("Tap to watch the video"))
      : (expanded ? t("Tap the photo to shrink it") : t("Tap the photo to enlarge it")) }));
    if (canReport) meta.appendChild(reportLink("photo"));
    row.appendChild(meta);
    box.appendChild(row);
    if (expanded) {
      if (isVideo) box.appendChild(zoomableVideo(RP + "/api/video?who=" + personKey + "&v=" + encodeURIComponent(photoAt + "." + (state.people[personKey].videoV || 0)), thumbSrc, label));
      else box.appendChild(zoomablePhoto(thumbSrc, label));
    }
    return box;
  }
  // Share a link (an article, a song, a listing) with an optional comment.
  // One per person, replaced each time. Off in "Make a friend" rooms.
  var linkDraft = { url: "", note: "", error: "", busy: false };
  function linkRow(personKey, label, canReport) {
    var p = state.people && state.people[personKey];
    if (!p || !p.linkUrl) return null;
    var host = "";
    try { host = new URL(p.linkUrl).hostname.replace(/^www\./, ""); } catch (e) { host = p.linkUrl; }
    var box = h("div", { class: "link-row" });
    box.appendChild(h("div", { class: "photo-who", text: "🔗 " + label }));
    box.appendChild(h("a", { class: "link-open", href: p.linkUrl, target: "_blank", rel: "noopener noreferrer", text: host + " ↗" }));
    if (p.linkNote) {
      box.appendChild(h("p", { class: "photo-caption", text: p.linkNote }));
      box.appendChild(translateBlock(p.linkNote, langCodeFor(otherKeyOf(personKey)), langCodeFor(personKey), personKey, true));
    }
    if (canReport) box.appendChild(reportLink("link"));
    return box;
  }
  function linkCardBlock() {
    if (!viewerKey) return null;
    if (friendLimited()) return null;
    var key = viewerKey, otherKey = otherKeyOf(key), partnerName = personName(otherKey);
    var mine = state.people && state.people[key];
    var theirs = state.people && state.people[otherKey];
    var wrap = h("div", { class: "voice-card" });
    wrap.appendChild(h("div", { class: "voice-card-title", text: "🔗 " + tTemplate("Links with {name}", { name: partnerName }) }));
    if (theirs && theirs.linkUrl && isBlocked()) {
      wrap.appendChild(h("p", { class: "voice-card-desc", text: tTemplate("You've blocked {name}.", { name: partnerName }) }));
    } else if (theirs && theirs.linkUrl) {
      wrap.appendChild(linkRow(otherKey, partnerName, true));
    } else {
      wrap.appendChild(h("p", { class: "voice-card-desc", text: tTemplate("{name} hasn't shared a link yet.", { name: partnerName }) }));
    }
    if (mine && mine.linkUrl) wrap.appendChild(linkRow(key, t("Your link"), false));
    if (linkDraft.error) wrap.appendChild(h("p", { class: "voice-card-error", text: linkDraft.error }));
    var urlIn = document.createElement("input");
    urlIn.type = "url"; urlIn.inputMode = "url"; urlIn.autocapitalize = "off"; urlIn.className = "photo-comment";
    urlIn.placeholder = t("Paste a link"); urlIn.maxLength = 600; urlIn.value = linkDraft.url;
    urlIn.addEventListener("input", function () { linkDraft.url = urlIn.value; });
    var noteIn = document.createElement("input");
    noteIn.type = "text"; noteIn.className = "photo-comment"; noteIn.maxLength = 200;
    noteIn.placeholder = t("Add a comment (optional)"); noteIn.value = linkDraft.note;
    noteIn.addEventListener("input", function () { linkDraft.note = noteIn.value; });
    wrap.appendChild(urlIn);
    wrap.appendChild(noteIn);
    var row = h("div", { class: "voice-card-actions" });
    var send = h("button", { class: "mini-btn primary", type: "button", text: linkDraft.busy ? t("Sharing…") : t("Share link") });
    send.disabled = linkDraft.busy;
    send.addEventListener("click", function () {
      if (!linkDraft.url.trim()) { linkDraft.error = t("Paste a link first."); renderApp(); return; }
      linkDraft.busy = true; linkDraft.error = ""; renderApp();
      suppressPollUntil = Date.now() + 15000;
      fetch(RP + "/api/link-share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: key, url: linkDraft.url, note: linkDraft.note }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (b) {
          linkDraft.busy = false;
          if (b && !b.error && b.people) { state = b; linkDraft.url = ""; linkDraft.note = ""; suppressPollUntil = Date.now() + 3000; }
          else {
            suppressPollUntil = 0;
            linkDraft.error = b && b.error === "bad_link" ? t("That doesn't look like a web link. Please check it and try again.")
              : b && b.error === "inappropriate" ? t("That link or comment can't be shared here.")
              : b && b.error === "moderation_unavailable" ? t("Couldn't check that link right now — please try again in a minute.")
              : t("Couldn't share that link — try again.");
          }
          renderApp();
        })
        .catch(function () { linkDraft.busy = false; suppressPollUntil = 0; linkDraft.error = t("Upload failed — check your connection and try again."); renderApp(); });
    });
    row.appendChild(send);
    if (mine && mine.linkUrl) {
      var rm = h("button", { class: "mini-btn ghost", type: "button", text: t("Remove mine") });
      rm.addEventListener("click", function () {
        fetch(RP + "/api/link-delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: key }) })
          .then(function (r) { return r.json(); }).then(function (b) { if (b && b.people) state = b; renderApp(); }).catch(function () {});
      });
      row.appendChild(rm);
    }
    wrap.appendChild(row);
    return wrap;
  }
  function photoCardBlock() {
    if (!viewerKey) return null;
    // Photo sharing is off in "Make a friend" rooms until both choose Become friends.
    if (friendLimited()) return null;
    var key = viewerKey;
    var otherKey = otherKeyOf(key);
    var partnerName = personName(otherKey);
    var myPhotoAt = state.people && state.people[key] && state.people[key].photoAt;
    var partnerPhotoAt = state.people && state.people[otherKey] && state.people[otherKey].photoAt;
    var wrap = h("div", { class: "voice-card" });
    wrap.appendChild(h("div", { class: "voice-card-title", text: "📷 " + tTemplate("Photos & videos with {name}", { name: partnerName }) }));
    if (partnerPhotoAt && isBlocked()) {
      wrap.appendChild(h("p", { class: "voice-card-desc", text: tTemplate("You've blocked {name}.", { name: partnerName }) }));
    } else if (partnerPhotoAt) {
      wrap.appendChild(photoRow(otherKey, partnerName, partnerPhotoAt, state.people[otherKey].photoCaption || "", photoExpanded, function () { photoExpanded = !photoExpanded; renderApp(); }, true));
    } else {
      wrap.appendChild(h("p", { class: "voice-card-desc", text: tTemplate("{name} hasn't shared a photo or video yet.", { name: partnerName }) }));
    }
    // If your partner signed up with (or was invited by) an Instagram
    // handle, link to it — a plain https link, opens in the browser/app.
    // The handle is unverified text they entered, so it's only a label.
    var partnerIg = state.people && state.people[otherKey] && state.people[otherKey].instagram;
    if (partnerIg && /^[a-z0-9._]{1,30}$/i.test(partnerIg) && !/\.(com|net|org|edu|gov|io|co|me|us|uk|in|info)$/i.test(partnerIg)) {
      var igLine = h("p", { class: "voice-card-desc" });
      igLine.appendChild(document.createTextNode("📸 "));
      igLine.appendChild(h("a", { href: "https://instagram.com/" + encodeURIComponent(partnerIg), target: "_blank", rel: "noopener noreferrer", text: "@" + partnerIg + " " + t("on Instagram") }));
      wrap.appendChild(igLine);
    }
    if (photoUploadState.error) {
      wrap.appendChild(h("p", { class: "voice-card-error", text: photoUploadState.error }));
    }
    if (myPhotoAt) {
      wrap.appendChild(photoRow(key, (state.people[key].photoKind === "video" ? t("Your video") : t("Your photo")), myPhotoAt, state.people[key].photoCaption || "", myPhotoExpanded, function () { myPhotoExpanded = !myPhotoExpanded; renderApp(); }, false));
    }
    var commentInput = document.createElement("input");
    commentInput.type = "text";
    commentInput.maxLength = 200;
    commentInput.className = "photo-comment";
    commentInput.placeholder = t("Add a comment (optional)");
    commentInput.value = photoCaptionDraft !== null ? photoCaptionDraft : ((myPhotoAt && state.people[key].photoCaption) || "");
    commentInput.addEventListener("input", function () { photoCaptionDraft = commentInput.value; });
    wrap.appendChild(commentInput);
    var fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*,video/*";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      if (pendingPhotoUrl) { try { URL.revokeObjectURL(pendingPhotoUrl); } catch (e) {} }
      pendingPhotoFile = file;
      try { pendingPhotoUrl = URL.createObjectURL(file); } catch (e) { pendingPhotoUrl = ""; }
      photoCaptionDraft = commentInput.value;
      renderApp();
    });
    var btnRow = h("div", { class: "voice-card-actions" });
    var pendingIsVideo = !!(pendingPhotoFile && /^video\//i.test(pendingPhotoFile.type || ""));
    if (pendingPhotoFile && pendingPhotoUrl) {
      var prev;
      if (pendingIsVideo) {
        prev = h("video", { src: pendingPhotoUrl, muted: "", autoplay: "", loop: "", playsinline: "" });
        prev.muted = true; prev.playsInline = true;
      } else {
        prev = h("img", { src: pendingPhotoUrl, alt: "" });
      }
      prev.style.cssText = "display:block;max-width:100%;max-height:220px;border-radius:12px;margin:10px 0;";
      wrap.insertBefore(prev, commentInput);
    }
    var pickBtn = h("button", {
      class: pendingPhotoFile ? "mini-btn ghost" : "mini-btn primary",
      type: "button",
      text: pendingPhotoFile ? t("Choose a different one") : (myPhotoAt ? t("Share a new photo or video") : t("Share a photo or video")),
    });
    pickBtn.disabled = photoUploadState.uploading;
    pickBtn.addEventListener("click", function () { fileInput.click(); });
    if (pendingPhotoFile) {
      var sendBtn = h("button", { class: "mini-btn primary", type: "button", text: pendingIsVideo ? t("Send video") : t("Send photo") });
      sendBtn.disabled = photoUploadState.uploading;
      sendBtn.addEventListener("click", function () {
        var f = pendingPhotoFile;
        pendingPhotoFile = null;
        if (pendingPhotoUrl) { try { URL.revokeObjectURL(pendingPhotoUrl); } catch (e) {} }
        pendingPhotoUrl = "";
        if (/^video\//i.test(f.type || "")) uploadVideo(key, f, commentInput.value);
        else uploadPhoto(key, f, commentInput.value);
      });
      btnRow.appendChild(sendBtn);
      var cancelBtn = h("button", { class: "mini-btn ghost", type: "button", text: t("Cancel") });
      cancelBtn.addEventListener("click", function () {
        pendingPhotoFile = null;
        if (pendingPhotoUrl) { try { URL.revokeObjectURL(pendingPhotoUrl); } catch (e) {} }
        pendingPhotoUrl = "";
        renderApp();
      });
      btnRow.appendChild(pickBtn);
      btnRow.appendChild(cancelBtn);
    } else {
      btnRow.appendChild(pickBtn);
    }
    if (myPhotoAt) {
      var saveCmt = h("button", { class: "mini-btn ghost", type: "button", text: t("Save comment") });
      saveCmt.addEventListener("click", function () {
        suppressPollUntil = Date.now() + 5000;
        fetch(RP + "/api/photo-caption", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: key, caption: commentInput.value }) })
          .then(function (r) { return r.json(); })
          .then(function (b) { if (b && !b.error) { state = b; photoCaptionDraft = null; } else if (b && b.error === "inappropriate") { photoUploadState.error = t("That comment can't be shared here."); } renderApp(); })
          .catch(function () {});
      });
      btnRow.appendChild(saveCmt);
      var removeBtn = h("button", { class: "mini-btn ghost", type: "button", text: t("Remove mine") });
      removeBtn.disabled = photoUploadState.uploading;
      removeBtn.addEventListener("click", function () { deletePhoto(key); });
      btnRow.appendChild(removeBtn);
    }
    btnRow.appendChild(fileInput);
    wrap.appendChild(btnRow);
    if (photoUploadState.uploading) {
      wrap.appendChild(photoUploadState.video
        ? h("p", { class: "voice-card-status-text", id: "video-upload-status", text: photoUploadState.progress > 0 ? tTemplate("Sharing your video… {n}%", { n: photoUploadState.progress }) : t("Preparing your video…") })
        : h("p", { class: "voice-card-status-text", text: t("Sharing your photo…") }));
    }
    return wrap;
  }

  function statusRow() {
    var row = h("div", { class: "status-row" });
    ["mark", "nikita"].forEach(function (key) {
      var person = PEOPLE[key];
      var current = (state.status[key] && state.status[key].text) || "";
      if (key !== viewerKey && isBlocked()) current = "";
      var isSelf = viewerKey === key;
      var shownWorld = soloMode() ? viewerKey : (previewKey || otherKeyOf(viewerKey));
      var chipClass = "status-chip status-chip-preview" + (viewerKey && shownWorld === key ? " status-chip-active" : "");
      var chipKids = [h("span", { class: "status-dot", style: "background:" + person.color })];
      if (personIsTraveling(key)) chipKids.unshift(h("span", { class: "status-travel-flag", text: "✈️", title: t("Traveling") }));
      var chip = h("div", { class: chipClass }, chipKids);
      var input = document.createElement("input");
      input.type = "text"; input.maxLength = 60; input.placeholder = tTemplate("{name}'s world right now…", { name: personName(key) });
      input.value = current;
      input.disabled = !isSelf;
      if (isSelf) {
        input.addEventListener("change", function () {
          api("/api/status", { who: key, text: input.value }).catch(function () { online = false; renderApp(); });
        });
        // Tapping your own chip switches the screen to YOUR world (your
        // weather and Local Feel). The text box is read-only until you tap
        // the pencil, so a tap on the chip never gets swallowed by it.
        if (!soloMode()) {
          input.readOnly = true;
          input.style.pointerEvents = "none";
          chip.style.cursor = "pointer";
          chip.addEventListener("click", function (e) {
            if (e.target && e.target.className === "status-edit-btn") return;
            previewAsPartner(key);
          });
          var pencil = h("button", { class: "status-edit-btn", type: "button", title: t("Edit your status"), text: "✎" });
          pencil.addEventListener("click", function (e) {
            e.stopPropagation();
            input.readOnly = false;
            input.style.pointerEvents = "auto";
            chip.style.cursor = "text";
            input.focus();
          });
          input.addEventListener("blur", function () {
            input.readOnly = true;
            input.style.pointerEvents = "none";
            chip.style.cursor = "pointer";
          });
          chip.__pencil = pencil;
        }
      } else {
        // Tapping your partner's chip previews the background/weather
        // their home screen would show (see previewAsPartner) — NOT a
        // switch of who you are: their status input stays disabled, and
        // nothing you do still posts as anyone but viewerKey. Tapping
        // again (either chip) clears the preview. The input itself is
        // disabled, so clicks on it wouldn't otherwise reach this handler
        // — pointer-events routes them to the chip.
        input.style.pointerEvents = "none";
        chip.style.cursor = "pointer";
        chip.addEventListener("click", function () {
          previewAsPartner(key);
        });
      }
      chip.appendChild(input);
      if (chip.__pencil) chip.appendChild(chip.__pencil);
      row.appendChild(chip);
    });
    return row;
  }

  var qVoteBusy = false, qVoteOpen = false;
  function questionVoteCard() {
    var me = state.people && state.people[viewerKey];
    if (!me || !me.confirmed || state.closed) return null;
    // Rooms from before "who is it for?" existed (like the original room)
    // have no relationship set; they still get the vote once both people
    // are in. A room still waiting for its second person needs one, since
    // its questions depend on it.
    var bothIn = ["mark", "nikita"].every(function (k) { return state.people && state.people[k] && state.people[k].confirmed; });
    if (!state.relationship && state.origin !== "friend" && !bothIn) return null;
    var tomorrow = keyOffsetDays(dateKey(new Date()), 1);
    var choices = voteChoices(tomorrow);
    var votes = (state.qvotes && state.qvotes[tomorrow]) || {};
    var otherKey = viewerKey === "mark" ? "nikita" : "mark";
    var other = state.people && state.people[otherKey];
    var otherName = other && other.confirmed ? personName(otherKey) : "";
    var myPick = votes[viewerKey] ? votes[viewerKey].pick : -1;
    var theirPick = otherName && votes[otherKey] ? votes[otherKey].pick : -1;
    var card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Vote on tomorrow's question") }), h("span", { text: t(formatDateLabel(tomorrow)) })]),
      h("p", { class: "puzzle-guess-note", style: "margin:6px 0 10px;", text: otherName
        ? tTemplate("Your votes help choose tomorrow's question. Pick the one you'd most like {name} to answer.", { name: otherName })
        : t("Your vote helps choose tomorrow's question. Pick the one you'd most like to answer.") })
    ]);
    // Nov 26 (Mark): the selection rules stay behind the scenes, and once
    // you've voted the card folds to your pick, with "Change your vote".
    if (myPick >= 0 && !qVoteOpen) {
      var folded = h("div", { class: "card qvote-folded" }, [
        h("div", { class: "eyebrow" }, [h("span", { text: t("Vote on tomorrow's question") }), h("span", { text: t(formatDateLabel(tomorrow)) })]),
        h("p", { class: "qvote-mypick", text: "\u2713 " + t("Your vote") + ": " + tBi(choices[myPick] || "") })
      ]);
      if (theirPick >= 0) folded.appendChild(h("p", { class: "puzzle-guess-note", style: "margin:4px 0 0;", text: tTemplate("{name} voted too.", { name: otherName }) }));
      var chg = h("button", { type: "button", class: "switch-link", style: "margin-top:6px;font-size:0.9rem;", text: t("Change your vote") + " \u203A" });
      chg.addEventListener("click", function () { qVoteOpen = true; renderApp(); });
      folded.appendChild(chg);
      return folded;
    }
    choices.forEach(function (q, i) {
      var mine = myPick === i, theirs = theirPick === i;
      var row = h("div", { class: "qvote-row" });
      var b = h("button", { type: "button", class: "qvote-opt" + (mine ? " mine" : "") });
      b.appendChild(h("span", { class: "qvote-q", text: tBi(q) }));
      // 🔊 reads the choice in the partner's own recorded voice, or the
      // phone's voice until they've recorded one.
      var sp = speakButton(q, "en", t("Listen"), otherName ? otherKey : null);
      var tags = [];
      if (mine) tags.push("\u2713 " + t("Your vote"));
      if (theirs) tags.push(tTemplate("{name}'s vote", { name: otherName }));
      if (tags.length) b.appendChild(h("span", { class: "qvote-tag", text: tags.join(" \u00B7 ") }));
      b.disabled = qVoteBusy;
      b.addEventListener("click", function () {
        if (qVoteBusy || mine) return;
        qVoteBusy = true; qVoteOpen = false; renderApp();
        fetch(RP + "/api/qvote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, date: tomorrow, pick: i }) })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.people) state = d; })
          .catch(function () {})
          .then(function () { qVoteBusy = false; renderApp(); });
      });
      row.appendChild(b);
      if (sp) { sp.classList.add("qvote-speak"); row.appendChild(sp); }
      card.appendChild(row);
    });
    return card;
  }
  function questionCard(embedded) {
    if (embedded !== true && friendFirstPending()) return null;
    var today = dateKey(new Date());
    var q = questionForKey(today);
    var entry = state.answers[today] || {};
    var mine = entry[viewerKey] && entry[viewerKey].text;
    var complete = isComplete(today);

    var card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Today's question") }), h("span", { text: t(formatDateLabel(today)) })]),
      h("p", { class: "question", text: q }),
      // Today's question read aloud in your partner's own cloned voice when
      // they've recorded one — it's their question to ask you, not a
      // generic narrator. Each person's own answer (below) stays in their
      // own voice via translateBlock's authorKey=key. Falls back to the
      // plain browser voice same as everywhere else if they haven't
      // recorded a sample.
      uiTranslateBlock(q, viewerKey ? otherKeyOf(viewerKey) : null)
    ]);

    if (complete) {
      var reveal = h("div", { class: "answers-reveal" });
      ["mark", "nikita"].forEach(function (key) {
        var person = PEOPLE[key];
        var bubble = h("div", { class: "answer-bubble", style: "background:color-mix(in srgb, " + person.color + " 10%, var(--surface))" });
        var headRow = h("div", { class: "answer-head" }, [h("span", { class: "answer-name", style: "color:" + person.color, text: personName(key) })]);
        if (key === viewerKey && editingEntry !== today) {
          var editBtn = h("button", { class: "edit-btn", text: t("Edit") });
          editBtn.addEventListener("click", function () { startEdit(today); });
          headRow.appendChild(editBtn);
        }
        bubble.appendChild(headRow);
        if (key === viewerKey && editingEntry === today) {
          bubble.appendChild(ownAnswerEditor(today));
        } else if (key !== viewerKey && isBlocked()) {
          bubble.appendChild(h("p", { class: "puzzle-guess-note", text: tTemplate("You've blocked {name}.", { name: personName(key) }) }));
        } else {
          bubble.appendChild(h("p", { class: "answer-text", text: entry[key].text }));
          bubble.appendChild(translateBlock(entry[key].text, langCodeFor(otherKeyOf(key)), langCodeFor(key), key, true));
          if (key !== viewerKey) bubble.appendChild(reportLink("answer"));
        }
        reveal.appendChild(bubble);
      });
      card.appendChild(reveal);
      card.appendChild(commentsBlock(today));
    } else if (mine) {
      if (editingEntry === today) {
        card.appendChild(ownAnswerEditor(today));
      } else {
        var mineWrap = h("div", { class: "own-answer-visible" });
        mineWrap.appendChild(h("p", { class: "answer-text", text: mine }));
        mineWrap.appendChild(translateBlock(mine, langCodeFor(otherKeyOf(viewerKey)), langCodeFor(viewerKey), viewerKey, true));
        var editBtn2 = h("button", { class: "edit-btn", text: t("Edit your answer") });
        editBtn2.addEventListener("click", function () { startEdit(today); });
        mineWrap.appendChild(editBtn2);
        card.appendChild(mineWrap);
      }
      card.appendChild(h("div", { class: "waiting", html: PLANE_SVG + '<span>' + tTemplate("Sent — waiting for {name} to answer too.", { name: personName(otherKeyOf(viewerKey)) }) + '</span>' }));
    } else {
      // Before you've answered yourself, say whether your partner already
      // has — so you know your answer will reveal both right away, or that
      // you're not the one holding things up.
      var otherKey = otherKeyOf(viewerKey);
      var partnerAnswered = !!(entry[otherKey] && entry[otherKey].text);
      var partnerName = personName(otherKey);
      if (partnerAnswered) {
        card.appendChild(h("p", { class: "puzzle-guess-note", text: tTemplate("{name} has already answered — send yours to see both.", { name: partnerName }) }));
      } else {
        card.appendChild(h("div", { class: "waiting", html: PLANE_SVG + "<span>" + tTemplate("{name} hasn't answered yet either.", { name: partnerName }) + "</span>" }));
      }
      var form = h("div", { class: "answer-form" });
      var textarea = document.createElement("textarea");
      textarea.placeholder = t("Type your answer…");
      textarea.value = draftText;
      textarea.addEventListener("input", function () { draftText = textarea.value; });
      var btn = h("button", { class: "send-btn", text: t("Send") });
      btn.addEventListener("click", async function () {
        var text = textarea.value.trim();
        if (!text) return;
        btn.disabled = true;
        try { await api("/api/answer", { date: today, who: viewerKey, text: text }); draftText = ""; }
        catch (e) { if (e && e.code === "flag_cancelled") { btn.disabled = false; return; } if (e && e.code === "content_blocked") { blockedNotice(); return; } online = false; }
        renderApp();
      });
      form.appendChild(textarea); form.appendChild(btn);
      card.appendChild(form);
    }
    return card;
  }

  // Banner while a partner's new voice hasn't been played yet on this phone.
  function voiceNewBanner() {
    var ok = viewerKey && otherKeyOf(viewerKey);
    if (!ok || !voiceIsNew(ok)) return null;
    return h("div", { class: "voice-new-banner" }, [
      h("span", { class: "vnb-ico", text: "\uD83C\uDF99\uFE0F" }),
      h("span", { text: tTemplate("{name} recorded their voice! Tap \uD83D\uDD0A on their answer to hear it in their own voice.", { name: personName(ok) }) })
    ]);
  }
  // Right after you answer (and before you've recorded), the recorder moves
  // up under your answer, where it makes sense.
  function myAnsweredToday() {
    try { var a = state.answers && state.answers[dateKey(new Date())]; return !!(a && a[viewerKey] && a[viewerKey].text); } catch (e) { return false; }
  }
  function voiceNudgeWanted() {
    var me = viewerKey && state.people && state.people[viewerKey];
    var other = viewerKey && state.people && state.people[otherKeyOf(viewerKey)];
    return !!(me && me.confirmed && !me.hasVoice && other && other.confirmed && myAnsweredToday());
  }
  function voiceNudgeBlock() {
    if (!voiceNudgeWanted()) return null;
    var el = voiceRecorderBlock();
    if (!el) return null;
    el.classList.add("voice-spotlight");
    var title = el.querySelector(".voice-card-title");
    if (title) title.textContent = "\uD83D\uDD0A " + tTemplate("{name} will hear your answer in a computer voice", { name: personName(otherKeyOf(viewerKey)) });
    var desc = el.querySelector(".voice-card-desc");
    if (desc) desc.textContent = t("Record about 30 seconds so they hear it in yours. It takes less than a minute.");
    return el;
  }
  // Who has recorded their voice, shown on the streak card.
  function voiceBadges() {
    var row = h("div", { class: "voice-badges" });
    ["mark", "nikita"].forEach(function (k) {
      var p = state.people && state.people[k];
      if (!(p && p.confirmed)) return;
      var nm = k === viewerKey ? t("You") : personName(k);
      row.appendChild(h("span", { class: "voice-badge" + (p.hasVoice ? " on" : ""), text: "\uD83C\uDF99\uFE0F " + nm + (p.hasVoice ? " \u2713" : " \u00B7 " + t("no voice yet")) }));
    });
    return row.childNodes.length > 1 ? row : null;
  }
  // "Share Nearune" (Mark, Nov 28): a shout-out with a short message and the
  // nearune.ai/share link (tagged so the admin and Slack can count it). Never
  // includes anyone's answers. In app 1.0.6+ the Instagram card picture goes
  // through the app's own share menu, straight into a story.
  // Which card goes with this moment: a milestone, a match, any streak.
  function shareKind(n) {
    if (state && state.origin === "friend" && n >= 2 && [3, 7, 30, 100].indexOf(n) < 0) return "matched";
    if (n === 100) return "d100";
    if (n === 30) return "d30";
    if (n === 7) return "d7";
    if (n === 3) return "d3";
    if (n === 1 && journalEntries().length === 1) return "first";
    if (n >= 1) return "streak";
    return "generic";
  }
  function copyQuiet(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text); } catch (e) {}
    return Promise.resolve();
  }
  // Share panel (Mark, Nov 28): Facebook, Instagram, or anywhere else.
  // Meta doesn't let apps pre-type a post, so the message rides in the card
  // image / link preview, and is copied so it can be pasted as the caption.
  var sharePanelOpen = null;
  function shareNearune(where, n) {
    funnelPing("shout_tap");
    sharePanelOpen = { where: where, n: n };
    renderApp();
  }
  function sharePanel() {
    if (!sharePanelOpen) return null;
    var n = sharePanelOpen.n, kind = shareKind(n);
    var msg = shareMessage(n), link = "https://nearune.ai/share?k=" + kind;
    var close = function () { sharePanelOpen = null; renderApp(); };
    var done = function (how) {
      funnelPing("shout_done");
      // Every share reaches the team's #nearune-shout-outs Slack channel (not
      // just the first), with the card, so Mark can look for the post.
      try { fetch(RP + "/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "shout_" + how, card: kind, who: viewerKey || "" }), keepalive: true }).catch(function () {}); } catch (e) {}
    };
    var iosApp = isNativeApp() && /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    var openOut = function (u) {
      try { var B = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser; if (isNativeApp() && B && B.open) { B.open({ url: u }); return; } } catch (e) {}
      window.open(u, "_blank");
    };
    function btn(icon, label, onClick) {
      var b = h("button", { type: "button", class: "share-opt" }, [h("span", { class: "share-ic", html: icon }), h("span", { text: label })]);
      b.addEventListener("click", onClick);
      return b;
    }
    var FB = '<svg viewBox="0 0 24 24" width="26" height="26"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M13.4 19v-6h2l.3-2.4h-2.3V9.1c0-.7.2-1.1 1.2-1.1h1.2V5.9c-.2 0-1-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.7H9v2.4h2v6z"/></svg>';
    var IG = '<svg viewBox="0 0 24 24" width="26" height="26"><defs><linearGradient id="nrig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEDA75"/><stop offset=".35" stop-color="#FA7E1E"/><stop offset=".6" stop-color="#D62976"/><stop offset=".85" stop-color="#962FBF"/><stop offset="1" stop-color="#4F5BD5"/></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#nrig)"/><rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.3" cy="7.7" r="1" fill="#fff"/></svg>';
    var MORE = '<svg viewBox="0 0 24 24" width="26" height="26"><circle cx="12" cy="12" r="12" fill="#8A7A6D"/><circle cx="7" cy="12" r="1.6" fill="#fff"/><circle cx="12" cy="12" r="1.6" fill="#fff"/><circle cx="17" cy="12" r="1.6" fill="#fff"/></svg>';
    var fb = btn(FB, "Facebook", function () {
      copyQuiet(msg);
      // Phones (Mark, Nov 28): the phone's own share menu with just the link,
      // so they pick the Facebook app (already logged in) and get the card
      // preview. Facebook's web share page made most people log in first.
      var phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
      // App 1.0.6+ on Android: its share menu (the web view has none).
      var NSf = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NearuneShare;
      if (isNativeApp() && !navigator.share && NSf && NSf.shareImage && NSf.share) {
        NSf.share({ text: link }).then(function (r) { if (r && (r.completed || r.opened)) done("fb"); }, function () {});
      } else if (phone && navigator.share) {
        navigator.share({ url: link }).then(function () { done("fb"); }, function () {});
      } else {
        openOut("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link));
        done("fb");
      }
      close();
    });
    // Instagram: a post on their own feed (Mark, Dec 8; was a story with a
    // Link sticker, Nov 28). The card is fetched ahead so the share
    // still counts as the person's tap.
    var igFile = null;
    var igPrep = function () {
      if (igFile) return;
      fetch("/share-cards/" + kind + "-ig.png").then(function (r) { return r.blob(); }).then(function (blob) {
        igFile = new File([blob], "nearune.png", { type: "image/png" });
      }).catch(function () {});
    };
    var ig = btn(IG, "Instagram", function () {
      igPrep();
      sharePanelOpen.ig = true;
      renderApp();
    });
    if (sharePanelOpen.ig) {
      igPrep();
      var igGo = h("button", { type: "button", class: "picker-btn share-go", text: t("Open Instagram") });
      // Feed post (Mark, Dec 8): the caption is copied (posts can't have a
      // tappable link, so it names the site and tags @getnearune).
      var igCaption = msg + "\n\n" + t("Get Nearune: nearune.ai") + "\n@getnearune";
      igGo.addEventListener("click", function () {
        copyQuiet(igCaption);
        // App 1.0.6+: the app's own share menu with the card picture, so it
        // goes straight into a story (the web view can't share files itself).
        var NSi = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NearuneShare;
        if (isNativeApp() && NSi && NSi.shareImage) {
          NSi.shareImage({ url: "https://nearune.ai/share-cards/" + kind + "-ig.png" }).then(function (r) { if (r && (r.completed || r.opened)) done("ig"); }, function () {
            openOut(location.origin + "/share-cards/" + kind + "-ig.png");
            alertToast(t("Save the picture, then post it on Instagram. The caption is copied."));
          });
        } else if (igFile && navigator.canShare && navigator.canShare({ files: [igFile] })) {
          navigator.share({ files: [igFile] }).then(function () { done("ig"); }, function () {});
        } else {
          openOut(location.origin + "/share-cards/" + kind + "-ig.png");
          alertToast(t("Save the picture, then post it on Instagram. The caption is copied."));
          done("ig");
        }
        close();
      });
      var steps = h("ol", { class: "share-steps" }, [
        h("li", { text: t("Tap Open Instagram, pick Instagram, then Post.") }),
        h("li", { text: t("Paste the caption. It's already copied, with @getnearune so we can say thanks.") }),
        h("li", { text: t("Tap Share.") }),
      ]);
      var back = h("button", { type: "button", class: "picker-btn", text: t("Back") });
      back.addEventListener("click", function () { sharePanelOpen.ig = false; renderApp(); });
      var igCard = h("div", { class: "picker-card share-card" }, [
        h("h2", { text: t("Post it on your Instagram") }),
        h("img", { src: "/share-cards/" + kind + ".png", alt: "", class: "share-prev small" }),
        steps, igGo, back,
      ]);
      var ovI = h("div", { class: "picker-overlay", style: "z-index:60;" }, [igCard]);
      ovI.addEventListener("click", function (e) { if (e.target === ovI) close(); });
      return ovI;
    }
    var more = btn(MORE, t("More"), function () {
      var full = msg + "\n" + link;
      var NS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NearuneShare;
      if ((iosApp || (isNativeApp() && NS && NS.shareImage)) && NS && NS.share) NS.share({ text: full }).then(function (r) { if (r && (r.completed || r.opened)) done("more"); }, function () {});
      else if (navigator.share) navigator.share({ text: full }).then(function () { done("more"); }, function () {});
      else copyQuiet(full).then(function () { done("more"); alertToast(t("Copied! Paste it anywhere to share.")); });
      close();
    });
    var card = h("div", { class: "picker-card share-card" }, [
      h("h2", { text: t("Share Nearune") }),
      h("img", { src: "/share-cards/" + kind + ".png", alt: "", class: "share-prev" }),
      h("p", { class: "share-msg", text: msg }),
      h("div", { class: "share-row" }, [fb, ig, more]),
      h("p", { class: "share-note", text: t("Your message is copied too, so you can paste it into your post.") }),
    ]);
    var x = h("button", { type: "button", class: "picker-btn", text: t("Not now") });
    x.addEventListener("click", close);
    card.appendChild(x);
    var ov = h("div", { class: "picker-overlay", style: "z-index:60;" }, [card]);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    return ov;
  }
  // The shout-out text follows the room (Mark, Nov 28): first day, streak
  // size, a Make a friend match, different languages or time zones. Never
  // answers, names or cities.
  function shareMessage(n) {
    var nn = function (str) { return t(str).split("{n}").join(String(n)); };
    var main;
    if (state && state.origin === "friend" && n >= 2) main = nn("Got matched with someone new on Nearune, and we've answered together for {n} days.");
    else if (n >= 7) main = nn("{n} days in a row of one question a day on Nearune. Small habit, big difference.");
    else if (n >= 3) main = nn("We've answered one question a day together for {n} days in a row on Nearune.");
    else if (n >= 1) main = t("Just answered our first question together on Nearune.");
    else return t("I'm answering one question a day with someone on Nearune. Two people, one question, each in their own language.");
    var extra = "";
    try {
      var pm = state.people && state.people.mark, pn = state.people && state.people.nikita;
      var la = pm && (pm.language || "English"), lb = pn && (pn.language || "English");
      if (la && lb && String(la).toLowerCase() !== String(lb).toLowerCase()) extra = t("We answer in different languages, and Nearune lets us hear each other in our own.");
      else if (pm && pn && pm.tz && pn.tz) {
        var oa = tzOffsetMin(pm.tz, new Date()), ob = tzOffsetMin(pn.tz, new Date());
        var hrs = oa == null || ob == null ? 0 : Math.round(Math.abs(oa - ob) / 60);
        if (hrs >= 3) extra = t("Our days start {h} hours apart, and we still answer the same question.").split("{h}").join(String(hrs));
      }
    } catch (e) {}
    return extra ? main + " " + extra : main;
  }
  function alertToast(msg) {
    try {
      var el = h("div", { style: "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#2B211B;color:#fff;padding:10px 16px;border-radius:12px;font-size:0.9rem;z-index:99;", text: msg });
      document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2200);
    } catch (e) {}
  }
  // Milestones worth a shout-out: the first day you both answered, then 2
  // and 7 days in a row (2, not 3, since Dec 2: day 3 asks "Become friends?"
  // in Make a friend rooms). Each one is offered once per room on this device.
  function shoutMilestone(info) {
    var n = info.count;
    var first = n === 1 && journalEntries().length === 1;
    var m = first ? 1 : n === 2 || n === 7 || n === 30 || n === 100 ? n : 0;
    if (!m) return null;
    var k = "nearuneShout:" + (ROOM || "main") + ":" + m;
    try { if (localStorage.getItem(k)) return null; } catch (e) {}
    funnelPing("shout_shown");
    var box = h("div", { class: "shout-box" });
    box.appendChild(h("span", { text: "\uD83C\uDF89 " + (m === 1 ? t("Your first day together! Want to tell people about Nearune?") : t("{n} days in a row! Want to give Nearune a shout-out?").split("{n}").join(String(m))) }));
    var go = h("button", { type: "button", class: "shout-go", text: t("Share") });
    go.addEventListener("click", function () { try { localStorage.setItem(k, "shared"); } catch (e) {} shareNearune("milestone", m); renderApp(); });
    var no = h("button", { type: "button", class: "shout-x", "aria-label": t("Close"), text: "\u00D7" });
    no.addEventListener("click", function () { try { localStorage.setItem(k, "dismissed"); } catch (e) {} renderApp(); });
    box.appendChild(go); box.appendChild(no);
    // A little confetti the first time each milestone shows (once per room
    // and milestone on this device; skipped for reduced motion).
    // Fires when the card actually scrolls into view, not on page load.
    var ck = "nearuneConfetti:" + (ROOM || "main") + ":" + m;
    var seen = false;
    try { seen = !!localStorage.getItem(ck); } catch (e) { seen = true; }
    if (!seen && window.IntersectionObserver) {
      var io = new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          if (!en.isIntersecting) return;
          io.disconnect();
          try { if (localStorage.getItem(ck)) return; localStorage.setItem(ck, "1"); } catch (e) { return; }
          setTimeout(function () { confettiBurst(box); }, 150);
        });
      }, { threshold: 0.6 });
      setTimeout(function () { io.observe(box); }, 0);
    }
    return box;
  }
  function confettiBurst(anchor) {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
      var cv = document.createElement("canvas");
      var dpr = window.devicePixelRatio || 1;
      cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr;
      cv.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:200;";
      document.body.appendChild(cv);
      var ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
      var colors = ["#A8522A", "#E8A87C", "#F4C95D", "#7C8F63", "#6FA8DC", "#D96C8A"];
      var ox = r.left + r.width / 2, oy = r.top + r.height / 2, parts = [];
      for (var i = 0; i < 90; i++) {
        var a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 7;
        parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length] });
      }
      var start = Date.now();
      (function frame() {
        var tt = Date.now() - start;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        parts.forEach(function (p) {
          p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
          ctx.save(); ctx.globalAlpha = Math.max(0, 1 - tt / 1800); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
        });
        if (tt < 1800) requestAnimationFrame(frame); else cv.remove();
      })();
    } catch (e) {}
  }
  function celebrateBanner() {
    if (!state || !state.answers) return null;
    var b = shoutMilestone(streakInfo());
    if (b) b.className = "shout-box celebrate-banner";
    return b;
  }
  function streakCard() {
    var info = streakInfo();
    var dots = h("div", { class: "streak-dots" });
    info.last7.forEach(function (d) { dots.appendChild(h("span", { class: "streak-dot" + (d.done ? " filled" : "") })); });
    var label = info.count === 0 ? t("Answer today to start a new streak.") : t("You've both shown up");
    var text = h("div", { class: "streak-text" }, [
      document.createTextNode(label + " "),
      info.count > 0 ? h("strong", { text: t(info.count === 1 ? "{n} day" : "{n} days").split("{n}").join(String(info.count)) }) : null,
      info.count > 0 ? document.createTextNode(" " + t("in a row.")) : null
    ]);
    var shareLink = null;
    if (info.count > 0) {
      shareLink = h("button", { type: "button", class: "shout-link", text: "\uD83D\uDCE3 " + t("Share Nearune") });
      shareLink.addEventListener("click", function () { shareNearune("streak", info.count); });
    }
    return h("div", { class: "streak-card" }, [text, dots, voiceBadges(), shareLink]);
  }

  function journalSection() {
    var wrap = h("div", {});
    var toggle = h("button", { class: "journal-toggle" + (journalOpen ? " open" : ""), html: '<span class="chevron">›</span><span>' + t(journalOpen ? "Hide" : "Look back at past days") + "</span>" });
    toggle.addEventListener("click", function () { journalOpen = !journalOpen; renderApp(); });
    wrap.appendChild(toggle);
    if (journalOpen) {
      var entries = journalEntries();
      var list = h("div", { class: "journal" });
      if (entries.length === 0) {
        list.appendChild(h("p", { class: "journal-empty", text: t("Nothing yet — your first shared day will show up here.") }));
      } else {
        entries.forEach(function (key) {
          var entry = state.answers[key];
          var entryDiv = h("div", { class: "journal-entry" }, [
            h("div", { class: "journal-date", text: t(formatDateLabel(key)) }),
            h("p", { class: "journal-q", text: questionForKey(key) }),
            uiTranslateBlock(questionForKey(key), viewerKey ? otherKeyOf(viewerKey) : null)
          ]);
          ["mark", "nikita"].forEach(function (pKey) {
            if (pKey === viewerKey && editingEntry === key) { entryDiv.appendChild(ownAnswerEditor(key)); return; }
            var line = h("p", { class: "journal-a" }, [h("b", { text: personName(pKey) + ": " }), document.createTextNode(entry[pKey].text)]);
            if (pKey === viewerKey) {
              var ebtn = h("button", { class: "edit-btn", text: t("Edit") });
              ebtn.style.marginLeft = "8px";
              ebtn.addEventListener("click", function () { startEdit(key); });
              line.appendChild(ebtn);
            }
            entryDiv.appendChild(line);
            entryDiv.appendChild(translateBlock(entry[pKey].text, langCodeFor(otherKeyOf(pKey)), langCodeFor(pKey), pKey, true));
          });
          entryDiv.appendChild(commentsBlock(key));
          list.appendChild(entryDiv);
        });
      }
      wrap.appendChild(list);
    }
    return wrap;
  }

  // --- Push notifications ---------------------------------------------

  // True inside the native iOS app shell (Capacitor injects 'window.Capacitor'
  // into every page it loads, even a remote URL like this one — no bundling
  // or import needed to reach it from here).
  function isNativeApp() {
    try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) { return false; }
  }

  // "android" inside the Android app shell, otherwise "ios" / "web".
  function nativePlatform() {
    try { return (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform()) || ""; } catch (e) { return ""; }
  }

  function pushSupported() {
    // The native app doesn't have the Web Push API (WKWebView never does),
    // but it has its own native path via the PushNotifications plugin below.
    return isNativeApp() || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var rawData = atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  // Pushes the shared "how many of you two still need to answer today"
  // count (0/1/2) to this tab's own icon — the same number both of your
  // devices show, regardless of which of you has or hasn't answered. Works
  // while the app is open; the service worker handles it the rest of the
  // time via incoming pushes.
  var lastNativeBadgeSync = 0;
  function nativeBadgeSync() {
    // Native app has no client-side badge API, so ask the server to push the
    // true count to this device (rate-limited here and on the server).
    if (!isNativeApp() || !viewerKey) return;
    var now = Date.now();
    if (now - lastNativeBadgeSync < 30000) return;
    lastNativeBadgeSync = now;
    try {
      fetch(RP + "/api/badge-sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey }) }).catch(function () {});
    } catch (e) {}
  }

  function syncAppBadge() {
    nativeBadgeSync();
    if (!("setAppBadge" in navigator)) return;
    var today = todayKeyStr();
    var count = unansweredCountLocal(today);
    try {
      if (count > 0) navigator.setAppBadge(count); else navigator.clearAppBadge();
    } catch (e) {}
  }

  function todayKeyStr() {
    // Mirrors the server's date key (falls back to local date if state
    // hasn't loaded a puzzle date hint yet — the server is the source of
    // truth either way since /api/state is polled continuously).
    var keys = Object.keys(state.answers || {}).sort();
    var latest = keys.length ? keys[keys.length - 1] : null;
    var d = new Date();
    var iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    return latest && latest >= iso ? latest : iso;
  }

  // How many of the two of you (0/1/2) haven't answered the given day's
  // question yet — mirrors the server's unansweredCount in util.ts.
  function unansweredCountLocal(key) {
    var a = state.answers && state.answers[key];
    var n = 0;
    if (!a || !a.mark || !a.mark.text) n++;
    if (!a || !a.nikita || !a.nikita.text) n++;
    return n;
  }

  // Fetches the VAPID key and registers the service worker ahead of time
  // (neither needs a user gesture), so enablePush() below has as little as
  // possible to do between the tap and the permission-gated subscribe call.
  function warmPush() {
    if (!pushSupported() || isNativeApp()) return; // nothing to pre-warm on the native path
    if (!vapidKeyCache) {
      fetch(RP + "/api/push-public-key")
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d.configured && d.key) vapidKeyCache = d.key; })
        .catch(function () {});
    }
    if (!swRegistrationCache) {
      navigator.serviceWorker.register(RP + "/sw.js")
        .then(function (reg) { swRegistrationCache = reg; })
        .catch(function () {});
    }
  }

  // quiet: called on its own (not from a tap) for a phone that already
  // allowed notifications in another room. It never shows the phone's
  // permission question and never shows an error.
  async function enablePush(quiet) {
    if (!pushSupported() || !viewerKey) return;
    if (!quiet) { pushState = "busy"; pushError = ""; renderApp(); }
    if (isNativeApp()) {
      try {
        var PN = window.Capacitor.Plugins.PushNotifications;
        // Android 8+ needs a notification channel before a push can show.
        if (nativePlatform() === "android") {
          try { await PN.createChannel({ id: "nearune", name: "Nearune", description: "Daily question and partner updates", importance: 4, visibility: 1 }); } catch (e) {}
        }
        var perm = quiet ? await PN.checkPermissions() : await PN.requestPermissions();
        if (perm.receive !== "granted") {
          if (quiet) { pushState = "off"; return; }
          nrTrack("notif_blocked");
          pushState = "off";
          pushError = nativePlatform() === "android"
            ? t("Notifications are blocked for this app — enable them in Android Settings → Apps → Nearune → Notifications, then try again.")
            : t("Notifications are blocked for this app — enable them in iPhone Settings → Notifications → Nearune, then try again.");
          renderApp(); return;
        }
        await new Promise(function (resolve, reject) {
          var settled = false;
          var timeoutId = setTimeout(function () {
            if (settled) return; settled = true;
            reject(new Error(nativePlatform() === "android" ? "Timed out waiting for Google to register this device for push (no response after 45s)." : "Timed out waiting for Apple to register this device for push (no response after 45s)."));
          }, 45000);
          PN.addListener("registration", function (token) {
            if (settled) return; settled = true;
            clearTimeout(timeoutId);
            fetch(RP + "/api/push-subscribe", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ who: viewerKey, subscription: { kind: (nativePlatform() === "android" ? "fcm" : "apns"), token: token.value } })
            }).then(function () { resolve(); }).catch(reject);
          });
          PN.addListener("registrationError", function (err) {
            if (settled) return; settled = true;
            clearTimeout(timeoutId);
            reject(err);
          });
          PN.register();
        });
        pushState = "on";
        nrTrack(quiet ? "notif_carried" : "notif_allowed");
        try { localStorage.setItem(PUSH_LS_KEY, "on"); } catch (e) {}
        syncAppBadge();
      } catch (e) {
        pushState = "off";
        if (!quiet) pushError = t("Couldn't enable reminders") + ": " + ((e && e.message) || String(e));
      }
      renderApp();
      return;
    }
    if (quiet && !(window.Notification && Notification.permission === "granted")) return;
    try {
      var keyStr = vapidKeyCache;
      if (!keyStr) {
        var keyRes = await fetch(RP + "/api/push-public-key");
        var keyData = await keyRes.json();
        if (!keyData.configured || !keyData.key) {
          pushState = "off"; pushError = t("Push isn't set up on the server yet."); renderApp(); return;
        }
        keyStr = keyData.key;
      }
      var reg = swRegistrationCache || await navigator.serviceWorker.register(RP + "/sw.js");
      // This is the one call that needs to still be "attached" to your tap —
      // everything above was pre-warmed on page load specifically so this
      // is the first (and only) real wait after tapping.
      var sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(keyStr) });
      await fetch(RP + "/api/push-subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: viewerKey, subscription: sub.toJSON() })
      });
      pushState = "on";
      nrTrack(quiet ? "notif_carried" : "notif_allowed");
      try { localStorage.setItem(PUSH_LS_KEY, "on"); } catch (e) {}
      syncAppBadge();
    } catch (e) {
      pushState = "off";
      if (quiet) { renderApp(); return; }
      // NotAllowedError: permission denied (either just now, or a past
      // denial iOS won't re-prompt for — Settings > Notifications is the
      // only way back in that case). Anything else is a real bug.
      if (e && e.name === "NotAllowedError") {
        nrTrack("notif_blocked");
        pushError = t("Notifications are blocked for this app — enable them in iPhone Settings → Notifications → Nearune, then try again.");
      } else {
        pushError = t("Couldn't enable reminders") + ": " + ((e && e.message) || String(e));
      }
    }
    renderApp();
  }

  async function disablePush() {
    if (!viewerKey) return;
    pushState = "busy"; renderApp();
    try {
      // Native: there's no OS-level "unregister" call worth making here —
      // telling the server to stop sending (below) is what actually matters.
      if (!isNativeApp() && "serviceWorker" in navigator) {
        var reg = await navigator.serviceWorker.getRegistration(RP + "/sw.js");
        if (reg) {
          var sub = await reg.pushManager.getSubscription();
          if (sub) await sub.unsubscribe();
        }
      }
      await fetch(RP + "/api/push-unsubscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: viewerKey })
      });
    } catch (e) {}
    pushState = "off";
    // "off" (not just removed) so carryPush() never turns it back on by itself.
    try { localStorage.setItem(PUSH_LS_KEY, "off"); } catch (e) {}
    renderApp();
  }

  function formatShortDate(key) {
    var d = new Date(keyToUtcMs(key) + 12 * 3600000);
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(d);
  }

  function openTravelForm() {
    var my = state.people && state.people[viewerKey];
    travelDraft = {
      location: (my && my.travelLocation) || "",
      from: (my && my.travelFrom) || "",
      until: (my && my.travelUntil) || "",
      showEarly: my && my.travelLocation ? !!my.travelShowEarly : true,
      language: (my && (my.travelLanguage || my.language)) || "English",
      cityLanguage: "",
      isTravel: true,
    };
    travelError = "";
    travelFormOpen = true;
    locCityError = ""; locCityBlocks = false;
    travelDraft.languageTouched = true;
    renderApp();
  }
  function cancelTravelForm() {
    travelFormOpen = false;
    renderApp();
  }
  async function saveTravelForm() {
    var location = travelDraft.location.trim();
    if (!location) { travelError = t("Enter a city, or use Back home to clear it."); renderApp(); return; }
    if (locCityBlocks) { travelError = locCityError; renderApp(); return; }
    if (travelDraft.from && travelDraft.until && travelDraft.until < travelDraft.from) { travelError = t("The return date can't be before the start date."); renderApp(); return; }
    if (travelDraft.until && travelDraft.until < dateKey(new Date())) { travelError = t("The return date is already past."); renderApp(); return; }
    travelBusy = true; travelError = ""; renderApp();
    try {
      await api("/api/travel", {
        who: viewerKey,
        location: location,
        from: travelDraft.from,
        until: travelDraft.until,
        showEarly: !!(travelDraft.from && travelDraft.showEarly),
        language: travelDraft.language || "",
      });
      travelFormOpen = false;
    } catch (e) { travelError = e && e.code === "region_unavailable" ? t("Nearune isn't available in that location.") : e && e.code === "city_required" ? t("Please enter a city, not just a state or country (for example, Los Angeles, CA).") : t("Something went wrong — try again."); }
    travelBusy = false;
    renderApp();
  }
  async function clearTravel() {
    travelBusy = true; travelError = ""; renderApp();
    try {
      await api("/api/travel", { who: viewerKey, location: "", from: "", until: "" });
      travelFormOpen = false;
    } catch (e) { travelError = t("Something went wrong — try again."); }
    travelBusy = false;
    renderApp();
  }
  // The "set a location" link's label, covering four states: no travel set,
  // travel already in effect (optionally with a return date), travel
  // scheduled for a future date (not visible to your partner yet), and that
  // same scheduled case with the early-heads-up opted in. Kept as distinct
  // full strings (rather than splicing a fragment into one template)
  // because tTemplate's translation pass runs on the whole template text.
  function travelStatusLabel(my, today) {
    if (!my.travelLocation) return t("✈️ Traveling? Set a location");
    if (my.travelUntil && my.travelUntil < today) return t("✈️ Traveling? Set a location");
    if (!my.travelFrom && !travelActive(my, today)) return t("✈️ Traveling? Set a location");
    if (travelActive(my, today)) {
      return my.travelUntil
        ? tTemplate("✈️ Showing as traveling to {place} until {date} — edit", { place: my.travelLocation, date: formatShortDate(my.travelUntil) })
        : tTemplate("✈️ Showing as traveling to {place} — edit", { place: my.travelLocation });
    }
    if (my.travelUntil) {
      return my.travelShowEarly
        ? tTemplate("✈️ Traveling to {place} from {from} to {until} (your partner sees it 2 days early) — edit", { place: my.travelLocation, from: formatShortDate(my.travelFrom), until: formatShortDate(my.travelUntil) })
        : tTemplate("✈️ Traveling to {place} from {from} to {until} — edit", { place: my.travelLocation, from: formatShortDate(my.travelFrom), until: formatShortDate(my.travelUntil) });
    }
    return my.travelShowEarly
      ? tTemplate("✈️ Traveling to {place} from {from} (your partner sees it 2 days early) — edit", { place: my.travelLocation, from: formatShortDate(my.travelFrom) })
      : tTemplate("✈️ Traveling to {place} from {from} — edit", { place: my.travelLocation, from: formatShortDate(my.travelFrom) });
  }
  // Lets you temporarily tell your PARTNER's weather/local-lore widgets and
  // clock to show a travel city instead of your home location — see
  // effectiveLocation/effectiveTz in util.ts. Everything about YOUR OWN
  // screen (your clock, timezone, daily rollover) stays on your real
  // registered location. Travel can start immediately or be scheduled
  // ahead of time via the "Starts" date, and — once scheduled — optionally
  // shown to your partner a couple of days before it actually starts.
  var milBusy = false;
  var travelLangHintEl = null;
  function updateTravelLangHint() {
    var el = travelLangHintEl;
    if (!el || !document.body.contains(el)) return;
    el.innerHTML = "";
    var cl = travelDraft.cityLanguage;
    if (cl && cl !== travelDraft.language) {
      var b = h("button", { class: "mini-btn ghost", text: tTemplate("Use {lang} while traveling", { lang: cl }) });
      b.addEventListener("click", function () {
        travelDraft.language = cl;
        if (lastLangSelectEl && document.body.contains(lastLangSelectEl)) lastLangSelectEl.value = cl;
        updateTravelLangHint();
      });
      el.appendChild(b);
    }
    var me = state.people && state.people[viewerKey];
    if (me && me.language && travelDraft.language && me.language !== travelDraft.language) {
      el.appendChild(h("p", { class: "puzzle-guess-note", text: tTemplate("Nearune switches back to {home} when you tap Back home or your return date passes.", { home: me.language }) }));
    }
  }
  function travelBlock() {
    var my = state.people && state.people[viewerKey];
    if (!my) return null;
    if (friendFirstPending()) return null; // after their first answer
    // Live-sky look: "Traveling?" always shows; military time sits behind
    // the ⋯ button (unless it's already on).
    var today = dateKey(new Date());
    var wrap = h("div", {});
    if (travelFormOpen) {
      var card = h("div", { class: "edit-form travel-card" });
      card.appendChild(h("p", { class: "puzzle-guess-note", text: t("Set where you're traveling — your partner's weather, local-story line and clock will show this instead of home. Leave \"Starts\" blank to begin right away, or pick a future date to schedule it ahead.") }));
      var fields = h("div", { class: "puzzle-setup" });
      lastLocInputEl = textField(travelDraft.location, "City you're traveling to (e.g. Paris, FR)", function (v) { travelDraft.location = v; suggestLanguageFromLocation(travelDraft, v); });
      fields.appendChild(lastLocInputEl);
      fields.appendChild(makeLocButton(travelDraft, true));
      fields.appendChild(makeLocNote());
      fields.appendChild(makeLocChoices());
      // Language while traveling: starts as their own language; when the
      // trip city speaks something else, a one-tap "Use French" shows.
      fields.appendChild(h("div", { class: "travel-until-row" }, [
        h("span", { class: "travel-until-label", text: t("Language while you're there") }),
        languageSelectField(travelDraft.language, function (v) { travelDraft.language = v; updateTravelLangHint(); }),
      ]));
      travelLangHintEl = h("div", { class: "travel-lang-hint" });
      fields.appendChild(travelLangHintEl);
      updateTravelLangHint();
      var fromInput = document.createElement("input");
      fromInput.type = "date";
      fromInput.value = travelDraft.from;
      fromInput.addEventListener("change", function () { travelDraft.from = fromInput.value; renderApp(); });
      fields.appendChild(h("div", { class: "travel-until-row" }, [
        h("span", { class: "travel-until-label", text: t("Starts (optional)") }),
        fromInput,
      ]));
      var dateInput = document.createElement("input");
      dateInput.type = "date";
      dateInput.value = travelDraft.until;
      dateInput.addEventListener("input", function () { travelDraft.until = dateInput.value; });
      fields.appendChild(h("div", { class: "travel-until-row" }, [
        h("span", { class: "travel-until-label", text: t("Return date (optional)") }),
        dateInput,
      ]));
      // Only meaningful when travel is scheduled for a future date — lets
      // your partner see it a couple of days ahead instead of right on
      // the morning it starts.
      if (travelDraft.from && travelDraft.from > today) {
        var earlyRow = h("label", { class: "travel-until-row" });
        var earlyCheckbox = document.createElement("input");
        earlyCheckbox.type = "checkbox";
        earlyCheckbox.checked = !!travelDraft.showEarly;
        earlyCheckbox.addEventListener("change", function () { travelDraft.showEarly = earlyCheckbox.checked; });
        earlyRow.appendChild(earlyCheckbox);
        earlyRow.appendChild(h("span", { class: "travel-until-label", text: t("Let your partner see this 2 days early") }));
        fields.appendChild(earlyRow);
      }
      card.appendChild(fields);
      if (travelError) card.appendChild(h("p", { class: "puzzle-guess-note", text: travelError }));
      var actions = h("div", { class: "edit-actions" });
      var cancel = h("button", { class: "mini-btn ghost", text: t("Cancel") });
      cancel.addEventListener("click", cancelTravelForm);
      actions.appendChild(cancel);
      if (my.travelLocation) {
        var clearBtn = h("button", { class: "mini-btn ghost", text: travelBusy ? t("Working…") : t("Back home") });
        clearBtn.disabled = travelBusy;
        clearBtn.addEventListener("click", clearTravel);
        actions.appendChild(clearBtn);
      }
      var save = h("button", { class: "mini-btn primary", text: travelBusy ? t("Working…") : t("Save") });
      save.disabled = travelBusy;
      save.addEventListener("click", saveTravelForm);
      actions.appendChild(save);
      card.appendChild(actions);
      wrap.appendChild(card);
    } else {
      var row = h("div", { class: "switch-row top-action-row" });
      var link = h("button", { class: "switch-link", text: travelStatusLabel(my, today) });
      link.addEventListener("click", openTravelForm);
      row.appendChild(link);
      wrap.appendChild(row);
      var milOn = !!my.military;
      if (skyMode() && !skyMoreOpen && !milOn) return wrap;
      var milRow2 = h("div", { class: "switch-row top-action-row" });
      var milLink = h("button", { class: "switch-link", text: milBusy ? t("Working…") : milOn ? t("🎖️ Military time is on — turn off") : t("🎖️ In the military? Show my clock in military time") });
      milLink.disabled = milBusy;
      milLink.addEventListener("click", async function () {
        milBusy = true; renderApp();
        try { await api("/api/military", { who: viewerKey, on: !milOn }); } catch (e) {}
        milBusy = false; renderApp();
      });
      milRow2.appendChild(milLink);
      wrap.appendChild(milRow2);
    }
    return wrap;
  }

  // Always rendered (whenever push itself is supported) — the label and
  // action flip with the actual current state, rather than the row just
  // disappearing once reminders are on: "Enable reminders" turns them on
  // when they're off, "Disable reminders" turns them off when they're on.
  function pushToggleRow() {
    if (!pushSupported() || !viewerKey) return null;
    var wrap = h("div", {});
    // Plain switch-row styling (no top-action-row pill card) now that this
    // sits at the bottom of the page among the other plain links, rather
    // than up top against the weather gradient where top-action-row's
    // solid-background card was needed for contrast.
    var row = h("div", { class: "switch-row" });
    var label = pushState === "busy" ? t("Working…") : pushState === "on" ? t("Disable reminders") : t("Enable reminders");
    var btn = h("button", { class: "switch-link", text: label });
    btn.disabled = pushState === "busy";
    btn.addEventListener("click", function () { if (pushState === "on") disablePush(); else enablePush(); });
    row.appendChild(btn);
    wrap.appendChild(row);
    if (pushError) wrap.appendChild(h("p", { class: "offline-note", text: pushError }));
    return wrap;
  }

  // One tidy footer for every screen: room actions, then Privacy / Terms /
  // Support, then the quieter account actions (Block, Delete my data).
  function footSepEl() { return h("span", { class: "foot-sep", text: "·" }); }
  function footerLinks(opts) {
    opts = opts || {};
    var wrap = h("div", { class: "foot-links" });
    if (opts.room) {
      var room = h("div", { class: "switch-row foot-group" });
      var link = h("button", { class: "switch-link", text: tTemplate("Not {name}? Switch", { name: personName(viewerKey) }) });
      link.addEventListener("click", function () {
        viewerKey = null;
        previewKey = null;
        weatherExpanded = false;
        try { localStorage.removeItem(VIEWER_LS_KEY); } catch (e) {}
        renderApp();
      });
      room.appendChild(link);
      room.appendChild(h("a", { class: "switch-link", href: "/home", text: t("My rooms") }));
      room.appendChild(h("a", { class: "switch-link", href: "/new", text: t("Start Nearune with someone else") }));
      wrap.appendChild(room);
    }
    var legal = h("div", { class: "switch-row foot-group" });
    legal.appendChild(h("a", { class: "switch-link", href: "/privacy", text: t("Privacy") }));
    legal.appendChild(footSepEl());
    legal.appendChild(h("a", { class: "switch-link", href: "/terms", text: t("Terms") }));
    legal.appendChild(footSepEl());
    legal.appendChild(h("a", { class: "switch-link", href: "/support", text: t("Support") }));
    wrap.appendChild(legal);
    var quiet = h("div", { class: "switch-row foot-group foot-quiet" });
    if (opts.block && viewerKey && state.people && state.people[otherKeyOf(viewerKey)] && state.people[otherKeyOf(viewerKey)].confirmed) {
      var blockLink = h("button", { class: "switch-link", type: "button", text: isBlocked() ? tTemplate("Unblock {name}", { name: personName(otherKeyOf(viewerKey)) }) : tTemplate("Block {name}", { name: personName(otherKeyOf(viewerKey)) }) });
      blockLink.addEventListener("click", function () { setBlocked(!isBlocked()); });
      quiet.appendChild(blockLink);
      quiet.appendChild(footSepEl());
    }
    var leaveBtn = state && state.origin === "friend" ? null : leaveRoomButton();
    if (leaveBtn) { quiet.appendChild(leaveBtn); quiet.appendChild(footSepEl()); }
    var deleteLink = h("button", { class: "switch-link", text: t("Delete my data") });
    deleteLink.addEventListener("click", function () { showDeleteConfirm = true; deleteConfirmText = ""; deleteError = ""; renderApp(); });
    quiet.appendChild(deleteLink);
    wrap.appendChild(quiet);
    return wrap;
  }

  function switchRow() {
    return settingsButtonRow();
  }
  // Nov 26 (Mark): the pile of small links at the bottom of the room
  // (reminders, switch, my rooms, start with someone else, privacy, terms,
  // support, block, leave, delete) now lives in one Settings sheet.
  function settingsButtonRow() {
    var row = h("div", { class: "settings-open-row" });
    var b = h("button", { type: "button", class: "settings-open", text: "\u2699\uFE0F " + t("Settings") });
    b.addEventListener("click", function () { settingsOpen = true; renderApp(); try { window.scrollTo(0, 0); } catch (e) {} });
    row.appendChild(b);
    return row;
  }
  // "Anya switched to Deep questions, starting tomorrow." for the other
  // person, until they tap OK (or the change has taken effect for 2 days).
  // Question depth on the Today tab (Mark, Dec 1): three small buttons
  // under today's question, same choice as in Settings, from tomorrow on.
  function depthTodayRow() {
    if (!state || !viewerKey || !depthAllowed()) return null;
    var me = state.people && state.people[viewerKey];
    var other = state.people && state.people[otherKeyOf(viewerKey)];
    if (!me || !me.confirmed || !other || !other.confirmed) return null;
    var now = depthNext();
    var row = h("div", { class: "depth-today" });
    row.appendChild(h("span", { class: "depth-today-label", text: t("Tomorrow's questions") }));
    var chips = h("div", { class: "depth-today-chips" });
    [["light", t("Light")], ["everyday", t("Everyday")], ["deep", t("Deep")]].forEach(function (o) {
      var b = h("button", { type: "button", class: "depth-chip" + (o[0] === now ? " on" : ""), text: o[1] });
      b.addEventListener("click", function () {
        if (o[0] === now) return;
        nrTrack("depth_today_" + o[0]);
        fetch(RP + "/api/question-depth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, level: o[0] }) })
          .then(function (r) { return r.json(); }).then(function (d) { if (d && d.people) { state = d; renderApp(); } }).catch(function () {});
      });
      chips.appendChild(b);
    });
    row.appendChild(chips);
    return row;
  }
  function depthNoteCard() {
    var ch = (state && state.depthChanges) || [];
    if (!ch.length || !viewerKey) return null;
    var last = ch[ch.length - 1];
    if (last.by === viewerKey) return null;
    var seenKey = "nearuneDepthSeen:" + ROOM;
    var seen = "";
    try { seen = localStorage.getItem(seenKey) || ""; } catch (e) {}
    if (seen === last.at) return null;
    if (state.todayKey && keyToUtcMs(state.todayKey) - keyToUtcMs(last.from) > 2 * DAY_MS) return null;
    var label = last.level === "deep" ? t("Deep") : last.level === "light" ? t("Light") : t("Everyday");
    var started = state.todayKey && state.todayKey >= last.from;
    var msg = tTemplate(started ? "{name} switched your questions to {level}." : "{name} switched your questions to {level}, starting tomorrow.", { name: personName(last.by), level: label });
    var ok = h("button", { type: "button", class: "depth-ok", text: t("OK") });
    ok.addEventListener("click", function () { try { localStorage.setItem(seenKey, last.at); } catch (e) {} renderApp(); });
    return h("div", { class: "card depth-note" }, [h("span", { text: msg }), ok]);
  }
  function setRow(label, onClick, opts) {
    opts = opts || {};
    var el = opts.href ? h("a", { class: "set-row" + (opts.danger ? " danger" : ""), href: opts.href }) : h("button", { type: "button", class: "set-row" + (opts.danger ? " danger" : "") });
    el.appendChild(h("span", { text: label }));
    var endText = opts.end === undefined ? "\u203A" : opts.end;
    if (endText) el.appendChild(h("span", { class: "set-row-end", text: endText }));
    if (onClick) el.addEventListener("click", onClick);
    return el;
  }
  function setGroup(title, rows) {
    rows = rows.filter(Boolean);
    if (!rows.length) return null;
    var g = h("div", { class: "set-group" });
    if (title) g.appendChild(h("div", { class: "set-group-title", text: title }));
    var box = h("div", { class: "set-box" });
    rows.forEach(function (r) { box.appendChild(r); });
    g.appendChild(box);
    return g;
  }
  function settingsSheet() {
    var wrap = h("div", { class: "settings-sheet" });
    var top = h("div", { class: "settings-top" });
    top.appendChild(h("h2", { text: t("Settings") }));
    var done = h("button", { type: "button", class: "settings-done", text: t("Done") });
    done.addEventListener("click", function () { settingsOpen = false; renderApp(); });
    top.appendChild(done);
    wrap.appendChild(top);
    var me = viewerKey && state.people && state.people[viewerKey];
    var other = viewerKey && state.people && state.people[otherKeyOf(viewerKey)];
    var otherOn = !!(other && other.confirmed);
    // You
    var pushRow = null;
    if (pushSupported() && viewerKey) {
      pushRow = setRow(t("Reminders"), function () { if (pushState === "on") disablePush(); else if (pushState !== "busy") enablePush(); },
        { end: pushState === "busy" ? t("Working…") : pushState === "on" ? t("On") : t("Off") });
    }
    var sw = me ? setRow(tTemplate("Not {name}? Switch", { name: personName(viewerKey) }), function () {
      settingsOpen = false; viewerKey = null; previewKey = null; weatherExpanded = false;
      try { localStorage.removeItem(VIEWER_LS_KEY); } catch (e) {}
      renderApp();
    }) : null;
    var shareRow = setRow("\uD83D\uDCE3 " + t("Share Nearune"), function () { settingsOpen = false; shareNearune("settings", streakInfo().count); });
    var youG = setGroup(t("You"), [pushRow, sw, shareRow]);
    if (youG) wrap.appendChild(youG);
    if (pushError) wrap.appendChild(h("p", { class: "offline-note", text: pushError }));
    // Buttons and labels: own language, English, or both (only for people
    // whose language isn't English).
    var ownLang = myUiLang();
    if (me && ownLang) {
      var ownName = ownLang;
      try { ownName = new Intl.DisplayNames([ownLang], { type: "language" }).of(ownLang) || ownLang; } catch (e) {}
      var curMode = myUiMode();
      var pick = function (mode) {
        return function () {
          if (mode === curMode) return;
          me.uiLang = mode; renderApp();
          fetch(RP + "/api/ui-lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, mode: mode }) })
            .then(function (r) { return r.json(); }).then(function (d) { if (d && d.people) { state = d; renderApp(); } }).catch(function () {});
        };
      };
      wrap.appendChild(setGroup(t("Buttons and labels"), [
        setRow(ownName, pick("own"), { end: curMode === "own" ? "\u2713" : "" }),
        setRow("English", pick("en"), { end: curMode === "en" ? "\u2713" : "" }),
        setRow(ownName + " + English", pick("both"), { end: curMode === "both" ? "\u2713" : "" })
      ]));
    }
    // Question depth (Mark, Dec 1): for this room, from tomorrow on.
    if (me && me.confirmed && depthAllowed()) {
      var depthNow = depthNext();
      var pickDepth = function (level) {
        return function () {
          if (level === depthNow) return;
          fetch(RP + "/api/question-depth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who: viewerKey, level: level }) })
            .then(function (r) { return r.json(); }).then(function (d) { if (d && d.people) { state = d; renderApp(); } }).catch(function () {});
        };
      };
      var dEnd = function (level) { return level === depthNow ? "\u2713" : ""; };
      var dg = setGroup(t("Question depth"), [
        setRow(t("Light: fun and easy"), pickDepth("light"), { end: dEnd("light") }),
        setRow(t("Everyday"), pickDepth("everyday"), { end: dEnd("everyday") }),
        setRow(t("Deep: more personal"), pickDepth("deep"), { end: dEnd("deep") })
      ]);
      if (dg) {
        dg.appendChild(h("p", { class: "set-note", text: t("For this room, starting tomorrow. You'll both get the same questions.") }));
        wrap.appendChild(dg);
      }
    }
    // Your Nearune apps (Nearune Connect, src/nearune-connect.ts): Nearune's
    // sibling apps in one place, connected or not (Mark, Dec 17).
    var appsG = setGroup(t("Your Nearune apps"), nearuneAppRows());
    if (appsG) wrap.appendChild(appsG);
    // Rooms
    wrap.appendChild(setGroup(t("Rooms"), [
      setRow(t("My rooms"), null, { href: "/home" }),
      setRow(t("Start Nearune with someone else"), null, { href: "/new" })
    ]));
    // Safety
    var blockRow = otherOn ? setRow(isBlocked() ? tTemplate("Unblock {name}", { name: personName(otherKeyOf(viewerKey)) }) : tTemplate("Block {name}", { name: personName(otherKeyOf(viewerKey)) }),
      function () { setBlocked(!isBlocked()); }) : null;
    var leaveRow = state && state.origin !== "friend" && ROOM ? setRow(t("Leave room"), function () { settingsOpen = false; leaveRoomLocal(); }) : null;
    var safeG = setGroup(t("Safety"), [blockRow, leaveRow]);
    if (safeG) wrap.appendChild(safeG);
    // Help
    wrap.appendChild(setGroup(t("Help"), [
      setRow(t("Send feedback or report a concern"), function () { settingsOpen = false; renderApp(); feedbackSheet(); }),
      setRow(t("Support"), null, { href: "/support" }),
      setRow(t("Privacy"), null, { href: "/privacy" }),
      setRow(t("Terms"), null, { href: "/terms" })
    ]));
    // Delete, last and on its own
    wrap.appendChild(setGroup("", [setRow(t("Delete my data"), function () {
      settingsOpen = false; showDeleteConfirm = true; deleteConfirmText = ""; deleteError = ""; renderApp();
    }, { danger: true, end: "" })]));
    return wrap;
  }

  function scrollToPart(sel) {
    setTimeout(function () { var c = document.querySelector(sel); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: "smooth", block: "center" }); }, 80);
  }
  function viciniStoreLink() {
    var ua = navigator.userAgent || "";
    if (/iphone|ipad|ipod/i.test(ua)) return "https://apps.apple.com/app/id6847483819";
    if (/android/i.test(ua)) return "https://play.google.com/store/apps/details?id=ai.nearune.vicini";
    return "/vicini";
  }
  function nearuneAppRows() {
    if (!viewerKey) return [];
    var rows = [];
    var albaLinked = !!(state && state.albaLinked && state.albaLinked[viewerKey]);
    if (albaLinked || !albaHiddenHere()) {
      rows.push(albaLinked || albaLinkOn
        ? setRow("Alba", function () { settingsOpen = false; setActiveTab("today"); renderApp(); scrollToPart(".theme-song"); }, { end: albaLinked ? t("Connected") + " \u203A" : t("Connect") + " \u203A" })
        : setRow("Alba", null, { href: albaStoreLink(), end: t("Get") + " \u203A" }));
    }
    if (vicini && vicini.on) {
      var vEnd = vicini.connected ? t("Connected") : vicini.group && vicini.group.mine ? vicini.group.name : t("Open");
      rows.push(setRow("Vicini", function () { settingsOpen = false; setActiveTab("local"); renderApp(); scrollToPart("#viciniCard"); }, { end: vEnd + " \u203A" }));
    } else {
      rows.push(setRow("Vicini", null, { href: viciniStoreLink(), end: t("Get") + " \u203A" }));
    }
    return rows;
  }
  function deleteConfirmScreen() {
    var card = h("div", { class: "card" }, [
      h("div", { class: "eyebrow" }, [h("span", { text: t("Delete this room") })]),
      h("p", { class: "question", text: t("This permanently deletes everything in this room — both people's answers, photos, and puzzle progress. It can't be undone, and it deletes it for both of you, not just you.") }),
      h("p", { class: "puzzle-guess-note", text: t("Type DELETE below to confirm.") })
    ]);
    var input = document.createElement("input");
    input.type = "text"; input.value = deleteConfirmText; input.placeholder = "DELETE";
    input.addEventListener("input", function () { deleteConfirmText = input.value; });
    card.appendChild(input);
    if (deleteError) card.appendChild(h("p", { class: "puzzle-guess-note", text: t(deleteError) }));
    var btnRow = h("div", { class: "switch-row" });
    var cancel = h("button", { class: "switch-link", text: t("Cancel") });
    cancel.addEventListener("click", function () { showDeleteConfirm = false; renderApp(); });
    btnRow.appendChild(cancel);
    var confirmBtn = h("button", { class: "puzzle-upload-btn", text: deleteBusy ? t("Deleting…") : t("Permanently delete") });
    confirmBtn.disabled = deleteBusy || deleteConfirmText.trim().toUpperCase() !== "DELETE";
    confirmBtn.addEventListener("click", function () {
      deleteBusy = true; deleteError = ""; renderApp();
      fetch(RP + "/api/delete-room", { method: "POST" })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (!res.ok) { deleteBusy = false; deleteError = t("Something went wrong — try again."); renderApp(); return; }
          try { localStorage.removeItem(VIEWER_LS_KEY); } catch (e) {}
          location.href = "/new";
        })
        .catch(function () { deleteBusy = false; deleteError = t("Something went wrong — try again."); renderApp(); });
    });
    btnRow.appendChild(confirmBtn);
    card.appendChild(btnRow);
    return card;
  }

  function tickClocks() {
    document.querySelectorAll(".clock-time[data-key]").forEach(function (el) {
      el.textContent = clockFor(effectiveClockTz(el.getAttribute("data-key")), isMilitaryKey(el.getAttribute("data-key")));
    });
    var cd = document.getElementById("cd-note");
    if (cd) cd.textContent = countdownText();
  }

  // Only matters on "/" (ROOM === ""), the legacy room's URL. Returns true
  // if it redirected away — callers should stop and not render/fetch.
  function redirectToMyRoom() {
    if (ROOM) return false;
    // /?legacy=1 : deliberately return this device to the original (main) room.
    try {
      if (new URLSearchParams(location.search).get("legacy") === "1") {
        localStorage.setItem(MY_ROOM_LS_KEY, "");
        return false;
      }
    } catch (e) {}
    var myRoom = null;
    try { myRoom = localStorage.getItem(MY_ROOM_LS_KEY); } catch (e) {}
    // Everyone who already has a room (including the original room, stored
    // as "") lands on the rooms page; "Open" there goes to /?legacy=1.
    if (myRoom !== null) { location.href = "/home"; return true; }
    // Never decided yet. A device that already has a legacy viewer identity
    // saved (from before this check existed) belongs to the legacy room —
    // remember that and carry on so Mark/Nikita's existing devices aren't
    // disrupted. Anyone else is a brand-new visitor: send them to register
    // their own room instead of dropping them into Mark & Nikita's room.
    var legacyViewer = null;
    try { legacyViewer = localStorage.getItem(VIEWER_LS_KEY) || localStorage.getItem("sameSkyViewer"); } catch (e) {}
    if (legacyViewer === "mark" || legacyViewer === "nikita") {
      try { localStorage.setItem(MY_ROOM_LS_KEY, ""); } catch (e) {}
      location.href = "/home";
      return true;
    }
    // Manual escape hatch (linked from the "Create my room" screen) for a
    // legacy-room device that lost ALL of its localStorage at once (e.g.
    // the app was deleted and reinstalled) — there's nothing left on the
    // device to recognize automatically, so this has to be a deliberate,
    // explicit click rather than something auto-detected.
    // Brand-new visitors land on the rooms page (welcome + "Invite your first
    // Nearune partner" + "Make a friend"), not straight on the bare form.
    location.href = "/home";
    return true;
  }

  async function initialLoad() {
    if (redirectToMyRoom()) return;
    try {
      var res = await fetch(RP + "/api/state" + (viewerKey ? "?who=" + encodeURIComponent(viewerKey) : ""));
      state = await res.json();
      online = true;
    } catch (e) { online = false; }
    // Show the last known sky immediately (refreshed by loadWeather() below)
    // so the background doesn't wait on the network.
    try {
      var cachedW = JSON.parse(localStorage.getItem("nearuneWeather:" + ROOM) || "null");
      if (cachedW && cachedW.w && Date.now() - cachedW.at < 12 * 3600 * 1000) weatherByPerson = cachedW.w;
    } catch (e3) {}
    carryPush();
    renderApp();
    applyWeatherSky();
    syncAppBadge();
    loadWeather();
    loadNews();
    loadHolidays();
    loadMusic();
    loadThemeSong();
    loadMovies();
    // Pre-fetch the VAPID key and pre-register the service worker now,
    // neither of which needs a user gesture, so a later tap on "Enable
    // reminders" has the shortest possible path to the permission-gated
    // subscribe call (see warmPush()'s comment). Also what keeps a
    // returning already-enabled device's service worker registered after a
    // browser restart or PWA reinstall-free update.
    warmPush();
  }

  // A phone that already allowed Nearune notifications (in another room)
  // gets this room's reminders too, without being asked again. Before this,
  // each room had to be turned on by hand, so most new rooms had none.
  function carryPush() {
    try {
      if (pushState === "on" || !viewerKey || !ROOM) return;
      try { if (localStorage.getItem(PUSH_LS_KEY) === "off") return; } catch (e) {}
      var me = state && state.people && state.people[viewerKey];
      if (!me || !me.confirmed) return;
      pushCarrying = true;
      Promise.resolve(enablePush(true)).then(function () { pushCarrying = false; renderApp(); }, function () { pushCarrying = false; renderApp(); });
    } catch (e) { pushCarrying = false; }
  }

  // SANDBOX EXPERIMENT: fetches BOTH people's current weather in one call
  // (cheap — the server caches per location) so switching views is instant,
  // no extra round trip. Polled fairly often (WEATHER_POLL_MS) and also
  // refreshed whenever the tab/app comes back into view (see the
  // visibilitychange listener below), so the background stays close to
  // real-time without hammering the weather API while it's in the
  // background. Silently does nothing if viewerKey isn't known yet (the
  // "who's here?" picker screen) or the fetch fails; the app looks and
  // works identically either way.
  var WEATHER_POLL_MS = 5 * 60 * 1000;
  async function loadWeather() {
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/weather");
      var data = await res.json();
      weatherByPerson = (data && data.weather) || { mark: null, nikita: null };
      try { localStorage.setItem("nearuneWeather:" + ROOM, JSON.stringify({ at: Date.now(), w: weatherByPerson })); } catch (e2) {}
    } catch (e) {
      return; // leave whatever theme was already showing rather than clear it on a blip
    }
    applyWeatherSky();
    backgroundRender();
  }
  // SANDBOX EXPERIMENT: same shape as loadWeather() above, for the fun
  // local-news line — server caches it for a couple hours (see
  // localnews.ts) so polling this often costs nothing extra.
  // Public holiday today where each person is (see holidays.ts).
  var holidayList = [], holidayOpen = {};
  async function loadHolidays() {
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/holidays");
      var data = await res.json();
      holidayList = (data && data.holidays) || [];
    } catch (e) {
      return;
    }
    backgroundRender();
  }
  // "Thanksgiving today in the United States", with "What is it?" folded
  // away. Shown only in the reader's own language (t()), per Mark.
  function holidayCard() {
    if (!holidayList || !holidayList.length) return null;
    var seen = {};
    var items = holidayList.filter(function (x) { var k = x.country + "|" + x.name; if (seen[k]) return false; seen[k] = 1; return true; });
    var lang = myUiLang() || "en";
    var wrap = h("div", { class: "holiday-wrap" });
    items.forEach(function (x) {
      var country = x.country;
      try { country = new Intl.DisplayNames([lang], { type: "region" }).of(x.country) || x.country; } catch (e) {}
      if (lang === "en" && /^(US|GB|NL|PH|AE|BS|GM|CZ|DO|CF|KM|MV|MH|SB|CD|CG)$/.test(x.country)) country = "the " + country;
      var flag = /^[A-Z]{2}$/.test(x.country) ? String.fromCodePoint(0x1F1E6 + x.country.charCodeAt(0) - 65, 0x1F1E6 + x.country.charCodeAt(1) - 65) + " " : "\uD83C\uDF89 ";
      var key = x.country + "|" + x.name;
      var open = !!holidayOpen[key];
      var card = h("div", { class: "holiday-card" });
      card.appendChild(h("div", { class: "holiday-title", text: flag + tTemplate("{holiday} today in {country}", { holiday: t(x.name), country: country }) }));
      if (x.about) {
        var tg = h("button", { type: "button", class: "journal-toggle" + (open ? " open" : ""), html: '<span class="chevron">\u203A</span><span>' + t("What is it?") + "</span>" });
        tg.addEventListener("click", function () { holidayOpen[key] = !open; renderApp(); });
        card.appendChild(tg);
        if (open) card.appendChild(h("p", { class: "holiday-about", text: t(x.about) }));
      }
      wrap.appendChild(card);
    });
    return wrap;
  }
  async function loadNews() {
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/news");
      var data = await res.json();
      newsByPerson = (data && data.news) || { mark: null, nikita: null };
    } catch (e) {
      return;
    }
    backgroundRender();
  }
  // SANDBOX EXPERIMENT: same shape again, for the top-songs/top-movies
  // charts — server caches each for 6 hours (see music.ts/movies.ts), so
  // polling this often costs nothing extra either.
  async function loadMusic() {
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/music");
      var data = await res.json();
      musicByPerson = (data && data.music) || { mark: null, nikita: null };
    } catch (e) {
      return;
    }
    backgroundRender();
  }
  // Song for today (see themesong.ts) — the server saves one per person per
  // day, so this only asks Alba on the first visit of their morning.
  // ---- "Bring in more people", Powered by Vicini (src/vicini-link.ts) ----
  // A separate group for up to 6. This room never changes.
  var vicini = null, viciniForm = null, viciniBusy = false, viciniErr = "", viciniAt = 0;
  function viciniHideKey(k) { return "nearuneVicini" + k + ":" + (ROOM || "main") + ":" + viewerKey; }
  function viciniHidden(k) { try { return !!localStorage.getItem(viciniHideKey(k)); } catch (e) { return false; } }
  async function viciniCall(body) {
    var r = await fetch(RP + "/api/vicini", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ who: viewerKey }, body || {})) });
    var d = await r.json();
    if (!r.ok) { var e = new Error("vicini"); e.code = d && d.error; throw e; }
    return d;
  }
  async function loadVicini() {
    if (!viewerKey || !state || state.origin === "friend" || Date.now() - viciniAt < 60000) return;
    viciniAt = Date.now();
    var had = vicini;
    try { vicini = await viciniCall(); } catch (e) { return; }
    // A code still waiting to be typed into Vicini stays on screen.
    if (had && had.code && vicini && vicini.connected === had.connected) vicini.code = had.code;
    if (vicini && vicini.on) backgroundRender();
  }
  function viciniBy() { return h("p", { class: "vicini-by", text: t("Powered by Vicini") }); }
  function viciniBtn(label, main, fn) {
    var b = h("button", { type: "button", class: "picker-btn" + (main ? " vicini-go" : ""), text: label });
    if (viciniBusy) b.disabled = true;
    b.addEventListener("click", fn); return b;
  }
  function viciniAct(body, step) {
    viciniBusy = true; viciniErr = ""; renderApp();
    return viciniCall(body).then(function (d) { vicini = d; viciniForm = null; if (step) funnelPing(step); }, function (e) {
      viciniErr = e.code === "name" ? t("Give your group a name.") : e.code === "full" ? t("This group is full.") : t("That didn't work. Try again in a minute.");
    }).then(function () { viciniBusy = false; renderApp(); });
  }
  // Their partner started a group: join with one tap, or not.
  function viciniJoinCard() {
    var g = vicini && vicini.on && vicini.group;
    if (!g || g.mine || g.full || viciniHidden("NoJoin")) return null;
    funnelPing("vicini_join_shown");
    var c = h("div", { class: "vicini-card" });
    c.appendChild(h("h3", { text: tTemplate("{name} started {group}", { name: personName(g.by), group: g.name }) }));
    c.appendChild(h("p", { text: t("One question a day for the whole group. Your name and city are shared with the group. This room stays just the two of you.") }));
    c.appendChild(h("div", { class: "vicini-row" }, [
      viciniBtn(t("Join"), true, function () { viciniAct({ action: "join" }, "vicini_joined"); }),
      viciniBtn(t("Not now"), false, function () { try { localStorage.setItem(viciniHideKey("NoJoin"), "1"); } catch (e) {} renderApp(); }),
    ]));
    if (viciniErr) c.appendChild(h("p", { class: "vicini-err", text: viciniErr }));
    c.appendChild(viciniBy());
    return c;
  }
  // Under the two "world right now" buttons on Today: opens Local Feel, where
  // the group card is (Mark, Dec 15).
  function viciniLink() {
    if (!vicini || !vicini.on || (vicini.group && !vicini.group.mine)) return null;
    var g = vicini.group;
    if (!g) funnelPing("vicini_offer_shown");
    var b = h("button", { type: "button", class: "vicini-link" }, [
      h("span", { class: "vicini-link-main", text: g ? g.name + " \u00B7 " + tTemplate("{count} of {max}", { count: g.count, max: g.max }) : "+ " + t("Add more people") }),
      h("span", { class: "vicini-link-sub", text: g ? t("Open your group") : t("30 days free") }),
    ]);
    b.addEventListener("click", function () {
      setActiveTab("local");
      setTimeout(function () { var c = document.getElementById("viciniCard"); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60);
    });
    return b;
  }
  function viciniCard() {
    if (!vicini || !vicini.on) return null;
    var g = vicini.group, c = h("div", { class: "vicini-card", id: "viciniCard" });
    if (g && !g.mine) return null;
    if (!g) {
      c.appendChild(h("h3", { text: t("Bring in more people") }));
      c.appendChild(h("p", { text: t("Start a group for up to 6. Your room stays just the two of you.") }));
      c.appendChild(h("p", { class: "vicini-free", text: t("30 days free. No payment details needed.") }));
      c.appendChild(h("div", { class: "vicini-row" }, [
        viciniBtn(t("Start a group"), true, function () { funnelPing("vicini_offer_tap"); viciniErr = ""; viciniForm = { type: "friends", name: "" }; renderApp(); window.scrollTo(0, 0); }),
      ]));
    } else {
      c.appendChild(h("h3", { text: g.name }));
      c.appendChild(h("p", { text: tTemplate("{count} of {max} people", { count: g.count, max: g.max }) }));
      // A real link: in the app, it opens the Vicini app, or the browser.
      var open = h("a", { class: "picker-btn vicini-go", href: g.open, target: "_blank", rel: "noopener", text: t("Open") });
      open.addEventListener("click", function () { funnelPing("vicini_opened"); viciniAt = 0; });
      var row = h("div", { class: "vicini-row" }, [open]);
      if (g.invite) row.appendChild(viciniBtn(t("Invite people"), false, function () {
        var b = this, text = tTemplate("Join {group}: one question a day for all of us.", { group: g.name }) + " " + g.invite;
        funnelPing("vicini_shared");
        if (navigator.share) { navigator.share({ text: text }).then(function () {}, function () {}); return; }
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { b.textContent = t("Copied"); }, function () { window.prompt("", g.invite); });
        else window.prompt("", g.invite);
      }));
      c.appendChild(row);
    }
    c.appendChild(viciniBy());
    return c;
  }
  // Crowns (src/vicini-link.ts): one for each Vicini group a person is in.
  // Both people see them; tapping shows each group's name and size.
  var crownOpen = "";
  function crownRow() {
    if (!vicini || !vicini.on || !vicini.crowns || (isBlocked && isBlocked())) return null;
    var row = h("div", { class: "crown-row" }), opened = null;
    ["mark", "nikita"].forEach(function (key) {
      var list = vicini.crowns[key] || [];
      if (!list.length) return;
      var name = key === viewerKey ? t("You") : personName(key), open = crownOpen === key;
      var marks = "", i;
      for (i = 0; i < Math.min(list.length, 5); i++) marks += "\uD83D\uDC51";
      var b = h("button", { type: "button", class: "crown-pill", "aria-expanded": open ? "true" : "false", "aria-label": name + ": " + t("Vicini groups") + " " + list.length }, [
        h("span", { class: "crown-name", text: name }),
        h("span", { class: "crown-marks", "aria-hidden": "true", text: marks + (list.length > 5 ? " " + list.length : "") }),
      ]);
      b.addEventListener("click", function () { crownOpen = open ? "" : key; renderApp(); });
      row.appendChild(b);
      if (open) opened = list;
    });
    if (!row.childNodes.length) return null;
    if (opened) row.appendChild(h("ul", { class: "crown-list" }, opened.map(function (g) {
      return h("li", {}, [h("b", { text: g.name }), h("span", { text: tTemplate("{count} of {max}", { count: g.count, max: g.max }) })]);
    })));
    return row;
  }
  // A code for a Vicini group they're already in (src/circle-connect.ts).
  function viciniCodeCard() {
    if (!vicini || !vicini.on) return null;
    var c = h("div", { class: "vicini-card" });
    c.appendChild(h("h3", { text: t("Already in a Vicini group?") }));
    c.appendChild(h("p", { text: t("Show your song for today and the city you're traveling in on your card there. Nothing about the other person here is shared.") }));
    if (vicini.code) {
      c.appendChild(h("p", { style: "font-size:1.7rem;font-weight:800;letter-spacing:0.2em;text-align:center;color:#FFCF66", text: vicini.code }));
      c.appendChild(h("p", { text: t("In Vicini, open your group, tap Connect your Nearune and type this code. It works once, within 7 days.") }));
    } else if (vicini.connected) {
      c.appendChild(h("p", { text: t("Connected.") }));
    }
    (vicini.groups || []).forEach(function (g) {
      var b = viciniBtn(g.crown ? t("Hide crown") : t("Show a crown"), !g.crown, function () { viciniAct({ action: "crown", id: g.id, show: !g.crown }); });
      b.setAttribute("aria-label", b.textContent + ": " + g.name);
      c.appendChild(h("div", { class: "crown-mine" }, [
        h("div", {}, [h("b", { text: g.name }), h("small", { text: g.crown ? tTemplate("{name} sees this crown", { name: personName(otherKeyOf(viewerKey)) }) : t("Only you see this") })]), b,
      ]));
    });
    if ((vicini.groups || []).length) c.appendChild(h("p", { text: t("A crown shows the group's name and how many people are in it. Never who they are or what they say.") }));
    var row = h("div", { class: "vicini-row" });
    if (!vicini.code) row.appendChild(viciniBtn(t("Get a code"), !vicini.connected, function () { viciniAct({ action: "code" }); }));
    if (vicini.connected) row.appendChild(viciniBtn(t("Disconnect"), false, function () { viciniAct({ action: "disconnect" }); }));
    if (row.childNodes.length) c.appendChild(row);
    c.appendChild(viciniBy());
    return c;
  }
  function viciniFormCard() {
    var f = viciniForm, wrap = h("div", { class: "picker-overlay" }), c = h("div", { class: "picker-card vicini-form" });
    c.appendChild(h("h2", { text: t("Start a group") }));
    c.appendChild(h("p", { text: t("It's separate from this room. New people never see your answers, photos or voice here.") }));
    c.appendChild(h("div", { class: "vicini-flag" }, [h("span", { text: t("There's more fun with three") })]));
    var types = h("div", { class: "vicini-types" });
    [["friends", "Friends"], ["family", "Family"], ["thruple", "Thruple"]].forEach(function (o) {
      var b = h("button", { type: "button", class: "picker-btn" + (f.type === o[0] ? " on" : ""), "aria-pressed": f.type === o[0] ? "true" : "false", text: t(o[1]) });
      b.addEventListener("click", function () { f.type = o[0]; renderApp(); }); types.appendChild(b);
    });
    c.appendChild(types);
    c.appendChild(h("p", { class: "vicini-note", text: f.type === "thruple" ? t("For three partners, 18 and older") : t("Up to 6 people") }));
    var inp = h("input", { type: "text", class: "vicini-name", maxlength: "40", placeholder: t("Name your group"), "aria-label": t("Name your group") });
    inp.value = f.name; inp.addEventListener("input", function () { f.name = inp.value; });
    c.appendChild(inp);
    c.appendChild(h("div", { class: "vicini-trial" }, [
      h("strong", { text: t("30 days free") }),
      h("span", { text: t("No payment details needed. Nobody is asked to pay until after the 30th day.") }),
      h("span", { class: "vicini-after", text: t("After that, a group pass is $4.99 a month in the US for the whole group, paid by one member. Prices vary by country. Nothing renews by itself. If nobody pays, the group pauses.") }),
    ]));
    c.appendChild(h("p", { class: "vicini-note", text: t("Your name and city are shared with the group.") }));
    if (viciniErr) c.appendChild(h("p", { class: "vicini-err", text: viciniErr }));
    c.appendChild(h("div", { class: "vicini-row" }, [
      viciniBtn(viciniBusy ? t("Working…") : t("Start 30 days free"), true, function () { f.name = inp.value; if (!f.name.trim()) { viciniErr = t("Give your group a name."); renderApp(); return; } viciniAct({ action: "start", groupType: f.type, groupName: f.name }, "vicini_started"); }),
      viciniBtn(t("Cancel"), false, function () { viciniForm = null; viciniErr = ""; renderApp(); }),
    ]));
    c.appendChild(viciniBy());
    wrap.appendChild(c);
    return wrap;
  }

  async function loadThemeSong() {
    loadVicini();
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/theme-song");
      var data = await res.json();
      themeSongs = (data && data.songs) || null;
      albaLinkOn = !!(data && data.albaLink);
      albaIosLive = !!(data && data.albaIos);
    } catch (e) {
      return;
    }
    backgroundRender();
  }
  async function loadMovies() {
    if (!viewerKey) return;
    try {
      var res = await fetch(RP + "/api/movies");
      var data = await res.json();
      moviesByPerson = (data && data.movies) || { mark: null, nikita: null };
    } catch (e) {
      return;
    }
    backgroundRender();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") { lastNativeBadgeSync = 0; syncAppBadge(); loadWeather(); loadNews(); loadHolidays(); loadMusic(); loadThemeSong(); loadMovies(); }
  });
  // Picks dark or pale text, whichever reads better against BOTH ends of the
  // sky gradient (WCAG contrast), instead of assuming day = dark, night = pale.
  function inkForSky(sky) {
    function lum(hex) {
      var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    var dark = "#2B211B", pale = "#F2EFE9";
    var dMin = Math.min(ratio(dark, sky[0]), ratio(dark, sky[1]));
    var pMin = Math.min(ratio(pale, sky[0]), ratio(pale, sky[1]));
    return pMin > dMin ? pale : dark;
  }
  function applyWeatherSky() {
    var el = document.getElementById("weather-sky");
    if (!el) return;
    var w = currentSkyWeather();
    if (!w || !w.theme) {
      el.style.background = "";
      document.body.classList.remove("weather-active");
      ["sky-dawn", "sky-day", "sky-dusk", "sky-night"].forEach(function (c) { document.body.classList.remove(c); });
      document.body.style.removeProperty("--weather-tint");
      return;
    }
    var sky = w.theme.sky;
    var glow = w.theme.glow;
    // Sunrise and sunset (from WeatherKit's sunrise/sunset times for that
    // city) put the glow on the horizon at the bottom; day and night keep
    // it as a soft light from above.
    var phase = w.phase || (w.isDay ? "day" : "night");
    // A light sky gets a navy wash so white text stays readable on it
    // (w.theme.scrim, worked out per sky in weather.ts and checked by QA).
    var sc = Number(w.theme.scrim) || 0;
    var scrimLayer = sc > 0 ? "linear-gradient(rgba(10,16,42," + sc + "), rgba(10,16,42," + sc + ")), " : "";
    if (phase === "dawn" || phase === "dusk") {
      el.style.background = scrimLayer +
        "radial-gradient(ellipse 120% 45% at 50% 108%, " + glow + "CC, transparent 70%), " +
        "linear-gradient(180deg, " + sky[0] + " 0%, " + sky[1] + " 62%, " + glow + " 100%)";
    } else {
      el.style.background = scrimLayer +
        "radial-gradient(ellipse 140% 70% at 50% -10%, " + glow + "59, transparent 65%), " +
        "linear-gradient(180deg, " + sky[0] + " 0%, " + sky[1] + " 100%)";
    }
    ["sky-dawn", "sky-day", "sky-dusk", "sky-night"].forEach(function (c) { document.body.classList.remove(c); });
    document.body.classList.add("sky-" + phase);
    document.body.classList.add("weather-active");
    document.body.style.setProperty("--weather-tint", glow);
    // Night themes' sky gradient is near-black (see weather.ts's THEMES),
    // so text pinned to dark ink (the daytime default) goes nearly
    // invisible against it — switch to a pale ink instead whenever it's
    // nighttime at the OTHER person's location (the sky shown here).
    // The live-sky look puts dark glass behind text, so text is always white.
    document.body.style.setProperty("--weather-ink", "#FFFFFF");
  }

  async function poll() {
    try {
      var res = await fetch(RP + "/api/state" + (viewerKey ? "?who=" + encodeURIComponent(viewerKey) : ""));
      var next = await res.json();
      online = true;
      if (Date.now() < suppressPollUntil) return;
      state = next;
      var active = document.activeElement;
      var busy = active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT");
      if (!busy) renderApp(); else renderWaiting = true;
      syncAppBadge();
    } catch (e) {
      online = false;
    }
  }

  initialLoad();
  seedProfileFromRooms();
  setInterval(tickClocks, 30000);
  setInterval(poll, POLL_MS);
  setInterval(loadWeather, WEATHER_POLL_MS);
  setInterval(loadNews, WEATHER_POLL_MS);
})();
</script>
</body>
</html>`;

export function buildPageHtml(roomId: string, iconV: string): string {
  return RAW.replace(/__ICON_V__/g, iconV).replace(/__ROOM__/g, roomId).replace(/__APP_STORE_URL__/g, Bun.env.APP_STORE_URL || "");
}

// Web App Manifest — lets the app be added to the home screen and, on
// iOS 16.4+, is what makes it eligible for Web Push at all (only installed
// home-screen apps get it there, not a regular Safari tab).
export function buildManifestJson(roomId: string): string {
  var scope = roomId ? "/r/" + roomId + "/" : "/";
  return JSON.stringify({
    name: "Nearune",
    short_name: "Nearune",
    description: "A private daily-question ritual for two people who live apart.",
    start_url: scope,
    scope: scope,
    display: "standalone",
    background_color: "#FAF6EE",
    theme_color: "#FAF6EE",
    icons: [
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/favicon.png", sizes: "192x192", type: "image/png", purpose: "any" },
    ],
  });
}

// Service worker: only job is receiving push events and turning each one
// into a notification (required alongside any badge update — iOS revokes
// the subscription if a push is ever silent) plus the app-icon badge count
// that came in the payload, and focusing/opening the app on tap.
export function buildServiceWorkerJs(): string {
  return `self.addEventListener("install", function (event) {
  self.skipWaiting();
});
self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("push", function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {}
  var title = data.title || "Nearune";
  var body = data.body || "";
  var badge = typeof data.badge === "number" ? data.badge : null;
  var tag = data.tag || "nearune";
  var work = [];
  if (badge !== null && "setAppBadge" in self.registration) {
    work.push(badge > 0 ? self.registration.setAppBadge(badge) : self.registration.clearAppBadge());
  }
  work.push(self.registration.showNotification(title, {
    body: body,
    tag: tag,
    data: { url: typeof data.url === "string" && data.url.charAt(0) === "/" ? data.url : "" },
    icon: "/apple-touch-icon.png",
    badge: "/favicon.png"
  }));
  event.waitUntil(Promise.all(work));
});
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || "";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        if ("focus" in clientList[i]) {
          if (target && "navigate" in clientList[i]) clientList[i].navigate(target);
          return clientList[i].focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target || "/");
    })
  );
});
`;
}

export function buildNewRoomPage(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Start Nearune</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>
  :root { color-scheme: light; --bg:#FBF3EC; --surface:#FFFFFF; --ink:#2B211B; --ink-soft:#6F6054; --line:#E8D9C8; --accent:#A9532B; --on-accent:#FFF8F1; --field:#FBF6F0; --danger:#B3361F; --shadow:0 6px 18px rgba(80,50,30,0.10); }
  @media (prefers-color-scheme: dark) {
    :root { color-scheme: dark; --bg:#14171F; --surface:#1D2130; --ink:#F2EFE9; --ink-soft:#A9AAB8; --line:#2B3040; --accent:#E8B75A; --on-accent:#1D2130; --field:#161A26; --danger:#FF8A75; --shadow:0 6px 18px rgba(0,0,0,0.35); }
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:'Manrope',sans-serif; min-height:100vh; padding:calc(24px + env(safe-area-inset-top)) 18px calc(28px + env(safe-area-inset-bottom)); display:flex; justify-content:center; }
  .wrap { max-width:460px; width:100%; }
  .back { display:inline-block; margin:0 0 4px -6px; padding:8px 10px; font-size:0.95rem; font-weight:700; color:var(--accent); text-decoration:none; }
  .brand { display:flex; align-items:center; justify-content:center; gap:12px; margin:0 0 24px; }
  .brand img { width:46px; height:46px; border-radius:11px; display:block; box-shadow:var(--shadow); }
  .brand h1 { font-weight:800; font-size:1.9rem; letter-spacing:-0.01em; margin:0; }
  .card { background:var(--surface); border:1px solid var(--line); border-radius:24px; box-shadow:var(--shadow); padding:24px 22px; margin:0 0 16px; }
  .card h2 { font-weight:800; font-size:1.25rem; margin:0 0 16px; }
  input[type=text] { width:100%; background:var(--field); border:1px solid var(--line); border-radius:14px; padding:14px 16px; color:var(--ink); font:inherit; font-size:1rem; outline:none; margin:0 0 12px; }
  input[type=text]::placeholder { color:var(--ink-soft); opacity:1; -webkit-text-fill-color:var(--ink-soft); }
  input[type=text]:focus { border-color:var(--accent); }
  button.main { display:block; width:100%; background:var(--accent); color:var(--on-accent); border:none; border-radius:999px; padding:14px 22px; font:inherit; font-weight:700; font-size:1rem; cursor:pointer; }
  button.main:disabled { opacity:0.6; cursor:default; }
  button.ghost { display:block; width:100%; background:transparent; color:var(--accent); border:1px solid var(--line); border-radius:999px; padding:13px 22px; font:inherit; font-weight:700; font-size:1rem; cursor:pointer; margin:0 0 12px; }
  .or { text-align:center; color:var(--ink-soft); font-size:0.8rem; margin:0 0 12px; }
  .err { color:var(--danger); font-size:0.85rem; text-align:center; margin:12px 0 0; }
  .hint { color:var(--ink-soft); font-size:0.88rem; line-height:1.4; margin:-4px 0 12px; }
  .err:empty { display:none; }
  .foot { text-align:center; margin-top:22px; font-size:0.72rem; }
  .foot a { color:var(--ink-soft); margin:0 6px; }
</style>
</head>
<body>
<div class="wrap">
  <a class="back" href="/home">&lsaquo; Rooms</a>
  <div class="brand"><img src="/apple-touch-icon.png" alt=""><h1>Nearune</h1></div>
  <div class="card">
    <h2>Start a room</h2>
    <p class="hint">Name it anything, or leave it blank and we'll pick one. Next you'll add your city, then invite your person.</p>
    <input id="roomName" type="text" maxlength="24" autocapitalize="words" autocorrect="off" spellcheck="false" placeholder="Room name (optional)" aria-label="Room name (optional)">
    <button class="main" id="go" type="button">Create room</button>
    <p class="err" id="msg"></p>
  </div>
  <div class="card">
    <h2>Join a room</h2>
    <button class="ghost" id="pasteInvite" type="button">Paste invite</button>
    <p class="or">or</p>
    <input id="roomLink" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Invite link or room code" aria-label="Invite link or room code">
    <button class="main" id="openRoom" type="button">Join</button>
    <p class="err" id="roomMsg"></p>
  </div>
  <p class="foot"><a href="/recover">Find my room</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/support">Support</a><span id="nrSupport" style="display:none"> · <a href="https://donate.stripe.com/6oU9ATf6B0SZbcTgr22VG00" target="_blank" rel="noopener">☕ Support Nearune</a></span><script>(function(){try{var c=window.Capacitor,n=!!(c&&c.isNativePlatform&&c.isNativePlatform()),u=navigator.userAgent||"",w=/AppleWebKit/.test(u)&&!/Safari|Android/.test(u)||/iPad|Macintosh/.test(u)&&navigator.maxTouchPoints>1;if(!n&&!w){var s=document.getElementById("nrSupport");if(s)s.style.display="";}}catch(e){}})();</script></p>
</div>
<script>
function routeFromText(v) {
  v = (v || "").trim();
  if (v.toLowerCase() === "original") {
    try { localStorage.setItem("nearuneMyRoom", ""); } catch (e) {}
    location.href = "/?legacy=1";
    return true;
  }
  var inv = v.match(new RegExp("/j/([a-z0-9]{1,40})/([a-z0-9-]{6,64})", "i"));
  if (inv) { location.href = "/j/" + inv[1].toLowerCase() + "/" + inv[2]; return true; }
  var m = v.match(new RegExp("/r/([a-z0-9]{4,20})", "i")) || v.match(new RegExp("^([a-z0-9]{4,20})$", "i"));
  if (!m) return false;
  var q = v.match(new RegExp("[?&]invite=(mark|nikita)&token=([a-z0-9-]{6,64})", "i"));
  if (q) { location.href = "/r/" + m[1].toLowerCase() + "/?invite=" + q[1].toLowerCase() + "&token=" + q[2]; return true; }
  var code = m[1].toLowerCase();
  fetch("/api/join-code?code=" + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (d) {
    var dest = (d && d.dest) || ("/r/" + code + "/");
    if (dest.indexOf("/new?notfound") === 0) {
      var em = document.getElementById("roomMsg");
      if (em) { em.textContent = "We couldn't find a room with the code \u201c" + code + "\u201d. Check the spelling and try again."; em.scrollIntoView({ block: "center" }); return; }
    }
    location.href = dest;
  }).catch(function () { location.href = "/r/" + code + "/"; });
  return true;
}
try { if (new URLSearchParams(location.search).get("notfound") === "1") document.getElementById("roomMsg").textContent = "We couldn't find that room. Check the link or code and try again."; } catch (e) {}
document.getElementById("openRoom").addEventListener("click", function () {
  if (!routeFromText(document.getElementById("roomLink").value)) {
    document.getElementById("roomMsg").textContent = "That doesn't look like a Nearune link or code.";
  }
});
document.getElementById("pasteInvite").addEventListener("click", function () {
  var msg = document.getElementById("roomMsg");
  function fail() { msg.textContent = "Couldn't read your clipboard. Paste the link into the box instead."; }
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) { fail(); return; }
    navigator.clipboard.readText().then(function (txt) {
      if (!routeFromText(txt)) msg.textContent = "No invite found. Copy the invite link first.";
    }, fail);
  } catch (e) { fail(); }
});
document.getElementById("go").addEventListener("click", function () {
  var btn = document.getElementById("go");
  var typedName = (document.getElementById("roomName").value || "").trim();
  if (typedName && !window.confirm("Your room name will be " + typedName + " and it cannot be changed later. If that name is already taken, two numbers will be added to the end of it. Create this room?")) return;
  btn.disabled = true;
  btn.textContent = "Creating…";
  // No name typed: if this phone already started a room nobody has signed up
  // in yet, go back to that one instead of making another empty room.
  var pendingId = "";
  try { var pr = JSON.parse(localStorage.getItem("nearunePendingRoom") || "null"); if (pr && pr.id && Date.now() - pr.at < 14 * 86400000) pendingId = pr.id; } catch (e) {}
  var reuse = (!typedName && pendingId)
    ? fetch("/r/" + encodeURIComponent(pendingId) + "/api/state").then(function (r) { return r.ok ? r.json() : null; }).then(function (st) {
        if (!st || st.closed || st.origin === "friend" || st.friendWaiting) return "";
        var ppl = Object.keys(st.people || {}).filter(function (k) { return st.people[k] && st.people[k].name; });
        if (ppl.length === 0) return pendingId;
        // Only this phone's person is in it and no invite was made yet: it's
        // their own waiting room, so go back to it too (signing up again with
        // the saved name and city was making a new room every time).
        var me = ""; try { me = localStorage.getItem("sameSkyViewer:" + pendingId) || ""; } catch (e) {}
        var invited = false; try { invited = !!localStorage.getItem("nearuneInviteShared:" + pendingId); } catch (e) {}
        if (st.pendingInvite) for (var k in st.pendingInvite) if (st.pendingInvite[k]) invited = true;
        return (ppl.length === 1 && ppl[0] === me && !invited) ? pendingId : "";
      }).catch(function () { return ""; })
    : Promise.resolve("");
  reuse.then(function (rid) {
  if (rid) { location.href = "/r/" + rid; return; }
  fetch("/api/create-room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: (document.getElementById("roomName").value || "").trim() }) })
    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
    .then(function (res) {
      if (res.ok && res.data && res.data.roomId) {
        try {
          var nd = localStorage.getItem("nearuneDevice");
          if (nd && /^[A-Za-z0-9]{16,64}$/.test(nd)) {
            var np = (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ? "app" : "web";
            fetch("/api/journey", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ device: nd, step: "room_created", platform: np }) }).catch(function () {});
          }
        } catch (e) {}
        try { localStorage.setItem("nearunePendingRoom", JSON.stringify({ id: res.data.roomId, at: Date.now() })); } catch (e) {}
        location.href = "/r/" + res.data.roomId; return;
      }
      var msg = res.data && res.data.error === "registrations_paused"
        ? (res.data.message || "We're working to catch up before welcoming more new rooms. Please check back tomorrow.")
        : (res.data && res.data.error === "inappropriate_name"
          ? "Please choose a different room name."
          : res.data && res.data.error === "rate_limited"
          ? "Too many rooms created from here recently — wait a bit and try again."
          : "Something went wrong — try again.");
      btn.disabled = false;
      btn.textContent = "Create room";
      document.getElementById("msg").textContent = msg;
    })
    .catch(function () {
      btn.disabled = false;
      btn.textContent = "Create room";
      document.getElementById("msg").textContent = "Something went wrong — try again.";
    });
  });
});
</script>
</body>
</html>`;
}

export function buildRecoverPage(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Find your room — Nearune</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>
  :root { color-scheme: light; --bg:#FBF3EC; --surface:#FFFFFF; --ink:#2B211B; --ink-soft:#6F6054; --line:#E8D9C8; --accent:#A9532B; --on-accent:#FFF8F1; }
  @media (prefers-color-scheme: dark) {
    :root { color-scheme: dark; --bg:#14171F; --surface:#1D2130; --ink:#F2EFE9; --ink-soft:#A9AAB8; --line:#2B3040; --accent:#E8B75A; --on-accent:#1D2130; }
  }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:'Manrope',sans-serif; display:flex; justify-content:center; padding:60px 16px; }
  .card { background:var(--surface); border:1px solid var(--line); border-radius:18px; padding:32px 26px; max-width:420px; width:100%; text-align:center; }
  h1 { font-family:'Manrope',sans-serif; font-weight:800; font-size:1.6rem; margin:0 0 10px; }
  p { color:var(--ink-soft); font-size:0.95rem; line-height:1.5; margin:0 0 20px; }
  input { width:100%; padding:12px 14px; border:1px solid var(--line); border-radius:10px; background:var(--bg); color:var(--ink); font:inherit; font-size:0.95rem; margin-bottom:14px; }
  button { background:var(--accent); color:var(--on-accent); border:none; border-radius:999px; padding:12px 26px; font:inherit; font-weight:700; font-size:0.95rem; cursor:pointer; }
  button:disabled { opacity:0.6; }
  .note { margin-top:16px; font-size:0.8rem; }
</style>
</head>
<body>
<div class="card">
  <h1>Find your room</h1>
  <p>Enter the email you used when you registered, and if it matches, we'll send you your Nearune room link. (Signed up with an Instagram handle instead? We have no email on file for you, so ask your partner to send you the room link again.)</p>
  <input id="email" type="email" placeholder="you@example.com" autocomplete="email">
  <button id="go">Send my link</button>
  <p class="note" id="msg"></p>
  <p class="note"><a href="/new" style="color:var(--ink-soft)">Open an existing room (paste a link, or type original)</a></p>
</div>
<script>
document.getElementById("go").addEventListener("click", function () {
  var btn = document.getElementById("go");
  var email = document.getElementById("email").value.trim();
  if (!email) { document.getElementById("msg").textContent = "Enter an email first."; return; }
  btn.disabled = true;
  btn.textContent = "Sending…";
  fetch("/api/recover-access", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: email }) })
    .then(function () {
      btn.textContent = "Sent";
      document.getElementById("msg").textContent = "If that email matches an account, a link is on its way — check your inbox (and spam folder).";
    })
    .catch(function () {
      btn.disabled = false;
      btn.textContent = "Send my link";
      document.getElementById("msg").textContent = "Something went wrong — try again.";
    });
});
</script>
</body>
</html>`;
}

export function legalPageShell(title, bodyHtml) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Nearune</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap">
<style>
  :root { color-scheme: light; --bg:#FBF3EC; --surface:#FFFFFF; --ink:#2B211B; --ink-soft:#6F6054; --line:#E8D9C8; --accent:#A9532B; --on-accent:#FFF8F1; }
  @media (prefers-color-scheme: dark) {
    :root { color-scheme: dark; --bg:#14171F; --surface:#1D2130; --ink:#F2EFE9; --ink-soft:#A9AAB8; --line:#2B3040; --accent:#E8B75A; --on-accent:#1D2130; }
  }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:'Manrope',sans-serif; display:flex; justify-content:center; padding:50px 16px 80px; }
  .wrap { max-width:640px; width:100%; }
  .card { background:var(--surface); border:1px solid var(--line); border-radius:18px; padding:36px 30px; }
  h1 { font-family:'Manrope',sans-serif; font-weight:800; font-size:1.7rem; margin:0 0 4px; }
  h2 { font-family:'Manrope',sans-serif; font-weight:700; font-size:1.1rem; margin:28px 0 8px; }
  p, li { color:var(--ink-soft); font-size:0.95rem; line-height:1.6; }
  .updated { color:var(--ink-soft); font-size:0.8rem; margin:0 0 28px; }
  a { color:var(--accent); }
  ul { padding-left:20px; margin:8px 0; }
  .back { display:inline-block; margin-top:28px; color:var(--ink-soft); font-size:0.85rem; text-decoration:none; }
  .foot-nav { text-align:center; margin:18px 0 0; font-size:0.85rem; }
  .foot-nav a { color:var(--ink-soft); }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    ${bodyHtml}
    <a class="back" href="/new" onclick="if (history.length > 1) { history.back(); return false; }">&larr; Back</a>
  </div>
  <p class="foot-nav"><a href="/privacy">Privacy</a> &nbsp;·&nbsp; <a href="/terms">Terms</a> &nbsp;·&nbsp; <a href="/support">Support</a><span id="nrSupport" style="display:none"> &nbsp;·&nbsp; <a href="https://donate.stripe.com/6oU9ATf6B0SZbcTgr22VG00" target="_blank" rel="noopener">☕ Support Nearune</a></span><script>(function(){try{var c=window.Capacitor,n=!!(c&&c.isNativePlatform&&c.isNativePlatform()),u=navigator.userAgent||"",w=/AppleWebKit/.test(u)&&!/Safari|Android/.test(u)||/iPad|Macintosh/.test(u)&&navigator.maxTouchPoints>1;if(!n&&!w){var s=document.getElementById("nrSupport");if(s)s.style.display="";}}catch(e){}})();</script></p>
</div>
</body>
</html>`;
}

export function buildPrivacyPage() {
  return legalPageShell(
    "Privacy Policy",
    `<h1>Privacy Policy</h1>
    <p class="updated">Last updated December 15, 2026</p>
    <p>Nearune is a small, private ritual for two people to share a daily question — built by one person for close-to-home use, now open for anyone to use. This page explains, plainly, what data we collect and what we do with it.</p>

    <h2>How access works</h2>
    <p>Nearune doesn't use passwords or accounts in the traditional sense. Each room is reachable only by its private link — a random, hard-to-guess address. Anyone with that link can act as either person in the room. Treat your room link the way you'd treat a shared password, and don't post it anywhere public.</p>

    <h2>What we store</h2>
    <ul>
      <li>The name, self-reported location text, and language you enter when you register.</li>
      <li>A timezone, resolved from that location text (or your browser's reported timezone if that fails) — used only to schedule the daily question rollover.</li>
      <li>Your daily answers, comments, and short status line.</li>
      <li>Photos you upload for the puzzle feature, and the questions/answers attached to them.</li>
      <li>A photo you choose to share with your partner.</li>
      <li>If you choose to record one, a voice sample, and the voice identifier created from it (see below).</li>
      <li>If you sign up with an Instagram handle, that handle (unverified text you typed).</li>
      <li>If you turn on reminders, the notification token for your device.</li>
      <li>A private record of any report you make about your partner's content, kept only so the app's owner can review it.</li>
    </ul>

    <h2>What we do with your email</h2>
    <p>You can optionally give an email address during registration, solely to send a one-time confirmation link and (if you ever lose your room link) a recovery link. Once your email is confirmed we do not store it in plain text anywhere. If you start registering but never confirm, we keep the address for up to 7 days solely so we can send you a reminder to finish, then delete it. Instead we store a one-way cryptographic fingerprint of it (an HMAC hash) that lets us recognize the same email again later without being able to reverse it back into the original address. Your email is never shared, sold, or used for marketing.</p>

    <h2>Where data lives</h2>
    <p>Room data and uploaded photos are stored in a cloud object-storage bucket. Outgoing emails (confirmations, invites, recovery links) are sent through a transactional email provider (Resend or SendGrid) — the email content passes through that provider but isn't retained by us beyond what's needed to send it. Location text you enter is sent to a free geocoding service (Open-Meteo) solely to resolve a timezone and language default; it isn't stored by us beyond the fields above.</p>
    <p>To save you typing, the sign-up form suggests your city from your internet connection: your IP address is sent to a lookup service (ipapi.co), which returns an approximate city. When you sign up, and from time to time when you open Nearune, that approximate location is also compared with your city, to help us spot fake sign-ups and notice when you are traveling. We keep only the latest approximate city and its distance from your city on your profile, visible only to the Nearune team and never to the other person in your room. Your IP address itself is never saved, and you can change or clear the city on the sign-up form before you continue. We never use your phone's location unless you tap "Use my current location". If you do, the position, rounded to about a kilometer, is sent to OpenStreetMap's lookup service to find the city name, and only the city name is kept.</p>
    <h2>The people you invite</h2>
    <p>We never ask for details about the person you invite. If you text an invite, the phone number you type opens a message on your own phone and is never sent to us. If you email an invite, the address is used only to send that one email through our email provider and is not saved by us. The invite itself is a private link that stops working after 5 days. When the person you invite joins, they enter their own name, city and language.</p>
    <h2>Make a friend</h2>
    <p>If you choose Make a friend (for people 18 and older), we hold your first name, city and language in a waiting list until you're matched with another person who chose it. You're removed from the list as soon as you're matched, or after 30 days if no match comes. You and your match share a room like any other: each of you sees the other's first name, city, local time and weather, and your answers to the daily question. You can report or block your match and leave the room at any time.</p>

    <h2>Other services that process your data</h2>
    <p>To provide specific features, text or data you enter is sent to these services. We use them only for the feature named, not for advertising.</p>
    <ul>
      <li><strong>Translation (Google Translate):</strong> the text of questions, answers, comments and headlines is sent to be translated into your partner's language.</li>
      <li><strong>Voice (ElevenLabs):</strong> if you record a voice sample, it is sent to ElevenLabs to create a voice that reads your messages aloud to your partner; the text being read is sent to them too. The sample is yours: you can stop using it or delete the room at any time.</li>
      <li><strong>Weather (Apple WeatherKit):</strong> your registered or travel city is used to look up local weather.</li>
      <li><strong>Local stories (Google News):</strong> your city name is used to find a light local news story.</li>
      <li><strong>Popular songs and movies (Deezer and Apple charts):</strong> only the country is used.</li>
      <li><strong>Groups (Vicini, our sister app):</strong> if you start or join a Vicini group from your room, your name and city are added to that group when you tap. Nothing else from your room is shared, and people in the group can't see the room. If you connect your room to a Vicini group with a code, that group sees your song for today, your travel city and, only if you turn it on, your photo. Nothing about the other person in your room is shared, and you can disconnect at any time. See <a href="/vicini/privacy">Vicini's privacy policy</a>.</li>
      <li><strong>Song for today (Alba, our sister app at alba.nearune.ai):</strong> your city's approximate location (rounded to about 1 km) and its name, your language, your date and time zone, any public holiday there that day, whether you're traveling, who you share the room with (for example "their partner" or "a friend"), and the titles of your last few songs are sent to Alba's song engine to pick your daily song and write a line about why it fits your day. No names, answers or photos are sent. Alba uses Anthropic's API and Apple's music catalog to pick and check the song, and does not keep this information.</li>
      <li><strong>If you connect your own Alba app:</strong> Alba picks your song on your phone and sends Nearune only the song, its links and one short line about how your day feels, written for the other person in your room. Your health, sleep, stress, calendar and music details stay on your phone. Nearune keeps a code to connect (single-use, expires after 7 days) and a scrambled copy of the connection key, never the key itself. You can disconnect in your room or in Alba's Settings at any time.</li>
      <li><strong>Safety screening and place recognition (Anthropic, maker of Claude):</strong> photos and comments you share, and puzzle pictures with their questions and answers, are sent to Anthropic's API to be checked automatically for inappropriate content before they are saved. A puzzle picture with no location may also be sent to suggest where it was taken. Anthropic processes this to return a result; we don't use it for advertising.</li>
      <li><strong>Hosting (Railway):</strong> the service runs on Railway's cloud infrastructure, where room data is stored.</li>
      <li><strong>Notifications (Apple Push Notification service on iPhone, Google Firebase Cloud Messaging on Android):</strong> a device token is used to deliver reminders and room updates if you turn them on.</li>
      <li><strong>City suggestion (ipapi.co):</strong> your IP address is used to suggest your city on the sign-up form and to compare it with your city, as described above. Only the latest approximate city and distance are kept, never the IP address.</li>
      <li><strong>Team notifications (Slack):</strong> when someone signs up, sends an invite, joins a room or shares Nearune, a short note with their first name, city and room code is posted to our private team workspace, so we can follow how Nearune is doing and thank people who share it. Answers, photos, voice and contact details are never included.</li>
      <li><strong>Website analytics (Google Analytics):</strong> only on our download pages (nearune.ai/get and nearune.ai/military), Google Analytics records the visit, device and browser type, approximate location, and the link that brought you there, so we can see which ads and searches help people find Nearune. It isn't used inside rooms or the app, and never sees your answers, photos or voice.</li>
      <li><strong>Ad measurement (Meta):</strong> the Nearune app (iPhone and Android) uses Meta's software kit to tell Meta that Nearune was installed and opened (and when an in-app tip is made or an invite is sent; never who it was sent to), along with basic device details such as phone model and iOS version, so we can see which of our ads lead to installs. It doesn't use your phone's advertising ID, and it never sends your name, email, answers, photos or voice.</li>
      <li><strong>Ad measurement (Google):</strong> starting with app version 1.0.6, the Nearune app uses Google's Firebase Analytics to tell Google that Nearune was installed and opened, and when someone signs up or sends an invite (never who it was sent to), along with basic device details such as phone model and system version, so we can see which of our Google ads lead to installs. It doesn't use your phone's advertising ID, ad personalization is turned off, and it never sends your name, email, answers, photos or voice.</li>
    </ul>

    <h2>Reporting and blocking</h2>
    <p>Each person in a room can report their partner's photo, answer or comment, and can block their partner to hide that content from their own screen. Reports are logged for the app's owner to review.</p>
    <p>Anyone can also send feedback or report a concern from Settings in the app. We keep what you write, the kind of message, your room code and, only if you give it, an email address to reply to. It goes only to the Nearune team, never to the other person in your room.</p>

    <h2>What we don't do</h2>
    <p>We don't show ads in Nearune or sell your data. The only outside measurement in the app is the install and app-open count described above for Meta and Google. We don't read your answers except as needed to operate or debug the service.</p>

    <h2>Deleting your data</h2>
    <p>Either person in a room can permanently delete that room's data at any time from within the app ("Delete my data"). This removes the room's answers, photos, and puzzle state, and removes both people's entries from the recovery index. Deletion is immediate and can't be undone.</p>

    <h2>Children</h2>
    <p>Nearune isn't directed at children and isn't intended for use by anyone under 16.</p>

    <h2>Changes</h2>
    <p>If this policy changes in a meaningful way, we'll update the date at the top of this page.</p>

    <h2>Contact</h2>
    <p>Questions about this policy or your data: <a href="mailto:support@nearune.ai">support@nearune.ai</a>.</p>`
  );
}

export function buildTermsPage() {
  return legalPageShell(
    "Terms of Service",
    `<h1>Terms of Service</h1>
    <p class="updated">Last updated September 2026</p>
    <p>These terms cover your use of Nearune. By creating or using a room, you agree to them.</p>

    <h2>The service</h2>
    <p>Nearune lets two people share a private daily question, journal-style answers, and a slowly-revealed photo puzzle. It's provided as-is, free of charge, with no guarantee of uptime, data durability, or fitness for any particular purpose.</p>

    <h2>Your room and its link</h2>
    <p>A room's link is its only access control. You're responsible for keeping it private and for anything done through it, by you or anyone you've shared it with.</p>

    <h2>Acceptable use</h2>
    <p>Don't use Nearune to upload or share unlawful content, content that infringes someone else's rights, or content intended to harass, threaten, or harm another person. Don't attempt to disrupt the service, probe it for vulnerabilities, or use it to spam or abuse others (including via the room-creation or invite/recovery email features).</p>

    <h2>Your content</h2>
    <p>You keep whatever rights you have in the answers, comments, and photos you submit. You're solely responsible for what you upload, and you confirm you have the right to share it.</p>

    <h2>No warranty; limitation of liability</h2>
    <p>Nearune is provided "as is" without warranties of any kind. To the fullest extent permitted by law, we aren't liable for any indirect, incidental, or consequential damages arising from your use of the service, including loss of data.</p>

    <h2>Termination and deletion</h2>
    <p>You can delete your room's data at any time from within the app. We may also remove content or disable a room that violates these terms.</p>

    <h2>Changes</h2>
    <p>We may update these terms from time to time; the date above reflects the latest revision.</p>

    <h2>Governing law</h2>
    <p>These terms are governed by the laws of the State of California, without regard to conflict-of-law principles.</p>

    <h2>Contact</h2>
    <p>Questions about these terms: <a href="mailto:support@nearune.ai">support@nearune.ai</a>.</p>`
  );
}


export function buildChildSafetyPage() {
  return legalPageShell(
    "Child Safety Standards",
    `<h1>Child Safety Standards</h1>
    <p class="updated">Last updated December 2026</p>
    <p>Nearune, published on Google Play and the App Store by JHB Enterprises LLC, is a daily question app that helps people stay close to someone they care about. We have zero tolerance for child sexual abuse and exploitation (CSAE), and these standards apply to everyone who uses Nearune.</p>

    <h2>Adults only</h2>
    <p>Nearune is intended for users 18 and older. It is not directed to children, and we do not knowingly allow minors to use it. Anyone who asks to be matched with a new person through Make a friend must first confirm that they are 18 or older. If we learn that a minor is using Nearune, we close their rooms.</p>

    <h2>How people meet on Nearune</h2>
    <p>Nearune has no public feed, no public profiles and no way to search for people. Most rooms are private rooms between two people who already know each other and joined by private invite. Make a friend pairs two adults who asked to be matched, in a private room of their own. Either person can report or block the other, or leave the room, at any time.</p>

    <h2>Prohibited content and conduct</h2>
    <p>Any content or behavior that sexually exploits, abuses, or endangers children, including child sexual abuse material (CSAM), grooming, and sexualized content involving minors, is strictly prohibited.</p>

    <h2>Reporting</h2>
    <p>In the app, open Settings and choose "Send feedback or report a concern", then "Child safety concern". You can also use the report and block options next to any photo, answer, or comment, or email <a href="mailto:childsafety@nearune.ai?subject=Child%20safety%20report">childsafety@nearune.ai</a>. We review reports promptly.</p>

    <h2>Our response</h2>
    <p>We remove violating content, disable the affected rooms, and report apparent CSAM to the National Center for Missing &amp; Exploited Children (NCMEC) and to law enforcement as required by law.</p>

    <h2>Contact for child safety questions</h2>
    <p>Our child safety point of contact is Mark Berenstein. Email <a href="mailto:childsafety@nearune.ai?subject=Child%20safety">childsafety@nearune.ai</a>.</p>`
  );
}


export function buildSupportPage() {
  return legalPageShell(
    "Support",
    `<h1>Nearune Support</h1>
    <p class="updated">We're happy to help.</p>
    <p>Nearune is a private daily question and photo puzzle for two people who live apart. If something isn't working, or you have a question or idea, write to us and we'll reply within a couple of days.</p>

    <h2>Contact us</h2>
    <p>In the app, open Settings and choose "Send feedback or report a concern". Or email <a href="mailto:support@nearune.ai?subject=Nearune%20support">support@nearune.ai</a>. Please include your room code (shown at the top of the app) and which device you're using, such as an iPhone or iPad, so we can look into it quickly.</p>

    <h2>Common questions</h2>
    <ul>
      <li><strong>I lost my room link.</strong> On the Nearune start page, choose the option to email yourself a recovery link, using the same email you registered with.</li>
      <li><strong>"Use my current location" doesn't fill in my city.</strong> Allow location access for Nearune when asked (Settings &rsaquo; Nearune &rsaquo; Location), or simply type your city and pick it from the list.</li>
      <li><strong>My partner's weather or local story is missing.</strong> Make sure each of you has set a city. Stories refresh through the day and can take a minute to appear.</li>
      <li><strong>I want my data deleted.</strong> Open the app and choose "Delete my data", or email us and we'll do it for you.</li>
      <li><strong>Report or block something.</strong> Use the report and block options next to your partner's photo, answer or comment.</li>
    </ul>

    `
  );
}
