// End-to-end run of the whole app in real Chrome, with speech simulated (?sim=1&mute=1).
// Usage: npm run build && npx vite preview --port 5274 &  then  node e2e/run.mjs [baseUrl]
// Drives: setup → mic test → start → read → options → dictate → edit → maths → spelling → submit → script.
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] || 'http://localhost:5274/';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = new URL('./out/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`);
  if (!ok) failures++;
};

async function runSession(browser, lang) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 860 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE + '?sim=1&mute=1', { waitUntil: 'networkidle0' });
  await page.evaluate(() => indexedDB.deleteDatabase('keyval-store'));
  await page.reload({ waitUntil: 'networkidle0' });

  const say = async (text, confidence) => {
    await page.evaluate((t, c) => window.shrutlekhSim.say(t, c), text, confidence ?? 0.95);
    await sleep(120);
  };
  const text = (sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => '');
  const caption = () => text('.said span:last-child');

  // Setup
  if (lang === 'hi') await page.click('.seg button:first-child');
  await page.type('.field input', lang === 'hi' ? 'प्रिया' : 'Priya');
  const startBtn = await page.$('.start-row .btn.primary');
  check(await startBtn.evaluate((b) => b.disabled), `[${lang}] Start is locked until the mic test`);
  await say(lang === 'hi' ? 'मेरा नाम प्रिया है' : 'my name is Priya');
  check((await text('.heard')).length > 0, `[${lang}] mic test shows the transcript`);
  await page.screenshot({ path: fileURLToPath(new URL(`setup-${lang}.png`, OUT)) });
  await page.click('.start-row .btn.primary');
  await page.waitForSelector('.exam');
  await sleep(200);

  const S = lang === 'hi'
    ? {
        read: 'पढ़ो', options: 'ऑप्शन सुनाओ', optB: 'ऑप्शन बी', next: 'अगला सवाल',
        dictation: 'पौधे सूरज की रोशनी पानी और कार्बन डाइऑक्साइड से अपना भोजन बनाते हैं',
        full: 'फुल स्टॉप', readAns: 'मेरा जवाब पढ़ो', delWord: 'आखिरी शब्द हटाओ', undo: 'वापस',
        replace: 'भोजन को ग्लूकोज से बदलो', goto5: 'सवाल नंबर 5', mathsOn: 'गणित शुरू', mathsOff: 'ganit band',
        time: 'कितना समय बचा है', submit: 'जमा करो', yes: 'हाँ',
      }
    : {
        read: 'read question', options: 'read options', optB: 'option B', next: 'next question',
        dictation: 'photosynthesis is the process by which green plants make their own food using sunlight',
        full: 'full stop', readAns: 'read my answer', delWord: 'delete last word', undo: 'undo',
        replace: 'replace food with glucose', goto5: 'question 5', mathsOn: 'maths on', mathsOff: 'maths off',
        time: 'time left', submit: 'submit', yes: 'yes',
      };

  await say(S.read);
  check((await text('.qtext')).length > 10, `[${lang}] question 1 shown`);
  check(/1/.test(await caption()), `[${lang}] question read aloud: "${(await caption()).slice(0, 60)}"`);
  await say(S.options);
  await say(S.optB);
  check((await text('.opts li.chosen')).includes('B'), `[${lang}] option B chosen on screen`);
  await say(S.next);
  check((await text('.qmeta')).includes('2'), `[${lang}] moved to question 2`);
  await say(S.dictation);
  await say(S.full);
  check((await text('.answer')).includes(lang === 'hi' ? 'भोजन' : 'food'), `[${lang}] dictation written`);
  await say(S.readAns);
  check(/(words|शब्द)/.test(await caption()), `[${lang}] read-back ends with a word count: "${await caption()}"`);
  await say(S.delWord);
  await say(S.undo);
  await say(S.replace);
  check((await text('.answer')).includes(lang === 'hi' ? 'ग्लूकोज' : 'glucose'), `[${lang}] replace worked`);
  await say(S.goto5);
  await say(S.mathsOn);
  check((await text('.sb-item.mode')) === 'MATHS', `[${lang}] maths mode badge`);
  await say('x squared plus 2x minus 8 equals 0');
  check((await page.$('.answer .katex')) !== null, `[${lang}] maths rendered with KaTeX`);
  await say(S.mathsOff);
  await say('spelling');
  await say('P H O T O N');
  check((await text('.answer')).includes('photon'), `[${lang}] spelling mode wrote "photon"`);
  await say(S.time);
  check(/(minutes|मिनट)/.test(await caption()), `[${lang}] time left spoken`);
  await page.screenshot({ path: fileURLToPath(new URL(`exam-${lang}.png`, OUT)) });
  await say(S.submit);
  check((await text('.sb-item.mode')) === 'CONFIRM SUBMIT', `[${lang}] submit asks for confirmation`);
  await say(S.yes);
  await page.waitForSelector('.paper-sheet', { timeout: 5000 }).catch(() => null);
  check((await page.$('.paper-sheet')) !== null, `[${lang}] answer script shown after submit`);
  await sleep(300);
  check(/[0-9a-f]{64}/.test(await text('.integrity code')), `[${lang}] SHA-256 of the answers printed`);
  check((await page.$$('.log tbody tr')).length >= 15, `[${lang}] utterance log has every step`);
  await page.screenshot({ path: fileURLToPath(new URL(`script-${lang}.png`, OUT)), fullPage: true });
  check(errors.length === 0, `[${lang}] no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
  await page.close();
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required'],
});
try {
  await runSession(browser, 'en');
  await runSession(browser, 'hi');
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
