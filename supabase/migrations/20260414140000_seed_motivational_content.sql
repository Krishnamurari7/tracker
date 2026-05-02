-- Motivational seed: 61 quotes (text_hi = Roman Hindi / Latin script for reliable encoding; replace with Devanagari in CMS if needed) + demo topper content
INSERT INTO quotes (text_en, text_hi, author, category, exam_tag, is_active) VALUES
('The future belongs to those who believe in the beauty of their dreams.', 'Jo apne sapno par vishwas karte hain, bhavishya unhi ka hai.', 'Eleanor Roosevelt', 'motivation', NULL, true),
('Success is the sum of small efforts repeated day in and day out.', 'Safalta roz ke chhote prayason ka yog hai.', 'Robert Collier', 'motivation', NULL, true),
('Don''t watch the clock; do what it does. Keep going.', 'Ghadi mat dekho; bas aage badhte raho.', 'Sam Levenson', 'motivation', NULL, true),
('You are never too old to set another goal.', 'Naya lakshya kabhi der nahi.', 'C.S. Lewis', 'motivation', NULL, true),
('Believe you can and you''re halfway there.', 'Vishwas karo ki tum kar sakte ho.', 'Theodore Roosevelt', 'motivation', NULL, true),
('It always seems impossible until it''s done.', 'Jab tak poora na ho, asambhav lagta hai.', 'Nelson Mandela', 'motivation', NULL, true),
('The only way to do great work is to love what you do.', 'Mahan kaam ke liye apne kaam se pyar zaroori hai.', 'Steve Jobs', 'motivation', NULL, true),
('Start where you are. Use what you have.', 'Jahan ho wahi se shuru karo.', 'Arthur Ashe', 'motivation', NULL, true),
('Difficult roads lead to beautiful destinations.', 'Kathin raaste sundar manzilon tak le jaate hain.', 'Unknown', 'motivation', NULL, true),
('Your limitation is only your imagination.', 'Seema sirf kalpana hai.', 'Unknown', 'motivation', NULL, true),
('Push yourself; no one else will.', 'Khud ko dhakelna padega.', 'Unknown', 'motivation', NULL, true),
('Great things never come from comfort zones.', 'Aaram se mahanata nahi milti.', 'Unknown', 'motivation', NULL, true),
('Dream it. Wish it. Do it.', 'Sapna, iccha, karm.', 'Unknown', 'motivation', NULL, true),
('Sometimes later becomes never.', 'Kabhi-kabhi baad mein kabhi nahi ban jata.', 'Unknown', 'motivation', NULL, true),
('Discipline is choosing between what you want now and what you want most.', 'Anushasan chunav hai: abhi ya sabse zyada.', 'Unknown', 'discipline', NULL, true),
('We are what we repeatedly do.', 'Hum wahi hain jo baar-baar karte hain.', 'Will Durant', 'discipline', NULL, true),
('The pain of discipline is less than the pain of regret.', 'Anushasan ka dukh pachtave se kam hai.', 'Unknown', 'discipline', NULL, true),
('Motivation starts you; habit keeps you.', 'Prerna shuru karti hai, aadat chalati hai.', 'Jim Ryun', 'discipline', NULL, true),
('Small daily improvements stack into big results.', 'Chhote din-bhar ke sudhar bade parinam banate hain.', 'Robin Sharma', 'discipline', NULL, true),
('Consistency beats perfection.', 'Nirantarta poornata se badi hai.', 'Unknown', 'discipline', NULL, true),
('Master yourself; that is true power.', 'Swyam par vijay sachchi shakti hai.', 'Lao Tzu', 'discipline', NULL, true),
('Do uncommon things to be uncommon.', 'Alag banne ke liye alag karna hoga.', 'Unknown', 'discipline', NULL, true),
('Study when others sleep.', 'Jab doosre sote hon, padho.', 'Unknown', 'discipline', NULL, true),
('The secret of getting ahead is getting started.', 'Aage badhne ka rahasya shuruat hai.', 'Mark Twain', 'discipline', NULL, true),
('Do something today for your future self.', 'Bhavishya ke liye aaj kuch karo.', 'Unknown', 'discipline', NULL, true),
('Winners embrace hard work.', 'Vijeta mehnat chunte hain.', 'Unknown', 'discipline', NULL, true),
('Stay patient and trust your journey.', 'Dhairya rakho aur bharosa rakho.', 'Unknown', 'discipline', NULL, true),
('Success is not final; failure is not fatal.', 'Safalta ant nahi; asafalta maut nahi.', 'Winston Churchill', 'success', NULL, true),
('The harder I work, the more luck I have.', 'Jitni mehnat, utni kismat.', 'Thomas Jefferson', 'success', NULL, true),
('No shortcuts to places worth going.', 'Manzil tak koi shortcut nahi.', 'Beverly Sills', 'success', NULL, true),
('Walk from failure to failure without losing enthusiasm.', 'Asafalta se asafalta tak utsah banaye rakhna.', 'Winston Churchill', 'success', NULL, true),
('Opportunities don''t happen. You create them.', 'Avsar aap banate hain.', 'Chris Grosser', 'success', NULL, true),
('Don''t fear giving up the good for the great.', 'Mahan ke liye achchha chhodna mat daro.', 'John D. Rockefeller', 'success', NULL, true),
('Action is the key to success.', 'Kriya kunji hai.', 'Pablo Picasso', 'success', NULL, true),
('Every expert was once a beginner.', 'Har visheshagya kabhi shuruaati tha.', 'Helen Hayes', 'success', NULL, true),
('Be productive, not just busy.', 'Vyast nahi, utpadak bano.', 'Tim Ferriss', 'success', NULL, true),
('Quality is doing it right unseen.', 'Gunvatta chhupkar bhi sahi karna.', 'Henry Ford', 'success', NULL, true),
('If you can dream it, you can do it.', 'Sapna dekha to kar sakte ho.', 'Zig Ziglar', 'success', NULL, true),
('Success is liking what you do.', 'Safalta hai apne kaam ko pasand karna.', 'Maya Angelou', 'success', NULL, true),
('Be so good they cannot ignore you.', 'Itne achchhe bano ki najar na aaye.', 'Steve Martin', 'success', NULL, true),
('Every mock test rehearses the final day.', 'Har mock test abhyas hai.', 'Unknown', 'exam_specific', 'JEE', true),
('Read the question twice.', 'Prashn do baar padhen.', 'Unknown', 'exam_specific', 'NEET', true),
('Time management equals knowledge.', 'Samay prabandhan utna hi zaroori.', 'Unknown', 'exam_specific', 'UPSC', true),
('Previous papers are great teachers.', 'Purane paper shikshak hain.', 'Unknown', 'exam_specific', 'SSC', true),
('Revision beats new topics late.', 'Ant mein revision jeetta hai.', 'Unknown', 'exam_specific', 'CAT', true),
('Accuracy before speed.', 'Pehle satikta.', 'Unknown', 'exam_specific', 'JEE', true),
('Sleep well before the exam.', 'Pariksha se pehle acchi neend.', 'Unknown', 'exam_specific', 'NEET', true),
('Split syllabus into daily wins.', 'Roz chhoti jeet.', 'Unknown', 'exam_specific', 'GATE', true),
('Rank builds on ordinary days.', 'Rank sadharan dinon se banti hai.', 'Unknown', 'exam_specific', 'JEE', true),
('Practice mistakes are tuition.', 'Abhyas ki galti seekh hai.', 'Unknown', 'exam_specific', 'NEET', true),
('Stay calm on a tough paper.', 'Kathin paper par shanti.', 'Unknown', 'exam_specific', 'UPSC', true),
('One clear plan beats ten vague ones.', 'Ek spasht yojna.', 'Unknown', 'exam_specific', 'SSC', true),
('Trust the process after preparation.', 'Taiyari ke baad bharosa.', 'Unknown', 'exam_specific', NULL, true),
('Energy flows where attention goes.', 'Urja wahan jaati hai jahan dhyan jata hai.', 'Unknown', 'motivation', NULL, true),
('One percent better every day.', 'Har din ek pratishat behtar.', 'Unknown', 'motivation', NULL, true),
('Show up even when motivation is low.', 'Prerna kam ho tab bhi aao.', 'Unknown', 'discipline', NULL, true),
('Systems beat goals.', 'Lakshya se vyavastha badi.', 'Unknown', 'discipline', NULL, true),
('Learn from yesterday.', 'Kal se seekho.', 'Unknown', 'success', NULL, true),
('Focus is a superpower.', 'Ekagrata ek shakti hai.', 'Unknown', 'success', NULL, true),
('Underline key words in the question.', 'Prashn mein mukhya shabdon par rekha khincho.', 'Unknown', 'exam_specific', 'GATE', true),
('Keep admit card and ID ready early.', 'Admit card aur ID jaldi taiyar rakho.', 'Unknown', 'exam_specific', 'SSC', true);

DELETE FROM mentor_content WHERE mentor_id IN (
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
