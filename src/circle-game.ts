// Friend Group Trivia (FGT): the surprise game in Thruple groups (Mark, Dec 15).
//
// A closed curtain until all three have answered the same day's question once.
// Then, each round, one of the three is in the spotlight and answers 5 questions
// about themselves; the other two guess. Nobody sees any picks until all three
// are in, so everyone plays when they have time. After three rounds everyone
// has been the star and the one who knows the others best wins. No prizes.
//
// Pure rules here (no storage, no network). It's a surprise to users but not to
// the stores: the review notes describe it and link a demo group with it open.

export const PER_ROUND = 5;
export const POINTS = 100;
export const PERFECT = 100; // extra for 5 out of 5

// [asked to the star, asked about the star, four choices]. Sweet and funny only.
type Q = [string, string, [string, string, string, string]];
export const QUESTIONS: Q[] = [
  ["What would you grab at 2 a.m. from the kitchen?", "What would {star} grab at 2 a.m. from the kitchen?", ["Cold leftovers", "Something sweet", "Cheese, standing up", "Nothing, I'm asleep"]],
  ["What's your worst habit in the car?", "What's {star}'s worst habit in the car?", ["Singing loudly", "Giving directions", "Falling asleep", "Changing the music"]],
  ["You win a free day off. What happens first?", "{star} wins a free day off. What happens first?", ["Back to sleep", "A big breakfast", "Out the door", "A very long list"]],
  ["What do you do when you're lost?", "What does {star} do when lost?", ["Ask a stranger", "Trust the map", "Trust my instincts", "Call one of you"]],
  ["Which superpower would you pick?", "Which superpower would {star} pick?", ["Flying", "Stopping time", "Reading minds", "Teleporting"]],
  ["What's your role on a road trip?", "What's {star}'s role on a road trip?", ["Driver", "DJ", "Snack manager", "Asleep in the back"]],
  ["What makes you cry in a movie?", "What makes {star} cry in a movie?", ["The dog", "The reunion", "The sad song", "I never cry. Really."]],
  ["How early are you for a flight?", "How early is {star} for a flight?", ["Hours early", "Right on time", "Running to the gate", "What flight?"]],
  ["What's your karaoke move?", "What's {star}'s karaoke move?", ["A power ballad", "A rap I half know", "Only duets", "Hiding in the bathroom"]],
  ["What would you save first from a tipping boat?", "What would {star} save first from a tipping boat?", ["The phone", "The snacks", "The two of you", "My hair"]],
  ["What do you do when you're annoyed?", "What does {star} do when annoyed?", ["Go very quiet", "Say it right away", "Clean something", "Say \"I'm fine\""]],
  ["Pick your perfect Sunday.", "Pick {star}'s perfect Sunday.", ["Never leaving bed", "Brunch that becomes dinner", "A long walk", "Fixing something at home"]],
  ["What's the first thing you check in the morning?", "What's the first thing {star} checks in the morning?", ["Messages", "The weather", "The news", "The fridge"]],
  ["Which would you give up last?", "Which would {star} give up last?", ["Coffee or tea", "Bread", "Chocolate", "Hot showers"]],
  ["What would your reality show be about?", "What would {star}'s reality show be about?", ["Cooking disasters", "Losing my keys", "Bossing people around", "Being adorable"]],
  ["How do you pack a suitcase?", "How does {star} pack a suitcase?", ["A week ahead", "The night before", "Ten minutes before", "Someone else does it"]],
  ["What's your dance floor style?", "What's {star}'s dance floor style?", ["First one on it", "Only the slow ones", "The same two moves", "Guarding the coats"]],
  ["What would you do with a surprise $100?", "What would {star} do with a surprise $100?", ["Dinner for three", "Save it", "Spend it in an hour", "Buy a plant"]],
  ["What scares you most?", "What scares {star} most?", ["Spiders", "Heights", "Phone calls", "An empty fridge"]],
  ["What kind of texter are you?", "What kind of texter is {star}?", ["Instant reply", "Three days later", "Only emoji", "Full paragraphs"]],
  ["Your ideal pet?", "{star}'s ideal pet?", ["A big dog", "A judgmental cat", "Something with feathers", "A very calm rock"]],
  ["Which chore do you secretly like?", "Which chore does {star} secretly like?", ["Dishes", "Laundry", "Groceries", "None. Not one."]],
  ["What do you order when you can't decide?", "What does {star} order when they can't decide?", ["The usual", "The special", "Whatever you're having", "Two things"]],
  ["Which weather is you?", "Which weather is {star}?", ["Bright sun", "Cozy rain", "Big wind", "Sudden thunder"]],
  ["What's your hidden talent?", "What's {star}'s hidden talent?", ["Great impressions", "Parking anywhere", "Remembering everything", "Napping on command"]],
  ["What do you do at a party?", "What does {star} do at a party?", ["Talk to everyone", "Find the pet", "Find the food", "Leave without saying bye"]],
  ["Pick a place to live for a year.", "Pick where {star} would live for a year.", ["By the sea", "In the mountains", "A huge city", "A tiny village"]],
  ["What would you be famous for?", "What would {star} be famous for?", ["A song", "A recipe", "An invention", "A scandal"]],
  ["How do you watch a series?", "How does {star} watch a series?", ["All in one night", "One a day", "Asleep by minute ten", "Reading the ending first"]],
  ["What's your breakfast?", "What's {star}'s breakfast?", ["Just coffee or tea", "Eggs", "Something sweet", "Breakfast is lunch"]],
  ["What's the best gift for you?", "What's the best gift for {star}?", ["Something handmade", "A trip", "Something practical", "Time together"]],
  ["What do you do with a spider in the house?", "What does {star} do with a spider in the house?", ["Carry it outside", "Scream", "Name it", "Move out"]],
  ["Which would you pick for one year?", "Which would {star} pick for one year?", ["No phone", "No sweets", "No music", "No complaining"]],
  ["How do you say sorry?", "How does {star} say sorry?", ["With words", "With food", "With a hug", "With a joke"]],
  ["What's always in your bag or pockets?", "What's always in {star}'s bag or pockets?", ["Snacks", "Old receipts", "Lip balm", "Everything we own"]],
  ["What's your alarm clock style?", "What's {star}'s alarm clock style?", ["Up before it rings", "One snooze", "Nine snoozes", "What alarm?"]],
  ["Which job would you try for a day?", "Which job would {star} try for a day?", ["Pilot", "Baker", "Detective", "Zookeeper"]],
  ["What's your photo face?", "What's {star}'s photo face?", ["Big smile", "Eyes closed", "Serious model", "Hiding behind someone"]],
  ["What do you do in a board game?", "What does {star} do in a board game?", ["Play to win", "Forget the rules", "Make new rules", "Be the banker"]],
  ["What's your comfort food?", "What's {star}'s comfort food?", ["Soup", "Pasta", "Fries", "Ice cream"]],
  ["What would you do in a power cut?", "What would {star} do in a power cut?", ["Light candles", "Tell ghost stories", "Go to bed", "Worry about the freezer"]],
  ["Which season are you?", "Which season is {star}?", ["Spring", "Summer", "Fall", "Winter"]],
  ["What's your shopping style?", "What's {star}'s shopping style?", ["In and out", "Every aisle", "Online at midnight", "Returning it all"]],
  ["What's your secret snack?", "What's {star}'s secret snack?", ["Chips", "Chocolate", "Cereal from the box", "Your snacks"]],
  ["What wins you over fastest?", "What wins {star} over fastest?", ["A good laugh", "A good meal", "Kindness", "A dog"]],
];

export type Round = { n: number; star: string; qs: number[]; picks: Record<string, number[]>; at: string };
export type Game = { open?: boolean; round?: Round; totals: Record<string, number>; deck: number[]; starred: string[] };
type GameGroup = { groupType: string; order: string[]; answers: Record<string, Record<string, unknown>>; game?: Game };

export function randInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  for (;;) { const x = crypto.getRandomValues(new Uint32Array(1))[0]; if (x < limit) return x % n; }
}
function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** All three have answered the same day at least once. */
export function curtainOpen(g: GameGroup): boolean {
  if (g.groupType !== "thruple" || g.order.length !== 3) return false;
  return !!g.game?.open || Object.values(g.answers).some((d) => g.order.every((m) => !!d[m]));
}
export const roundDone = (g: GameGroup) => !!g.game?.round && g.order.every((m) => !!g.game!.round!.picks[m]);

/** Makes sure there's a round that fits the three people here now. Returns true if it changed anything. */
export function ensureRound(g: GameGroup): boolean {
  if (!curtainOpen(g)) return false;
  const here = (m: string) => g.order.includes(m);
  const ga = g.game;
  if (ga?.open && ga.round && here(ga.round.star) && Object.keys(ga.totals).every(here)) return false;
  // First time, or someone left and a new person joined: a fresh show.
  g.game = { open: true, totals: {}, starred: [], deck: ga?.deck || [] };
  deal(g);
  return true;
}
function deal(g: GameGroup) {
  const ga = g.game!;
  if (ga.deck.length < PER_ROUND) ga.deck = shuffled(QUESTIONS.length);
  const left = g.order.filter((m) => !ga.starred.includes(m));
  const star = left[randInt(left.length)];
  ga.round = { n: (ga.round?.n || 0) + 1, star, qs: ga.deck.splice(0, PER_ROUND), picks: {}, at: new Date().toISOString() };
}

export const validPicks = (p: unknown): p is number[] => Array.isArray(p) && p.length === PER_ROUND && p.every((x) => Number.isInteger(x) && x >= 0 && x < 4);

/** One person's picks for this round. They can't be changed afterwards. */
export function play(g: GameGroup, mid: string, n: number, picks: number[]): boolean {
  const r = g.game?.round;
  if (!r || r.n !== n || r.picks[mid] || !g.order.includes(mid)) return false;
  r.picks[mid] = picks;
  if (roundDone(g)) {
    for (const m of g.order) if (m !== r.star) g.game!.totals[m] = (g.game!.totals[m] || 0) + score(r, m);
    g.game!.starred.push(r.star);
  }
  return true;
}
export function score(r: Round, mid: string): number {
  const truth = r.picks[r.star], mine = r.picks[mid];
  if (!truth || !mine || mid === r.star) return 0;
  const right = mine.filter((x, i) => x === truth[i]).length;
  return right * POINTS + (right === PER_ROUND ? PERFECT : 0);
}
const finale = (g: GameGroup) => roundDone(g) && g.order.every((m) => g.game!.starred.includes(m));

/** Points won outside the show (circle-voice-game.ts). False while there's no show they can count in: before it opens, or once its winner is announced. */
export function addPoints(g: GameGroup, points: Record<string, number>): boolean {
  if (!curtainOpen(g) || !g.game?.round || finale(g)) return false;
  for (const [m, p] of Object.entries(points)) if (g.order.includes(m)) g.game.totals[m] = (g.game.totals[m] || 0) + p;
  return true;
}

/** Deals the next round. Two taps at once deal only one. */
export function nextRound(g: GameGroup, n: number): boolean {
  if (!roundDone(g) || g.game!.round!.n !== n) return false;
  if (finale(g)) { g.game!.totals = {}; g.game!.starred = []; }
  deal(g);
  return true;
}

/** What one person may see. Other people's picks stay out until all three are in. */
export function gameView(g: GameGroup, me: string) {
  if (g.groupType !== "thruple") return null;
  if (!curtainOpen(g) || !g.game?.round) return { open: false as const };
  const ga = g.game, r = ga.round!, done = roundDone(g), end = finale(g);
  const top = Math.max(0, ...g.order.map((m) => ga.totals[m] || 0));
  return {
    open: true as const, round: r.n, part: Math.min(3, ga.starred.length + (done ? 0 : 1)), star: r.star,
    questions: r.qs.map((i) => ({ you: QUESTIONS[i][0], them: QUESTIONS[i][1], choices: QUESTIONS[i][2] })),
    mine: r.picks[me] || null,
    played: g.order.filter((m) => !!r.picks[m]),
    reveal: done ? { picks: r.picks, points: Object.fromEntries(g.order.filter((m) => m !== r.star).map((m) => [m, score(r, m)])) } : null,
    totals: ga.totals,
    winners: end ? g.order.filter((m) => (ga.totals[m] || 0) === top) : null,
  };
}
