-- "I am guessing": a lucky right answer is not known yet, so it comes back like a miss, without counting as one.
-- Safe to run before the app is redeployed: the live app's three-argument submit_answer call uses the default.

alter table answers add column guessed boolean not null default false;

-- Topic accuracy leaves out right guesses. The set score still counts them.
create or replace view topic_progress with (security_invoker = true) as
select t.id as topic_id,
  (select count(*) from questions q where q.topic_id = t.id) as total,
  count(a.id) as answered,
  count(a.id) filter (where a.correct and not a.guessed) as correct,
  count(distinct a.question_id) as seen
from topics t
left join questions q on q.topic_id = t.id
left join answers a on a.question_id = q.id
group by t.id;

-- Dropped, not replaced: a new argument would otherwise leave two versions side by side.
drop function submit_answer(uuid, text, text);
drop function apply_repeat(text, boolean);

-- Spaced repeat rule (docs/build-plan.md): a miss puts the problem at 1 day; a right answer on a due repeat
-- moves it 1 -> 3 -> 7 -> cleared; a right answer before it is due changes nothing.
-- A right guess goes in at 1 day, or back to 1 day if it was due, and never adds to misses.
-- Returns { stage, moved }; stage is '1' | '3' | '7' | 'cleared' | null (not in the notebook).
create function apply_repeat(p_question text, p_correct boolean, p_guess boolean default false) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r repeats%rowtype;
  today date := (now() at time zone 'Asia/Manila')::date;
  known boolean;
  nxt int;
begin
  select * into r from repeats where user_id = auth.uid() and question_id = p_question for update;
  known := found and r.cleared_at is null;
  if not p_correct then
    insert into repeats (user_id, question_id, interval, due, misses, cleared_at)
    values (auth.uid(), p_question, 1, today + 1, 1, null)
    on conflict (user_id, question_id) do update set interval = 1, due = today + 1, misses = repeats.misses + 1, cleared_at = null;
    return jsonb_build_object('stage', '1', 'moved', true);
  end if;
  if known and r.due > today then return jsonb_build_object('stage', r.interval::text, 'moved', false); end if;
  if p_guess then
    insert into repeats (user_id, question_id, interval, due, misses, cleared_at)
    values (auth.uid(), p_question, 1, today + 1, 0, null)
    on conflict (user_id, question_id) do update set interval = 1, due = today + 1, cleared_at = null;
    return jsonb_build_object('stage', '1', 'moved', true);
  end if;
  if not known then return jsonb_build_object('stage', null, 'moved', false); end if;
  if r.interval = 7 then
    update repeats set cleared_at = now() where user_id = auth.uid() and question_id = p_question;
    return jsonb_build_object('stage', 'cleared', 'moved', true);
  end if;
  nxt := case r.interval when 1 then 3 else 7 end;
  update repeats set interval = nxt, due = today + nxt where user_id = auth.uid() and question_id = p_question;
  return jsonb_build_object('stage', nxt::text, 'moved', true);
end $$;

-- Saves one answer atomically. Practice and repeats: one answer per problem, the notebook updates, and the
-- answer and solution come back. Mock: answers can change until the exam ends, nothing is revealed, and
-- p_guess is ignored. An empty choice is "Show me how": a miss.
create function submit_answer(p_attempt uuid, p_question text, p_choice text, p_guess boolean default false) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  a attempts%rowtype;
  q questions%rowtype;
  ok boolean;
begin
  select * into a from attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found or not (p_question = any (a.question_ids)) then return jsonb_build_object('error', 'This problem is not part of this set.'); end if;
  if a.finished_at is not null then return jsonb_build_object('error', 'This set is already finished.', 'over', true); end if;
  if a.mode = 'mock' and now() > a.started_at + make_interval(mins => a.minutes) + interval '30 seconds' then
    perform finish_attempt(p_attempt);
    return jsonb_build_object('error', 'Time is up. Your answers so far are saved.', 'over', true);
  end if;
  select * into q from questions where id = p_question; -- row rules apply: an invisible problem is not found
  if not found then return jsonb_build_object('error', 'This problem is no longer available.'); end if;
  ok := p_choice = q.answer;

  if a.mode = 'mock' then
    if p_choice = '' then return jsonb_build_object('error', 'Pick an answer first.'); end if;
    insert into answers (attempt_id, question_id, choice, correct) values (p_attempt, p_question, p_choice, ok)
    on conflict (attempt_id, question_id) do update set choice = excluded.choice, correct = excluded.correct, created_at = now();
    return jsonb_build_object('saved', true);
  end if;

  begin
    insert into answers (attempt_id, question_id, choice, correct, guessed) values (p_attempt, p_question, p_choice, ok, p_guess and p_choice <> '');
  exception when unique_violation then
    return jsonb_build_object('error', 'You already answered this one.');
  end;
  if (select count(*) from answers where attempt_id = p_attempt) = cardinality(a.question_ids) then
    update attempts set finished_at = now() where id = p_attempt;
  end if;
  return jsonb_build_object('correct', ok, 'answer', q.answer, 'steps', q.steps) || apply_repeat(p_question, ok, p_guess);
end $$;

revoke execute on function apply_repeat(text, boolean, boolean), submit_answer(uuid, text, text, boolean) from public, anon;
grant execute on function apply_repeat(text, boolean, boolean), submit_answer(uuid, text, text, boolean) to authenticated;
