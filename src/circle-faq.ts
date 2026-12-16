// The FAQ guide on the web: nearune.ai/vicini/faq and the support page. The app
// shows the same words: change src/faq.ts in the vicini repo too.
export const FAQ: { title: string; items: { id: string; q: string; a: string }[] }[] = [
  { title: "Getting started", items: [
    { id: 'start', q: "How do I start a group?", a: "Tap “Start a group” on Vicini’s first screen. Choose Friends, Family or Thruple, then fill in the group’s name, your name and your city. After that, tap “+ Add someone” to send the invite link." },
    { id: 'join', q: "How do I join a group?", a: "Open the invite link you were sent. Or copy it and paste it under “Got an invite?” on Vicini’s first screen." },
    { id: 'size', q: "How many people can be in a group?", a: "Friends and Family groups hold up to 6 people. A Thruple is for three partners, 18 and older." },
    { id: 'names', q: "What are the names at the top?", a: "Each name is a person in your group, with yours last. Tap a name to open that person’s world: their time, their weather, their answer, and their Local, Puzzle and Never Have I Ever." },
  ] },
  { title: "Every day", items: [
    { id: 'question', q: "How does the daily question work?", a: "Everyone in the group gets the same question each day. Once you’ve answered, you see what everyone else said." },
    { id: 'local', q: "What’s in Local?", a: "A story from near each person, popular music and movies where they are, and the photos, videos and links they share with the group." },
    { id: 'puzzle', q: "How does the puzzle work?", a: "Vicini picks one person to load a picture and ask a question about it. The others guess the answer, once a day each. More pieces open on every day that everyone answers the daily question. The right guess opens the whole picture." },
    { id: 'never', q: "How does Never Have I Ever work?", a: "Everyone sees the same line. Tap “I have” if you’ve done it, or “Never” if you haven’t. Once you’ve answered, you see who has and who never has. The next one opens when everyone has answered, or tomorrow." },
  ] },
  { title: "Friend Group Trivia (FGT)", items: [
    { id: 'fgt', q: "What is Friend Group Trivia?", a: "Trivia about the three of you, not general knowledge. It’s the game behind the curtain in a Thruple, and whoever knows the other two best wins." },
    { id: 'fgt-open', q: "How do we open it?", a: "Joining isn’t enough: all three of you need to answer the same day’s question. Then the curtain can be opened, and the game stays open from then on." },
    { id: 'fgt-play', q: "How do we play?", a: "Each round, one of you is the star and answers 5 questions about yourself. The other two guess what the star picked. You don’t have to play at the same time. When all three of you are done, the real answers show one by one." },
    { id: 'fgt-score', q: "How does scoring work?", a: "Each right guess is 100 points, and getting all 5 right adds 100 more. After three rounds everyone has been the star once, and the highest score wins. There are no prizes and nothing to buy." },
    { id: 'voice', q: "What is Voice of the day?", a: "A guessing game for the three of you. Once you’ve all recorded your voice and joined, one of your three voices reads the day’s question every day, in another language. The other two guess whose voice it is. The answer shows when both have guessed, or the next day. Each right guess adds 100 points to Friend Group Trivia." },
  ] },
  { title: "Your group", items: [
    { id: 'language', q: "How do I change my language?", a: "In the app, tap “Language” at the bottom of Vicini’s first screen. Each person in a group reads it in their own language. To see what someone actually wrote, tap “Show original” under it." },
    { id: 'web', q: "What’s only in the app?", a: "Sharing photos, videos and links, writing comments, recording your voice, the voice game, getting notifications, blocking someone and paying for the group. On the web you can answer, play and see everyone’s world." },
    { id: 'cost', q: "What does it cost?", a: "30 days free for the whole group, with no payment details needed. Nobody is asked to pay until after the 30th day. After that, a group pass is $4.99 a month in the US for the whole group, paid by one member. Prices vary by country. Nothing renews by itself. If nobody pays, the group pauses." },
    { id: 'pays', q: "Who pays?", a: "The sky spin picks at random from whoever has paid the fewest months, so everyone has a turn before anyone pays again. If it isn’t paid within 3 days, anyone in the group can pay. The month counts for whoever paid, and the person who was picked stays in the spin." },
    { id: 'paused', q: "What happens if nobody pays?", a: "The group is paused. Your last question, its answers and everyone’s cards stay visible. New questions start again when someone pays." },
    { id: 'paid', q: "I paid and the group is still paused", a: "Open the group and tap “Already paid? Check again”. If that doesn’t help, email support@nearune.ai." },
    { id: 'refund', q: "How do I get a refund?", a: "Refunds are handled by the store where you paid. Ask there, in your purchase history. If the month that was refunded is still running, the group is paused until someone pays." },
  ] },
  { title: "Safety and privacy", items: [
    { id: 'report', q: "How do I report or block someone?", a: "In the app, tap ⋯ next to anything they shared, or on their card. You can also tap “Report a concern” at the bottom of the group. The person who started the group can remove anyone." },
    { id: 'leave', q: "How do I leave and delete my data?", a: "Tap “Leave group” at the bottom of the group. Everything you shared in that group is deleted, and you’ll need a new invite to come back." },
  ] },
];
