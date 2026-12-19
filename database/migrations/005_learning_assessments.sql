CREATE TABLE quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL UNIQUE REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  passing_percentage integer NOT NULL DEFAULT 70,
  duration_minutes integer,
  is_required boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quizzes_title_nonempty CHECK (length(btrim(title)) > 0),
  CONSTRAINT quizzes_passing_percentage_valid CHECK (passing_percentage BETWEEN 1 AND 100),
  CONSTRAINT quizzes_duration_positive CHECK (duration_minutes IS NULL OR duration_minutes > 0)
);

CREATE TABLE quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  position integer NOT NULL,
  marks integer NOT NULL DEFAULT 1,
  CONSTRAINT quiz_questions_prompt_nonempty CHECK (length(btrim(prompt)) > 0),
  CONSTRAINT quiz_questions_position_positive CHECK (position > 0),
  CONSTRAINT quiz_questions_marks_positive CHECK (marks > 0),
  CONSTRAINT quiz_questions_quiz_position_unique UNIQUE (quiz_id, position)
);
CREATE INDEX quiz_questions_quiz_idx ON quiz_questions (quiz_id, position);

CREATE TABLE quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  option_text text NOT NULL,
  is_correct boolean NOT NULL DEFAULT false,
  CONSTRAINT quiz_options_text_nonempty CHECK (length(btrim(option_text)) > 0),
  CONSTRAINT quiz_options_question_id_unique UNIQUE (question_id, id)
);
CREATE INDEX quiz_options_question_idx ON quiz_options (question_id);

CREATE TABLE quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  attempt_number integer NOT NULL,
  status text NOT NULL DEFAULT 'in_progress',
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  submitted_at timestamptz,
  score integer,
  total_marks integer,
  percentage numeric(5,2),
  passed boolean,
  CONSTRAINT quiz_attempts_number_positive CHECK (attempt_number > 0),
  CONSTRAINT quiz_attempts_status_valid CHECK (status IN ('in_progress', 'submitted')),
  CONSTRAINT quiz_attempts_result_consistent CHECK (
    (status = 'in_progress' AND submitted_at IS NULL AND score IS NULL)
    OR (status = 'submitted' AND submitted_at IS NOT NULL AND score IS NOT NULL
        AND total_marks IS NOT NULL AND total_marks > 0
        AND percentage IS NOT NULL AND percentage BETWEEN 0 AND 100
        AND passed IS NOT NULL)
  ),
  CONSTRAINT quiz_attempts_enrollment_number_unique UNIQUE (quiz_id, enrollment_id, attempt_number)
);
CREATE INDEX quiz_attempts_enrollment_idx ON quiz_attempts (enrollment_id, quiz_id, started_at DESC);

CREATE TABLE quiz_answers (
  attempt_id uuid NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
  selected_option_id uuid NOT NULL,
  PRIMARY KEY (attempt_id, question_id),
  CONSTRAINT quiz_answers_question_option_fk
    FOREIGN KEY (question_id, selected_option_id)
    REFERENCES quiz_options(question_id, id) ON DELETE CASCADE
);
CREATE INDEX quiz_answers_option_idx ON quiz_answers (selected_option_id);

CREATE TRIGGER quizzes_set_updated_at
BEFORE UPDATE ON quizzes
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE FUNCTION enforce_quiz_attempt_enrollment_course()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  quiz_course_id uuid;
  enrollment_course_id uuid;
BEGIN
  SELECT course_id INTO quiz_course_id FROM quizzes WHERE id = NEW.quiz_id;
  SELECT course_id INTO enrollment_course_id FROM enrollments WHERE id = NEW.enrollment_id;

  IF quiz_course_id IS NULL OR enrollment_course_id IS NULL
     OR quiz_course_id <> enrollment_course_id THEN
    RAISE EXCEPTION 'Quiz attempt must belong to the enrolled course'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER quiz_attempt_enrollment_course_consistency
BEFORE INSERT OR UPDATE OF quiz_id, enrollment_id ON quiz_attempts
FOR EACH ROW EXECUTE FUNCTION enforce_quiz_attempt_enrollment_course();

CREATE FUNCTION enforce_quiz_answer_attempt_question()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  attempt_quiz_id uuid;
  question_quiz_id uuid;
BEGIN
  SELECT quiz_id INTO attempt_quiz_id FROM quiz_attempts WHERE id = NEW.attempt_id;
  SELECT quiz_id INTO question_quiz_id FROM quiz_questions WHERE id = NEW.question_id;

  IF attempt_quiz_id IS NULL OR question_quiz_id IS NULL
     OR attempt_quiz_id <> question_quiz_id THEN
    RAISE EXCEPTION 'Quiz answer must belong to its attempt quiz'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER quiz_answer_attempt_question_consistency
BEFORE INSERT OR UPDATE ON quiz_answers
FOR EACH ROW EXECUTE FUNCTION enforce_quiz_answer_attempt_question();

CREATE OR REPLACE FUNCTION calculate_course_progress(
  p_student_id uuid,
  p_course_id uuid
)
RETURNS TABLE (
  enrollment_id uuid,
  completed_lessons bigint,
  total_lessons bigint,
  progress_percentage numeric,
  is_complete boolean
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    e.id,
    count(lp.lesson_id)::bigint,
    count(l.id)::bigint,
    CASE
      WHEN count(l.id) = 0 THEN 0::numeric
      ELSE round(100.0 * count(lp.lesson_id)::numeric / count(l.id)::numeric, 2)
    END,
    count(l.id) > 0
      AND count(lp.lesson_id) = count(l.id)
      AND NOT EXISTS (
        SELECT 1
        FROM quizzes q
        WHERE q.course_id = e.course_id
          AND q.is_required
          AND NOT EXISTS (
            SELECT 1
            FROM quiz_attempts qa
            WHERE qa.quiz_id = q.id
              AND qa.enrollment_id = e.id
              AND qa.status = 'submitted'
              AND qa.passed
          )
      )
  FROM enrollments e
  LEFT JOIN lessons l ON l.course_id = e.course_id
  LEFT JOIN lesson_progress lp
    ON lp.enrollment_id = e.id
   AND lp.lesson_id = l.id
  WHERE e.student_id = p_student_id
    AND e.course_id = p_course_id
    AND e.status <> 'withdrawn'
  GROUP BY e.id
$$;

CREATE OR REPLACE FUNCTION refresh_enrollment_status_after_progress_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  affected_enrollment_id uuid;
  enrollment_row record;
  progress_row record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    affected_enrollment_id := OLD.enrollment_id;
  ELSE
    affected_enrollment_id := NEW.enrollment_id;
  END IF;

  SELECT id, student_id, course_id
  INTO enrollment_row
  FROM enrollments
  WHERE id = affected_enrollment_id;

  IF enrollment_row.id IS NOT NULL THEN
    SELECT * INTO progress_row
    FROM calculate_course_progress(enrollment_row.student_id, enrollment_row.course_id);

    UPDATE enrollments
    SET status = CASE WHEN progress_row.is_complete THEN 'completed' ELSE 'in_progress' END
    WHERE id = affected_enrollment_id
      AND status <> 'withdrawn';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION refresh_enrollment_status_for_course()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  affected_course_id uuid;
  enrollment_row record;
  progress_row record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    affected_course_id := OLD.course_id;
  ELSE
    affected_course_id := NEW.course_id;
  END IF;

  FOR enrollment_row IN
    SELECT id, student_id, course_id
    FROM enrollments
    WHERE course_id = affected_course_id
      AND status <> 'withdrawn'
  LOOP
    SELECT * INTO progress_row
    FROM calculate_course_progress(enrollment_row.student_id, enrollment_row.course_id);

    UPDATE enrollments
    SET status = CASE WHEN progress_row.is_complete THEN 'completed' ELSE 'in_progress' END
    WHERE id = enrollment_row.id;
  END LOOP;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION refresh_enrollment_status_after_quiz_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  affected_course_id uuid;
  enrollment_row record;
  progress_row record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'quizzes' THEN
      affected_course_id := OLD.course_id;
    ELSE
      SELECT course_id INTO affected_course_id
      FROM quizzes
      WHERE id = OLD.quiz_id;
    END IF;
  ELSE
    IF TG_TABLE_NAME = 'quizzes' THEN
      affected_course_id := NEW.course_id;
    ELSE
      SELECT course_id INTO affected_course_id
      FROM quizzes
      WHERE id = NEW.quiz_id;
    END IF;
  END IF;

  FOR enrollment_row IN
    SELECT id, student_id
    FROM enrollments
    WHERE course_id = affected_course_id
      AND status <> 'withdrawn'
  LOOP
    SELECT * INTO progress_row
    FROM calculate_course_progress(enrollment_row.student_id, affected_course_id);

    UPDATE enrollments
    SET status = CASE WHEN progress_row.is_complete THEN 'completed' ELSE 'in_progress' END
    WHERE id = enrollment_row.id;
  END LOOP;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER quiz_attempt_insert_refresh_enrollment_status
AFTER INSERT ON quiz_attempts
FOR EACH ROW
WHEN (NEW.status = 'submitted')
EXECUTE FUNCTION refresh_enrollment_status_after_quiz_change();

CREATE TRIGGER quiz_attempt_update_refresh_enrollment_status
AFTER UPDATE OF status, passed ON quiz_attempts
FOR EACH ROW
WHEN (NEW.status = 'submitted')
EXECUTE FUNCTION refresh_enrollment_status_after_quiz_change();

CREATE TRIGGER quiz_insert_refresh_enrollment_status
AFTER INSERT ON quizzes
FOR EACH ROW EXECUTE FUNCTION refresh_enrollment_status_after_quiz_change();

CREATE TRIGGER quiz_requirement_update_refresh_enrollment_status
AFTER UPDATE OF is_required ON quizzes
FOR EACH ROW EXECUTE FUNCTION refresh_enrollment_status_after_quiz_change();

CREATE TRIGGER quiz_delete_refresh_enrollment_status
AFTER DELETE ON quizzes
FOR EACH ROW EXECUTE FUNCTION refresh_enrollment_status_after_quiz_change();
