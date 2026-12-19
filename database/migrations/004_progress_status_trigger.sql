CREATE FUNCTION refresh_enrollment_status_after_progress_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  affected_enrollment_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    affected_enrollment_id := OLD.enrollment_id;
  ELSE
    affected_enrollment_id := NEW.enrollment_id;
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
    WHERE e2.id = affected_enrollment_id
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

CREATE TRIGGER lesson_progress_refresh_enrollment_status
AFTER INSERT OR DELETE ON lesson_progress
FOR EACH ROW EXECUTE FUNCTION refresh_enrollment_status_after_progress_change();
