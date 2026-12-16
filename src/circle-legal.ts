// Vicini's FAQ, support, privacy, terms and child safety pages: nearune.ai/vicini/faq, /vicini/support,
// /vicini/privacy, /vicini/terms and /vicini/child-safety. The app and both store listings link here.
import { legalPageShell } from "./page";
import { FAQ } from "./circle-faq";

const MAIL = '<a href="mailto:support@nearune.ai?subject=Vicini">support@nearune.ai</a>';

function shell(title: string, body: string): string {
  // Same page frame as Nearune's, with Vicini's own name and footer links.
  return legalPageShell(title, body)
    .replace("— Nearune</title>", "— Vicini by Nearune</title>")
    .replace(/<a class="back"[\s\S]*?<\/a>/, "")
    .replace(/<p class="foot-nav">[\s\S]*?<\/p>/, '<p class="foot-nav"><a href="/vicini/faq">FAQ</a> &nbsp;·&nbsp; <a href="/vicini/support">Support</a> &nbsp;·&nbsp; <a href="/vicini/privacy">Privacy</a> &nbsp;·&nbsp; <a href="/vicini/terms">Terms</a> &nbsp;·&nbsp; <a href="/vicini/child-safety">Child safety</a></p>');
}

// Each answer opens on a tap; a link like /vicini/faq#fgt opens that part.
const guide = () => '<style>details{border-top:1px solid var(--line);padding:12px 0}summary{cursor:pointer;font-weight:700;line-height:1.5}details p{margin:8px 0 0}</style>' +
  FAQ.map((part) => "<h2>" + part.title + "</h2>" + part.items.map((x) => '<details id="' + x.id + '"><summary>' + x.q + "</summary><p>" + x.a.replace("support@nearune.ai", MAIL) + "</p></details>").join("")).join("") +
  '<script>(function(){function go(){var h=location.hash.slice(1),d=h&&document.getElementById(h);if(!d)return;Array.prototype.forEach.call(document.querySelectorAll("details"),function(x){if(x.id.indexOf(h)===0)x.open=true;});d.scrollIntoView();}go();window.addEventListener("hashchange",go);})();</script>';
const faq = () => shell("FAQ", `<h1>How Vicini works</h1>
<p class="updated">Tap a question to see the answer. Still stuck? Email ${MAIL}.</p>
${guide()}
<p><a href="/vicini">Open Vicini</a></p>`);

const support = () => shell("Support", `<h1>Vicini Support</h1>
<p class="updated">Vicini by Nearune: one question a day for your whole group.</p>
<h2>Contact us</h2>
<p>Email ${MAIL}. Please include your group's name and whether you use iPhone or Android. We reply within a couple of days.</p>
${guide()}`);

const privacy = () => shell("Privacy Policy", `<h1>Vicini Privacy Policy</h1>
<p class="updated">Last updated December 16, 2026</p>
<p>Vicini by Nearune lets a small private group answer one question a day. This page says what we collect and why. Vicini has no ads, no tracking and no accounts, and we don't sell your data.</p>
<h2>What we store</h2>
<ul>
<li>The name and city you type when you start or join a group, and the time zone for that city.</li>
<li>The language you read Vicini in.</li>
<li>Your answers to the daily questions, and comments on them. We keep them for 60 days: the 60 most recent days on which anyone in the group answered. Older ones are deleted.</li>
<li>The photo or video you share, its comment, and one link with its note, until you replace or delete it, or leave.</li>
<li>Puzzle pictures with their questions and answers, until the group moves on to the next picture, and guesses.</li>
<li>Your Never Have I Ever answers, for the 30 most recent rounds.</li>
<li>If you record your voice: a code for the voice made from it, and when you agreed. We don't keep the recording.</li>
<li>If you turn on notifications: your phone's notification code.</li>
<li>If you block someone: that you did. If you report someone: the report, so we can look into it. We keep reports even after one of you leaves.</li>
<li>In a Thruple, your picks and points in the group's game, until the next round or show starts, and your guesses in the voice game, until the second day after.</li>
<li>The group's name and type, who started it and when people joined.</li>
<li>If you buy a group pass: the store's transaction number, the date, and the name you use in the group, so the group can see it's paid. We never see your card or your store account.</li>
</ul>
<p>The key that lets you into a group is kept on your phone. We keep only a scrambled copy of it.</p>
<p>We never use your phone's location unless you tap "Locate me". Then your position, rounded to about a kilometer, is used once to find your city. We keep only the city.</p>
<h2>Who can see it</h2>
<p>Only the people in your group see your name, city, local time, weather, answers, photos, videos, links, comments, puzzle pictures and game answers, and can play your voice. If you block someone, you stop seeing what they share. They can still see what you share. Anyone who has the group's invite link can see the group's name and members' first names, and can join until it's full, so share the link only with people you know. The person who started the group can replace the link at any time.</p>
<h2>Services that help run Vicini</h2>
<p>These companies receive what's listed here, only for the purpose named.</p>
<ul>
<li><strong>Railway</strong> hosts the service and its storage.</li>
<li><strong>ipapi.co</strong> receives your IP address when you open the start or join form, to suggest your city. We don't save the address, and you can type a different city.</li>
<li><strong>Google Translate</strong>, with <strong>MyMemory</strong> as a backup, receives the text of answers, comments, photo and link notes, puzzle questions and answers, and story headlines, to translate them for a member who reads in another language. We don't add anyone's name to it, and we don't save the translation.</li>
<li><strong>Anthropic</strong> (maker of Claude) runs our safety check: it receives photos, still pictures from videos, their comments, links with their notes, and puzzle pictures with their questions and answers, before they're shared. It also receives puzzle guesses with the right answer to check them, city names and news headlines to pick local stories, and a city name that looks misspelled. It translates Vicini's own wording, such as buttons and questions. It doesn't receive your answers to the daily questions. Comments on answers are checked for hurtful words on our own server.</li>
<li><strong>ElevenLabs</strong> is used only if you choose to record your voice. It receives the recording, after you agree, and makes a voice that reads what you wrote to your group and, only if you join the voice game in a Thruple, the day's question. When someone taps to hear it, it receives the text being read. Everything else is read aloud by the phone's own voice.</li>
<li><strong>Open-Meteo</strong> receives the city you typed, to find its time zone and location, and looks up the weather when Apple's service isn't available.</li>
<li><strong>OpenStreetMap</strong> receives your rounded position, only when you tap "Locate me".</li>
<li><strong>Apple WeatherKit</strong> receives the city's location, to show its weather and sky.</li>
<li><strong>Google News</strong> receives your city's name, to find a local story.</li>
<li><strong>Apple</strong>, <strong>Deezer</strong> and <strong>The Movie Database</strong> provide song and movie charts. They receive only a country, and the titles of songs on the chart.</li>
<li><strong>Apple</strong> and <strong>Google</strong> deliver notifications. They receive your phone's notification code and the notification's text, which can include your group's name.</li>
<li><strong>Slack</strong>, where our private team works, gets a note with the group's name and the person's first name when a group starts or someone joins, and when something is reported or blocked by our safety check, with the reason and any note written in the report. It never includes your answers or photos.</li>
<li><strong>Apple or Google</strong> takes the payment for a group pass, and <strong>RevenueCat</strong> confirms it to us. RevenueCat receives a random code for you and your group, not your name or your answers.</li>
</ul>
<h2>Vicini and Nearune</h2>
<p>Nearune is our separate app for two people, and you never need it to use Vicini. If you start or join a group from your Nearune room, your name and city are added to the group when you tap. Nothing else from that room is shared. If you connect your Nearune with a code, your group sees your song for today and the city you're traveling in, and your shared photo only if you turn that on. Nothing about the other person in your room is shared. You can disconnect in either app. Your partner in that room can see a crown for a group you started or joined from the room, with its name and how many people are in it. For any other group you connect, they see one only if you turn it on. If you choose to start a Nearune room from Vicini, your name and city are filled in on your own phone.</p>
<h2>Deleting your data</h2>
<p>Everything you shared in a group is deleted when you tap "Leave group", when the person who started the group removes you, or when the group itself is deleted, which happens when its last member leaves.</p>
<p>Your name, city, answers, comments, link, guesses and game answers are deleted right away, along with the stored files of your photo, video and puzzle pictures. At the same moment we stop using your voice and ask ElevenLabs to delete it. If that doesn't go through, we keep asking until it does.</p>
<p>We keep reports, and the date and store transaction number of a past purchase so it can't be used twice. You can also ask us by email to delete anything.</p>
<h2>Reporting</h2>
<p>Tap ⋯ next to anything someone shared to report it to us, or to block them. "Report a concern" opens an email to us. We read it only to look into what you reported.</p>
<h2>Children</h2>
<p>Vicini isn't directed at children and isn't intended for anyone under 16. Thruple groups are for adults 18 and older.</p>
<h2>Contact</h2>
<p>${MAIL}</p>`);

const terms = () => shell("Terms of Service", `<h1>Vicini Terms of Service</h1>
<p class="updated">Last updated December 15, 2026</p>
<p>These terms cover Vicini by Nearune. By starting or joining a group, you agree to them.</p>
<h2>Your group and its link</h2>
<p>Anyone with the invite link can join until the group is full. Share it only with people you know.</p>
<h2>Age</h2>
<p>You must be 16 or older to use Vicini, and 18 or older to start or join a Thruple group.</p>
<h2>Acceptable use</h2>
<p>There is no tolerance for abusive or objectionable content. Don't post anything unlawful, harassing, threatening, hateful or sexually exploitative, or anything that isn't yours to share. We review reports and can remove content, people or whole groups that break these terms.</p>
<h2>The group pass</h2>
<p>30 days free for the whole group, with no payment details needed. Nobody is asked to pay until after the 30th day. After that, a group pass is $4.99 a month in the US for the whole group, paid by one member. Prices vary by country. Nothing renews by itself. If nobody pays, the group pauses. Each group pass lasts one month and is bought through the App Store or Google Play at the price shown there. The sky spin is a way for a group to take turns. Nobody is charged by it, and nobody has to buy. If nobody does, the group is paused. Refunds are handled by Apple or Google under their own rules. If the month that was refunded is still running, the group is paused until someone pays.</p>
<h2>Your content</h2>
<p>Your answers stay yours. You're responsible for what you post.</p>
<h2>No warranty</h2>
<p>Vicini is provided "as is". To the fullest extent permitted by law, we aren't liable for indirect or consequential damages, including loss of data.</p>
<h2>Governing law</h2>
<p>These terms are governed by the laws of the State of California.</p>
<h2>Contact</h2>
<p>${MAIL}</p>`);

// Google Play asks every app in its Social category for this page (Child Safety Standards policy).
const SAFE = '<a href="mailto:childsafety@nearune.ai?subject=Vicini%20child%20safety">childsafety@nearune.ai</a>';
const childSafety = () => shell("Child Safety Standards", `<h1>Vicini Child Safety Standards</h1>
<p class="updated">Last updated December 16, 2026</p>
<p>Vicini by Nearune is published by JHB Enterprises LLC. It lets a small private group answer one question a day. We have zero tolerance for child sexual abuse and exploitation (CSAE). These standards apply to everyone who uses Vicini.</p>
<h2>Who can use Vicini</h2>
<p>Vicini isn't directed at children. You must be 16 or older to use it, and 18 or older to start or join a Thruple group. If we learn that someone is too young, we remove them from the group.</p>
<h2>How people meet on Vicini</h2>
<p>They don't meet here. Groups are private, hold up to six people, and can only be joined with an invite link. There is no public feed, no public profiles and no way to search for people. The person who started a group can remove anyone and replace the link.</p>
<h2>What is prohibited</h2>
<p>Anything that sexually exploits, abuses or endangers a child is strictly prohibited. This includes child sexual abuse material (CSAM), grooming, and sexual content involving anyone under 18.</p>
<h2>How to report</h2>
<p>In the app, tap ⋯ next to anything someone shared, or on their card, then "Report this". Pick a reason and add a note if you'd like. You can also block the person there, or email ${SAFE}. We review reports promptly.</p>
<h2>What we do</h2>
<p>Photos, still pictures from videos, and links are checked automatically before they're shared. When we learn of content or behavior that breaks these standards, we remove it and the people responsible, and close the group if needed. We report apparent CSAM to the National Center for Missing &amp; Exploited Children (NCMEC), and to law enforcement as required by law.</p>
<h2>Contact</h2>
<p>Our child safety point of contact is Mark Berenstein. Email ${SAFE}.</p>`);

export function circleLegalPage(path: string): string | null {
  const m = path.match(/^\/vicini\/(faq|support|privacy|terms|child-safety)\/?$/);
  return !m ? null : m[1] === "faq" ? faq() : m[1] === "support" ? support() : m[1] === "privacy" ? privacy() : m[1] === "child-safety" ? childSafety() : terms();
}
