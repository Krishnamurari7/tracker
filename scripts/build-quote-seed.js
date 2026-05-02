const fs = require('fs');
const path = require('path');

function esc(s) {
  return String(s).replace(/'/g, "''");
}

const data = [];
function add(en, hi, author, category, examTag = null) {
  data.push({ en, hi, author, category, examTag });
}

const m = [
  ['The future belongs to those who believe in the beauty of their dreams.', 'Jo apne sapno par vishwas karte hain, bhavishya unhi ka hai.', 'Eleanor Roosevelt'],
  ['Success is the sum of small efforts repeated day in and day out.', 'Safalta roz ke chhote prayason ka yog hai.', 'Robert Collier'],
  ["Don't watch the clock; do what it does. Keep going.", 'Ghadi mat dekho; bas aage badhte raho.', 'Sam Levenson'],
  ['You are never too old to set another goal.', 'Naya lakshya kabhi der nahi.', 'C.S. Lewis'],
  ["Believe you can and you're halfway there.", 'Vishwas karo ki tum kar sakte ho.', 'Theodore Roosevelt'],
  ["It always seems impossible until it's done.", 'Jab tak poora na ho, asambhav lagta hai.', 'Nelson Mandela'],
  ['The only way to do great work is to love what you do.', 'Mahan kaam ke liye apne kaam se pyar zaroori hai.', 'Steve Jobs'],
  ['Start where you are. Use what you have.', 'Jahan ho wahi se shuru karo.', 'Arthur Ashe'],
  ['Difficult roads lead to beautiful destinations.', 'Kathin raaste sundar manzilon tak le jaate hain.', 'Unknown'],
  ['Your limitation is only your imagination.', 'Seema sirf kalpana hai.', 'Unknown'],
  ['Push yourself; no one else will.', 'Khud ko dhakelna padega.', 'Unknown'],
  ['Great things never come from comfort zones.', 'Aaram se mahanata nahi milti.', 'Unknown'],
  ['Dream it. Wish it. Do it.', 'Sapna, iccha, karm.', 'Unknown'],
  ['Sometimes later becomes never.', 'Kabhi-kabhi baad mein kabhi nahi ban jata.', 'Unknown'],
];
m.forEach(([a, b, c]) => add(a, b, c, 'motivation'));

const d = [
  ['Discipline is choosing between what you want now and what you want most.', 'Anushasan chunav hai: abhi ya sabse zyada.', 'Unknown'],
  ['We are what we repeatedly do.', 'Hum wahi hain jo baar-baar karte hain.', 'Will Durant'],
  ['The pain of discipline is less than the pain of regret.', 'Anushasan ka dukh pachtave se kam hai.', 'Unknown'],
  ['Motivation starts you; habit keeps you.', 'Prerna shuru karti hai, aadat chalati hai.', 'Jim Ryun'],
  ['Small daily improvements stack into big results.', 'Chhote din-bhar ke sudhar bade parinam banate hain.', 'Robin Sharma'],
  ['Consistency beats perfection.', 'Nirantarta poornata se badi hai.', 'Unknown'],
  ['Master yourself; that is true power.', 'Swyam par vijay sachchi shakti hai.', 'Lao Tzu'],
  ['Do uncommon things to be uncommon.', 'Alag banne ke liye alag karna hoga.', 'Unknown'],
  ['Study when others sleep.', 'Jab doosre sote hon, padho.', 'Unknown'],
  ['The secret of getting ahead is getting started.', 'Aage badhne ka rahasya shuruat hai.', 'Mark Twain'],
  ['Do something today for your future self.', 'Bhavishya ke liye aaj kuch karo.', 'Unknown'],
  ['Winners embrace hard work.', 'Vijeta mehnat chunte hain.', 'Unknown'],
  ['Stay patient and trust your journey.', 'Dhairya rakho aur bharosa rakho.', 'Unknown'],
];
d.forEach(([a, b, c]) => add(a, b, c, 'discipline'));

const s = [
  ['Success is not final; failure is not fatal.', 'Safalta ant nahi; asafalta maut nahi.', 'Winston Churchill'],
  ['The harder I work, the more luck I have.', 'Jitni mehnat, utni kismat.', 'Thomas Jefferson'],
  ['No shortcuts to places worth going.', 'Manzil tak koi shortcut nahi.', 'Beverly Sills'],
  ['Walk from failure to failure without losing enthusiasm.', 'Asafalta se asafalta tak utsah banaye rakhna.', 'Winston Churchill'],
  ["Opportunities don't happen. You create them.", 'Avsar aap banate hain.', 'Chris Grosser'],
  ["Don't fear giving up the good for the great.", 'Mahan ke liye achchha chhodna mat daro.', 'John D. Rockefeller'],
  ['Action is the key to success.', 'Kriya kunji hai.', 'Pablo Picasso'],
  ['Every expert was once a beginner.', 'Har visheshagya kabhi shuruaati tha.', 'Helen Hayes'],
  ['Be productive, not just busy.', 'Vyast nahi, utpadak bano.', 'Tim Ferriss'],
  ['Quality is doing it right unseen.', 'Gunvatta chhupkar bhi sahi karna.', 'Henry Ford'],
  ['If you can dream it, you can do it.', 'Sapna dekha to kar sakte ho.', 'Zig Ziglar'],
  ['Success is liking what you do.', 'Safalta hai apne kaam ko pasand karna.', 'Maya Angelou'],
  ['Be so good they cannot ignore you.', 'Itne achchhe bano ki najar na aaye.', 'Steve Martin'],
];
s.forEach(([a, b, c]) => add(a, b, c, 'success'));

const e = [
  ['Every mock test rehearses the final day.', 'Har mock test abhyas hai.', 'Unknown', 'JEE'],
  ['Read the question twice.', 'Prashn do baar padhen.', 'Unknown', 'NEET'],
  ['Time management equals knowledge.', 'Samay prabandhan utna hi zaroori.', 'Unknown', 'UPSC'],
  ['Previous papers are great teachers.', 'Purane paper shikshak hain.', 'Unknown', 'SSC'],
  ['Revision beats new topics late.', 'Ant mein revision jeetta hai.', 'Unknown', 'CAT'],
  ['Accuracy before speed.', 'Pehle satikta.', 'Unknown', 'JEE'],
  ['Sleep well before the exam.', 'Pariksha se pehle acchi neend.', 'Unknown', 'NEET'],
  ['Split syllabus into daily wins.', 'Roz chhoti jeet.', 'Unknown', 'GATE'],
  ['Rank builds on ordinary days.', 'Rank sadharan dinon se banti hai.', 'Unknown', 'JEE'],
  ['Practice mistakes are tuition.', 'Abhyas ki galti seekh hai.', 'Unknown', 'NEET'],
  ['Stay calm on a tough paper.', 'Kathin paper par shanti.', 'Unknown', 'UPSC'],
  ['One clear plan beats ten vague ones.', 'Ek spasht yojna.', 'Unknown', 'SSC'],
  ['Trust the process after preparation.', 'Taiyari ke baad bharosa.', 'Unknown', null],
];
e.forEach(([a, b, c, t]) => add(a, b, c, 'exam_specific', t));

const extra = [
  ['Energy flows where attention goes.', 'Urja wahan jaati hai jahan dhyan jata hai.', 'Unknown', 'motivation'],
  ['One percent better every day.', 'Har din ek pratishat behtar.', 'Unknown', 'motivation'],
  ['Show up even when motivation is low.', 'Prerna kam ho tab bhi aao.', 'Unknown', 'discipline'],
  ['Systems beat goals.', 'Lakshya se vyavastha badi.', 'Unknown', 'discipline'],
  ['Learn from yesterday.', 'Kal se seekho.', 'Unknown', 'success'],
  ['Focus is a superpower.', 'Ekagrata ek shakti hai.', 'Unknown', 'success'],
  [
    'Underline key words in the question.',
    'Prashn mein mukhya shabdon par rekha khincho.',
    'Unknown',
    'exam_specific',
    'GATE',
  ],
  [
    'Keep admit card and ID ready early.',
    'Admit card aur ID jaldi taiyar rakho.',
    'Unknown',
    'exam_specific',
    'SSC',
  ],
];
extra.forEach((row) => {
  if (row.length === 5) {
    add(row[0], row[1], row[2], row[3], row[4]);
  } else {
    add(row[0], row[1], row[2], row[3]);
  }
});

const vals = data.map(
  (r) =>
    `('${esc(r.en)}', '${esc(r.hi)}', '${esc(r.author)}', '${r.category}', ${
      r.examTag ? `'${esc(r.examTag)}'` : 'NULL'
    }, true)`,
);

let sql = '-- Motivational seed: quotes (English + Roman Hindi) + demo topper content\n';
sql += 'INSERT INTO quotes (text_en, text_hi, author, category, exam_tag, is_active) VALUES\n';
sql += vals.join(',\n') + ';\n\n';

sql += `DELETE FROM mentor_content WHERE mentor_id IN (
  'c0ffee11-1111-4111-8111-111111111101',
  'c0ffee11-1111-4111-8111-111111111102'
);
DELETE FROM mentors WHERE id IN (
  'c0ffee11-1111-4111-8111-111111111101',
  'c0ffee11-1111-4111-8111-111111111102'
);

INSERT INTO mentors (id, user_id, name, exam_cleared, verified) VALUES
  ('c0ffee11-1111-4111-8111-111111111101', NULL, 'Ananya Mehta', 'NEET 2023', true),
  ('c0ffee11-1111-4111-8111-111111111102', NULL, 'Karthik Iyer', 'JEE Advanced', true);

INSERT INTO mentor_content (mentor_id, content_type, title, body, exam_tag, published) VALUES
  ('c0ffee11-1111-4111-8111-111111111101', 'strategy', 'How I planned my last 30 days before NEET', 'I split each day into three blocks: revision, practice, and one full-length mock on weekends. I stopped new topics after day 10 and only reviewed weak chapters using short notes.', 'NEET', true),
  ('c0ffee11-1111-4111-8111-111111111101', 'story', 'The day I almost quit—and what changed', 'Two months before the exam I scored below my target in a mock test. Instead of quitting, I wrote down every mistake and turned it into a 20-minute daily drill. Small fixes compound.', 'NEET', true),
  ('c0ffee11-1111-4111-8111-111111111102', 'strategy', 'JEE problem solving: accuracy over speed', 'I stopped chasing speed until my accuracy crossed 85% on mixed papers. Then I introduced timed sections gradually. Rushing early cost me more marks than time pressure ever did.', 'JEE', true),
  ('c0ffee11-1111-4111-8111-111111111102', 'story', 'From waitlist to a top rank', 'My first attempt was a mess—I ignored NCERT fundamentals. The second attempt I treated basics like gold and used advanced books only for practice. The turnaround was boring but it worked.', 'JEE', true);
`;

const out = path.join(__dirname, '..', 'supabase', 'migrations', '20260414140000_seed_motivational_content.sql');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, sql, 'utf8');
console.log('Wrote', out, 'quotes:', data.length);
