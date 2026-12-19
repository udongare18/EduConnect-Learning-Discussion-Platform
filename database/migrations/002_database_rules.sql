CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER user_profiles_set_updated_at
BEFORE UPDATE ON user_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER courses_set_updated_at
BEFORE UPDATE ON courses
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER lessons_set_updated_at
BEFORE UPDATE ON lessons
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER enrollments_set_updated_at
BEFORE UPDATE ON enrollments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER discussion_posts_set_updated_at
BEFORE UPDATE ON discussion_posts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER discussion_comments_set_updated_at
BEFORE UPDATE ON discussion_comments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE FUNCTION enforce_lesson_progress_course()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  enrollment_course_id uuid;
  lesson_course_id uuid;
BEGIN
  SELECT course_id
  INTO enrollment_course_id
  FROM enrollments
  WHERE id = NEW.enrollment_id;

  SELECT course_id
  INTO lesson_course_id
  FROM lessons
  WHERE id = NEW.lesson_id;

  IF enrollment_course_id IS NULL OR lesson_course_id IS NULL
     OR enrollment_course_id <> lesson_course_id THEN
    RAISE EXCEPTION 'Lesson must belong to the enrolled course'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER lesson_progress_course_consistency
BEFORE INSERT OR UPDATE ON lesson_progress
FOR EACH ROW EXECUTE FUNCTION enforce_lesson_progress_course();

CREATE FUNCTION enforce_comment_reply_post()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_post_id uuid;
BEGIN
  IF NEW.parent_comment_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT post_id
  INTO parent_post_id
  FROM discussion_comments
  WHERE id = NEW.parent_comment_id;

  IF parent_post_id IS NULL OR parent_post_id <> NEW.post_id THEN
    RAISE EXCEPTION 'A reply must belong to the same discussion post as its parent'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER discussion_comment_reply_consistency
BEFORE INSERT OR UPDATE OF post_id, parent_comment_id ON discussion_comments
FOR EACH ROW EXECUTE FUNCTION enforce_comment_reply_post();

CREATE FUNCTION calculate_course_progress(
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
    count(l.id) > 0 AND count(lp.lesson_id) = count(l.id)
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

CREATE FUNCTION refresh_enrollment_status_for_course()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  affected_course_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    affected_course_id := OLD.course_id;
  ELSE
    affected_course_id := NEW.course_id;
  END IF;

  UPDATE enrollments e
  SET status = CASE
    WHEN progress.total_lessons > 0
      AND progress.completed_lessons = progress.total_lessons
      THEN 'completed'
    ELSE 'in_progress'
  END
  FROM (
    SELECT e2.id,
           count(l.id)::bigint AS total_lessons,
           count(lp.lesson_id)::bigint AS completed_lessons
    FROM enrollments e2
    LEFT JOIN lessons l ON l.course_id = e2.course_id
    LEFT JOIN lesson_progress lp
      ON lp.enrollment_id = e2.id
     AND lp.lesson_id = l.id
    WHERE e2.course_id = affected_course_id
      AND e2.status <> 'withdrawn'
    GROUP BY e2.id
  ) progress
  WHERE e.id = progress.id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER lessons_refresh_enrollment_status
AFTER INSERT OR DELETE ON lessons
FOR EACH ROW EXECUTE FUNCTION refresh_enrollment_status_for_course();

CREATE FUNCTION enroll_student(
  p_student_id uuid,
  p_course_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_enrollment_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.id = p_student_id
      AND u.is_active
      AND r.name = 'student'
  ) THEN
    RAISE EXCEPTION 'An active student account is required to enroll'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM courses WHERE id = p_course_id AND is_published
  ) THEN
    RAISE EXCEPTION 'Course is unavailable for enrollment'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO enrollments (student_id, course_id)
  VALUES (p_student_id, p_course_id)
  RETURNING id INTO new_enrollment_id;

  RETURN new_enrollment_id;
END;
$$;

CREATE FUNCTION audit_course_publication()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_published IS DISTINCT FROM NEW.is_published THEN
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      NULLIF(current_setting('app.actor_id', true), '')::uuid,
      CASE WHEN NEW.is_published THEN 'course.published' ELSE 'course.unpublished' END,
      'course',
      NEW.id,
      jsonb_build_object('published', NEW.is_published)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER courses_audit_publication
AFTER UPDATE OF is_published ON courses
FOR EACH ROW EXECUTE FUNCTION audit_course_publication();

CREATE FUNCTION audit_user_access_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_role text;
  new_role text;
BEGIN
  SELECT name INTO old_role FROM roles WHERE id = OLD.role_id;
  SELECT name INTO new_role FROM roles WHERE id = NEW.role_id;

  IF OLD.is_active IS DISTINCT FROM NEW.is_active OR old_role IS DISTINCT FROM new_role THEN
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      NULLIF(current_setting('app.actor_id', true), '')::uuid,
      'user.access_updated',
      'user',
      NEW.id,
      jsonb_build_object(
        'old_active', OLD.is_active,
        'new_active', NEW.is_active,
        'old_role', old_role,
        'new_role', new_role
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER users_audit_access_change
AFTER UPDATE OF role_id, is_active ON users
FOR EACH ROW EXECUTE FUNCTION audit_user_access_change();

CREATE FUNCTION audit_discussion_moderation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      NULLIF(current_setting('app.actor_id', true), '')::uuid,
      'discussion.moderated',
      TG_ARGV[0],
      NEW.id,
      jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER discussion_posts_audit_moderation
AFTER UPDATE OF status ON discussion_posts
FOR EACH ROW EXECUTE FUNCTION audit_discussion_moderation('discussion_post');

CREATE TRIGGER discussion_comments_audit_moderation
AFTER UPDATE OF status ON discussion_comments
FOR EACH ROW EXECUTE FUNCTION audit_discussion_moderation('discussion_comment');
