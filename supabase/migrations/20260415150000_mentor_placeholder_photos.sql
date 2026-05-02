-- Illustrative avatars for demo mentor rows (deterministic DiceBear PNGs).
UPDATE mentors
SET photo_url = 'https://api.dicebear.com/7.x/notionists/png?seed=AnanyaMehta&size=128'
WHERE id = 'c0ffee11-1111-4111-8111-111111111101';

UPDATE mentors
SET photo_url = 'https://api.dicebear.com/7.x/notionists/png?seed=KarthikIyer&size=128'
WHERE id = 'c0ffee11-1111-4111-8111-111111111102';
