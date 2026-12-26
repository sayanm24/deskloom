// Decides what a pet feels and says. No drawing here: it gets events (a key, the pointer, music) and calls back.
// Words are only counted, never read: a key arrives without its letter.
import type { Mood } from "./petface";

export interface MindCfg { feelings: boolean; patience: number; tired: string; woken: string; nap: number; lively: number; talk: boolean; bedtime?: boolean }
/** p: who wins (higher), ms: how long, cool: seconds before it may come again, odds: how often it also says something. */
interface Rule { p: number; ms: number; cool?: number; odds?: number; say?: string[] }
export const RULES: Record<Mood, Rule> = {
  calm: { p: 0, ms: 0 }, focus: { p: 1, ms: 0, odds: 0.35, say: ["We've got this.", "Full focus.", "In the zone."] },
  dance: { p: 1, ms: 0, odds: 0.3, say: ["This is my song!", "Dance with me!", "Boop boop!"] }, sing: { p: 1, ms: 0, odds: 0.3, say: ["La la laaa!", "Sing with me!", "Do re mi…"] },
  rage: { p: 1, ms: 0, odds: 0.5, say: ["LET'S GOOO!", "Louder!", "Bang your head!"] }, chill: { p: 1, ms: 0, odds: 0.3, say: ["This one is nice.", "Mmm, so smooth.", "Good vibes."] },
  blue: { p: 1, ms: 0, odds: 0.3, say: ["This one hits deep.", "I feel this song.", "I'm here with you."] },
  festive: { p: 1, ms: 0, odds: 0.5, say: ["Dhak time!", "Everybody dance!", "Festival mode!"] }, romance: { p: 1, ms: 0, odds: 0.4, say: ["Aww, a love song.", "So sweet…", "Who is it for?"] }, devotion: { p: 1, ms: 0, odds: 0.3, say: ["So peaceful.", "Breathe in…"] }, hype: { p: 1.4, ms: 0, odds: 0.8, say: ["THE DROP!", "Here it comes!", "WOOO!"] },
  chat: { p: 1, ms: 0 }, scold: { p: 5.6, ms: 5000 },
  sleepy: { p: 1, ms: 0, odds: 0.4, say: ["It's late, you know.", "Bedtime soon?", "Five more minutes…"] },
  bored: { p: 2, ms: 9000, odds: 0.5, say: ["La la la…", "So quiet here.", "Want to play?"] }, sad: { p: 2, ms: 8000, cool: 600, odds: 1, say: ["Do you still see me?", "A pat would be nice.", "I miss you."] },
  cold: { p: 2, ms: 6000, cool: 1200, odds: 0.6, say: ["Brrr!", "Is it snowing?", "So chilly!"] },
  curious: { p: 3, ms: 3600, cool: 14, odds: 0.45, say: ["What's that?", "Hmm?", "Is that for me?"] }, shy: { p: 3, ms: 4200, cool: 20, odds: 0.6, say: ["D-don't stare…", "You're so close!", "Eek, hi."] },
  eat: { p: 3, ms: 7000, cool: 420, odds: 0.6, say: ["Nom nom.", "Snack time!", "Want a bite?"] }, hiccup: { p: 3, ms: 5200, cool: 300 },
  yawn: { p: 3, ms: 3400, odds: 0.5, say: ["So sleepy…", "Getting cozy.", "Aaah…"] }, stretch: { p: 3, ms: 2800, odds: 0.6, say: ["Good nap!", "Mmm, stretch.", "I'm up, I'm up."] },
  proud: { p: 3, ms: 5200, cool: 240, odds: 1, say: ["We did great today.", "Look at us go.", "Good work, team."] },
  cheer: { p: 3.5, ms: 5000 }, excited: { p: 3.6, ms: 4600 },
  tired: { p: 4, ms: 0, odds: 0.3, say: ["My little paws…", "A break soon?"] }, sleep: { p: 5, ms: 0 }, dream: { p: 5, ms: 0 },
  tickle: { p: 6, ms: 1900, odds: 0.7, say: ["Hee hee! Stop it!", "Not the tummy!", "That tickles!"] }, dizzy: { p: 6, ms: 4200, cool: 12, odds: 0.8, say: ["Everything is spinning…", "Stop the ride!", "Are there two of you?"] },
  wow: { p: 6, ms: 1700, cool: 45, odds: 0.7, say: ["Whoa!", "So fast!", "Eep!"] },
  happy: { p: 7, ms: 1300 }, love: { p: 7.1, ms: 2400, odds: 0.5, say: ["I love you too!", "More pats, please.", "Best human ever."] },
  fly: { p: 7.5, ms: 700, odds: 0.5, say: ["Wheee!", "I'm flying!", "Higher!"] },
  cross: { p: 8, ms: 3800 }, startled: { p: 9, ms: 1000 },
};
/** What the app may try out, in the order of the panel. */
export const TRY: [Mood, string, string][] = [
  ["happy", "Happy", "You stroke its head."], ["love", "In love", "You stroke its head for a while."], ["tickle", "Ticklish", "You click or rub its tummy."], ["shy", "Shy", "You click its face, rest the pointer on it, or stop after a long cuddle."],
  ["curious", "Curious", "A new song starts, you search with Ctrl+F, or the pointer stops next to it."], ["focus", "Focused", "You type steadily for ten seconds."], ["excited", "Excited", "You reach 100, 250 or 500 words."], ["proud", "Proud", "You save with Ctrl+S after some work, or pause after 80 words."], ["cheer", "Cheering", "A new hour begins."],
  ["dance", "Dancing", "A song with a steady beat."], ["sing", "Singing", "It takes turns with dancing."], ["festive", "Festive", "Dhak, dhol and puja songs."], ["hype", "Hyped", "The beat drops."], ["rage", "Headbanging", "Hard, loud songs."], ["chill", "Chilling", "Calm songs, and soft openings."], ["romance", "Romantic", "Love songs, by their title."], ["devotion", "Devotional", "Aarti, bhajan and mantra, by their title."], ["blue", "Touched", "Slow songs that stay sad."],
  ["chat", "Talking", "You talk into the microphone."], ["scold", "Bedtime!", "It is after 2 at night."], ["eat", "Snack", "Now and then, when you are not typing."], ["wow", "Surprised", "You type very fast, or hold Backspace and delete a lot."], ["startled", "Startled", "You wake it by typing or by clicking it."], ["cross", "Angry", "You type past its patience, or wake it up."], ["tired", "Tired", "You have typed a lot without a break."],
  ["bored", "Bored", "Nothing happens, or you only scroll for four minutes."], ["sad", "Lonely", "You were away for eight minutes, or did not touch it for twelve."], ["yawn", "Yawning", "Before a nap, and at midnight."], ["stretch", "Stretching", "You wake it gently with the mouse."], ["sleepy", "Sleepy", "After 11 at night."], ["sleep", "Asleep", "You are away, or it is after 1 at night."], ["dream", "Dreaming", "It has slept for a while."],
  ["dizzy", "Dizzy", "You circle it fast with the pointer."], ["hiccup", "Hiccup", "Now and then."], ["cold", "Cold", "It is 16° or less outside, by your weather widget."], ["fly", "Carried", "You drag it."]];
/** Late at night, by this PC's own clock, so it is right in every country. Three short lines fit in the bubble. */
const BED = ["It's past midnight. Go to sleep!", "Bed time! Tomorrow needs you too.", "Save your work and go to sleep."], OFF = "It's 1 already… I'm going to sleep. You too!";
const SCOLD = ["Oi, night owl! Adults need 7 hours of sleep.", "Sleep! That's when your brain saves what you learned.", "Silly human! A tired brain makes more mistakes.", "Enough, sleepyhead! The work can wait till morning."];
/** What kind of song is playing. */
export type Tune = "rage" | "dance" | "chill" | "blue" | "festive" | "romance" | "devotion" | "hype";
const REST = 9000, pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Mind {
  mood: Mood = "calm"; cfg!: MindCfg;
  private since = 0; private until = 0; private cool = new Map<Mood, number>(); private spoke = 0; private asleep = 0;
  private any = Date.now(); private lastKey = 0; private touch = Date.now(); private run = 0; private told = 0; private streak = 0; private goal = 100; private session = 0; private keys: number[] = []; private begun = 0;
  private later: { m: Mood; s: string; t: number } | null = null; private dull = 0; private next = Date.now() + 40000; private hour = new Date().getHours();
  private strokes = 0; private stroked = 0; private petted = 0; private rubs = 0; private turns: [number, number][] = []; private at = [9999, 9999]; private still = 0; private seen = false; private song = 0; private tune: Tune = "dance"; private spoken = 0; private nag = 0; private lateWas = 0; private off = false;
  /** The hour, here so a test can turn the clock. */
  hourNow = () => new Date().getHours();
  /** 1: after midnight it asks you to sleep. 2: from one it sleeps, even while you work. 3: from two till five it also wakes up to scold. */
  private get late() { const h = this.hourNow(); return !this.cfg.feelings || this.cfg.bedtime === false || h > 4 ? 0 : h > 1 ? 3 : h + 1; }
  /** How heavy its eyes are: from 11 at night till 5. */
  get drowsy() { const h = this.hourNow(); return !this.cfg.feelings || this.cfg.bedtime === false || this.demo ? 0 : h === 23 ? 0.5 : h === 0 ? 0.8 : h < 5 ? 1 : 0; }
  /** Music and talking keep it up. */
  private get company() { return !!this.song || Date.now() - this.spoken < 8000; } private temp: number | null = null; private held = false; private demo = 0;
  constructor(private feel: (m: Mood) => void, private speak: (s: string, ms: number) => void, private heart: () => void) {}

  private go(m: Mood, ms: number, now = Date.now()) { const R = RULES[m]; if (m !== this.mood) { this.since = now; if (R.cool) this.cool.set(m, now + ms + R.cool * 1000); } this.mood = m; this.until = ms ? now + ms : 0; this.asleep = m === "sleep" || m === "dream" ? this.asleep || now : 0; this.feel(m); }
  /** A wish to feel something. Stronger feelings and fresh ones are never cut short. */
  private ask(m: Mood, line?: string, ms = RULES[m].ms) {
    const now = Date.now(), R = RULES[m], cur = RULES[this.mood]; if (!this.cfg.feelings || (this.cool.get(m) ?? 0) > now) return false;
    if (m === this.mood) { this.until = Math.max(this.until, now + ms); return true; }
    if (R.p < cur.p || (R.p === cur.p && cur.p > 0) || (this.until && R.p - cur.p < 1 && now - this.since < 1200 && m !== "love")) return false;
    this.go(m, ms, now); if (line) this.talk(line, ms, true); else this.chat(m, ms); return true;
  }
  private chat(m: Mood, ms: number) { const R = RULES[m]; if (R.say && Math.random() < (R.odds ?? 0)) this.talk(pick(R.say), ms || 3200); }
  private talk(s: string, ms: number, must = false) { const now = Date.now(); if (!this.cfg.talk || (!must && now - this.spoke < 14000)) return; this.spoke = now; this.speak(s, Math.min(4200, Math.max(1500, ms))); }
  /** Shows any feeling right away, for the buttons in the panel. */
  show(m: Mood) { const now = Date.now(), s = this.lineFor(m), ms = Math.max(RULES[m].ms, m === "startled" ? 1400 : ["rage", "dance", "sing", "chill", "blue", "festive", "romance", "devotion", "hype"].includes(m) ? 9500 : 4800); this.asleep = 0; this.go(m, ms, now); this.cool.delete(m); this.any = now; this.demo = now + ms; if (s && this.cfg.talk) { this.spoke = now; this.speak(s, 3200); } }
  private lineFor(m: Mood) { return m === "cross" ? this.cfg.tired || "Stop writing! I need some rest." : m === "excited" ? "100 words! Amazing!" : m === "scold" ? pick(SCOLD) : m === "cheer" ? this.clock() : m === "hiccup" ? "" : pick(RULES[m].say ?? [""]); }
  private clock() { const h = new Date().getHours(); return `It's ${h % 12 || 12} o'clock!`; }

  private words(keys: number) { return keys / 5.5; }
  /** The feeling underneath, when nothing special is going on. */
  private base(now: number): Mood {
    if (this.asleep) return Math.floor((now - this.asleep) / 1000) % 26 >= 13 && this.cfg.feelings ? "dream" : "sleep";
    if (!this.cfg.feelings) return "calm"; const idle = now - this.any, quiet = now - this.lastKey;
    if (this.late > 1 && this.off && !this.company) return "sleep";
    if (this.cfg.patience && this.words(this.run) > this.cfg.patience * 0.62) return "tired";
    // Music and talking go on while you type; only the paws go to the keys.
    if (this.song) return this.tune !== "dance" ? this.tune : Math.floor((now - this.song) / 15000) % 2 ? "sing" : "dance";
    if (now - this.spoken < 1400) return "chat";
    if (quiet < 3000 && now - this.begun > 9000 && this.keys.length >= 24 && now - this.keys[0] < 14000) return "focus";
    return this.drowsy && idle > 8000 ? "sleepy" : "calm";
  }
  private settle(now: number) { const b = this.base(now); if (b !== this.mood) { this.go(b, 0, now); this.chat(b, 3400); } else this.until = 0; }

  /** Four times a second. */
  tick() {
    const now = Date.now(), c = this.cfg, idle = now - this.any, quiet = now - this.lastKey, nap = c.nap * 1000; if (this.demo) { if (now < this.demo) return; this.demo = this.asleep = 0; }
    const late = this.late; if (late !== this.lateWas) { this.lateWas = late; this.nag = now + 8000; this.off = late === 3; }
    if (late && now > this.nag && idle < 120000) {
      if (late === 3) { this.nag = now + 600000; this.go("scold", RULES.scold.ms, now); this.talk(pick(SCOLD), 4200, true); return; }
      if (!this.asleep && this.ask("yawn", late === 1 ? pick(BED) : OFF)) { this.off = late > 1; this.nag = now + (late === 1 ? 720000 : 3600000); return; }
    }
    if (this.run && quiet > REST) { const said = this.told; this.run = this.told = 0; if (c.feelings && said) { if (this.mood === "tired" || this.mood === "cross") this.until = 1; this.ask("happy", "Phew, thank you!", 2600); } }
    if (this.until ? now > this.until : now - this.since > 900) this.settle(now);
    if (this.asleep) return;
    if (idle > nap) { this.asleep = now; this.go("sleep", 0, now); return; }
    if (this.cuddled && now - this.cuddled > 2600) { this.cuddled = 0; this.ask("shy", pick(["Th-thank you…", "You made me blush."])); }
    const free = RULES[this.mood].p <= 1.4; if (!c.feelings) return;
    if (this.later && free) { const l = this.later; this.later = null; if (now - l.t < 240000) { this.ask(l.m, l.s); return; } }
    const h = new Date(now).getHours(); if (h !== this.hour) { this.hour = h; if (new Date(now).getMinutes() < 2) this.later = { m: "cheer", s: this.clock(), t: now }; }
    if (quiet > 8000) { if (this.words(this.session) >= 80 && this.ask("proud")) { this.session = 0; return; } }
    // The pointer rests on the face, or next to the pet.
    if (!this.seen && now - this.still > 1200) { const [x, y] = this.at, face = Math.hypot(x / 74, (y - 112) / 52) < 1; if (face ? now - this.still > 1200 : Math.hypot(x, y - 120) < 230) { this.seen = true; this.ask(face ? "shy" : "curious"); } }
    if (this.wiped && now - this.wiped > 900) { this.wiped = 0; this.ask("wow", pick(["All gone?!", "Whoa, so much deleted!"]), 2200); }
    if (!free || this.song || now - this.spoken < 8000) return; const a = Math.min(nap * 0.45, 90000);
    if (idle > nap * 0.84 && this.dull < 9) { this.dull = 9; this.ask("yawn"); return; } if (idle > a && this.dull < 1) { this.dull = 1; this.ask("bored"); return; }
    if (now - this.touch > 720000 && idle < 20000 && quiet > 4000 && this.ask("sad")) { this.touch = now; return; }
    if (now - Math.max(this.lastKey, this.born) > 240000 && idle < 10000 && now - this.aimless > 600000 && this.ask("bored", pick(["Still scrolling?", "What are we looking for?"]))) { this.aimless = now; return; }
    if (this.temp !== null && this.temp <= 16 && quiet > 3000 && this.ask("cold", `Brrr! It's ${Math.round(this.temp)}° outside.`)) return;
    if (now > this.next && c.lively > 0.02) { this.next = now + (60000 + Math.random() * 80000) * (1.7 - 1.3 * c.lively); if (quiet > 5000) this.ask(pick<Mood>(["eat", "eat", "hiccup"])); }
  }
  /** Any key or mouse use. Typing wakes it rudely, the mouse gently. */
  private stir(typing: boolean) {
    const now = Date.now(), slept = this.asleep, away = now - this.any; this.any = now; this.dull = 0; if (!slept || this.demo || (this.late > 1 && !this.company)) return; this.asleep = 0;
    if (away > 480000 && this.cfg.feelings && this.cfg.nap * 1000 < away) { this.go("calm", 0, now); this.since = 0; if (this.ask("sad", "You were gone so long… I missed you.")) return; }
    if (typing && this.cfg.feelings) { this.go("startled", RULES.startled.ms, now); setTimeout(() => { this.go("cross", 3600); this.talk(this.cfg.woken || "Hey! I was sleeping!", 3600, true); }, RULES.startled.ms); } else { this.mood = "calm"; this.since = 0; if (!this.ask("stretch")) this.go("calm", 0, now); }
  }
  /** Keys that are held, by number. It knows save, search and delete; other keys are only counted. */
  private keysDown = new Set<number>(); private wiped = 0; private aimless = 0; private born = Date.now(); private nth = 0; private cuddled = 0;
  free(vk: number) { this.keysDown.delete(vk); if (vk === 8 || vk === 46) this.wiped = 0; }
  private known(vk: number) {
    if (!vk) return; this.keysDown.add(vk); const ctrl = [17, 162, 163].some((k) => this.keysDown.has(k)); if (vk === 8 || vk === 46) this.wiped = Date.now();
    if (ctrl && vk === 83 && this.words(this.session) >= 30 && this.ask("proud", pick(["Saved! Good work.", "Safe and sound. Proud of us!"]))) this.session = 0; if (ctrl && vk === 70) this.ask("curious", "What are we looking for?");
  }
  key(vk = 0) {
    if (this.cfg.feelings && !this.asleep) this.known(vk);
    this.stir(true); if (this.asleep) { this.lastKey = Date.now(); return; } const now = Date.now(), gap = now - this.lastKey, c = this.cfg; if (gap > REST) this.run = this.told = 0; if (gap > 120000) { this.streak = 0; this.goal = 100; } if (gap > 180000) this.session = 0; if (gap > 3000) { this.begun = now; this.keys = []; }
    this.lastKey = now; this.run++; this.streak++; this.session++; this.keys.push(now); if (this.keys.length > 30) this.keys.shift();
    const w = this.words(this.streak); if (w >= this.goal) { this.later = { m: "excited", s: `${this.goal} words! Amazing!`, t: now }; this.goal = this.goal < 250 ? 250 : this.goal < 500 ? 500 : this.goal + 500; }
    if (!c.feelings) return;
    // Too much typing: first slow and sweaty, then it speaks up.
    if (c.patience && this.words(this.run) > c.patience * (1 + this.told * 0.6)) { this.told++; this.go("cross", 3800, now); this.talk(c.tired || "Stop writing! I need some rest.", 4200, true); return; }
    if (this.keys.length >= 13 && now - this.keys[this.keys.length - 13] < 1300) this.ask("wow");
  }
  /** A click anywhere. On the tummy it tickles, on the face it gets shy. Asleep, it jumps. */
  press(down: boolean) { const [x, y] = this.at; if (down && this.asleep && this.cfg.feelings && !this.demo && !(this.late > 1 && !this.company) && Math.hypot(x / 90, (y - 130) / 105) < 1) { this.asleep = 0; this.any = Date.now(); this.go("startled", RULES.startled.ms); this.talk("Eek! You scared me!", 2600, true); return; } this.stir(false); this.held = down && Math.hypot(x / 90, (y - 130) / 105) < 1; if (!this.held) return; this.touch = Date.now(); if (Math.hypot(x / 74, (y - 112) / 46) < 1) this.ask("shy"); else if (y > 158) this.ask("tickle"); }
  /** The pointer moved somewhere. If the pet is held, it is being carried. */
  roam(far: number) { this.stir(false); if (this.held && far > 0.004) this.ask("fly"); }
  /** The pointer in the pet's own drawing units. Returns true while its head is stroked. */
  near(x: number, y: number) {
    const now = Date.now(), [ox, oy] = this.at, d = Math.hypot(x - ox, y - oy); if (d < 2) return; this.at = [x, y]; this.still = now; if (d > 5) this.seen = false; if (!this.cfg.feelings || this.held || this.demo) return;
    // Fast circles around the pet.
    const r = Math.hypot(x, y - 120); if (r > 60 && r < 420 && Math.hypot(ox, oy - 120) > 60) { let a = Math.atan2(y - 120, x) - Math.atan2(oy - 120, ox); a -= Math.round(a / 6.2832) * 6.2832; if (Math.abs(a) < 1.6) this.turns.push([now, a]); } this.turns = this.turns.filter(([t]) => now - t < 2800);
    if (Math.abs(this.turns.reduce((s, [, a]) => s + a, 0)) > 15 && this.ask("dizzy")) { this.turns = []; return; }
    const head = Math.hypot(x / 88, (y - 80) / 62) < 1, tummy = Math.abs(x) < 56 && y > 160 && y < 236; if (!head && !tummy) return;
    this.any = this.touch = now; if (now - this.stroked < 130) return; const on = now - this.stroked < 900; this.stroked = now;
    if (tummy) { this.rubs = on ? this.rubs + 1 : 1; if (this.rubs > 3) this.ask("tickle"); return; }
    this.strokes = on ? this.strokes + 1 : 1; if (this.strokes === 1) this.petted = now; if (this.strokes < 2) return;
    // Stroking calms an angry pet, once it has made its point.
    if (this.mood === "cross" && now - this.since > 1100) this.settle(now); this.run = Math.max(0, this.run - 12);
    if (!this.ask(now - this.petted > 2600 && this.strokes > 11 ? "love" : "happy")) return; if (this.mood === "love") this.cuddled = now; if (this.strokes % 2 === 0) this.heart();
  }
  /** Called all the time while a song plays, so the pet stays awake for it. nth: which song this is. */
  music(on: boolean, tune: Tune = "dance", nth = 0) { const now = Date.now(); if (on && nth !== this.nth) { this.nth = nth; this.ask("curious", pick(["Ooh, a new song!", "What's this one?"]), 1800); } if (on && this.cfg.feelings) { this.song ||= now; if (this.asleep) this.stir(false); this.any = now; this.dull = 0; } this.song = on ? this.song || now : 0; this.tune = tune; }
  /** Someone talks into the microphone. */
  voice() { const now = Date.now(); const fresh = now - this.spoken > 400; this.spoken = this.any = now; if (fresh) this.stir(false); this.dull = 0; }
  weather(t: number | null) { this.temp = t; }
}
