CREATE VIEW course_enrollment_summary AS
SELECT
  c.id AS course_id,
  c.instructor_id,
  c.title AS course_title,
  c.is_published,
  count(DISTINCT e.id) FILTER (WHERE e.status <> 'withdrawn')::int AS enrollment_count,
  count(DISTINCT e.id) FILTER (WHERE e.status = 'completed')::int AS completed_enrollment_count,
  count(DISTINCT e.id) FILTER (WHERE e.status = 'in_progress')::int AS in_progress_enrollment_count,
  count(DISTINCT l.id)::int AS lesson_count
FROM courses c
LEFT JOIN enrollments e ON e.course_id = c.id
LEFT JOIN lessons l ON l.course_id = c.id
GROUP BY c.id;

CREATE VIEW learner_engagement_summary AS
SELECT
  u.id AS user_id,
  count(DISTINCT p.id)::int AS discussion_post_count,
  count(DISTINCT comments.id)::int AS comment_count,
  count(DISTINCT likes.post_id)::int AS liked_post_count,
  count(DISTINCT followers.follower_id)::int AS follower_count,
  count(DISTINCT following.followed_id)::int AS following_count
FROM users u
LEFT JOIN discussion_posts p ON p.author_id = u.id AND p.status = 'visible'
LEFT JOIN discussion_comments comments
  ON comments.author_id = u.id AND comments.status = 'visible'
LEFT JOIN post_likes likes ON likes.user_id = u.id
LEFT JOIN user_follows followers ON followers.followed_id = u.id
LEFT JOIN user_follows following ON following.follower_id = u.id
GROUP BY u.id;

CREATE FUNCTION student_dashboard_stats(p_student_id uuid)
RETURNS TABLE (
  total_enrollments bigint,
  in_progress_courses bigint,
  completed_courses bigint,
  overall_progress numeric
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    count(e.id) FILTER (WHERE e.status <> 'withdrawn'),
    count(e.id) FILTER (WHERE e.status = 'in_progress'),
    count(e.id) FILTER (WHERE e.status = 'completed'),
    COALESCE(round(avg(progress.progress_percentage), 2), 0)::numeric
  FROM enrollments e
  LEFT JOIN LATERAL calculate_course_progress(
    p_student_id,
    e.course_id
  ) progress ON true
  WHERE e.student_id = p_student_id
    AND e.status <> 'withdrawn'
$$;

CREATE FUNCTION learner_engagement_stats(p_user_id uuid)
RETURNS TABLE (
  discussion_posts bigint,
  comments bigint,
  liked_posts bigint,
  followers bigint,
  following bigint
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    COALESCE(summary.discussion_post_count, 0)::bigint,
    COALESCE(summary.comment_count, 0)::bigint,
    COALESCE(summary.liked_post_count, 0)::bigint,
    COALESCE(summary.follower_count, 0)::bigint,
    COALESCE(summary.following_count, 0)::bigint
  FROM (SELECT p_user_id AS user_id) requested
  LEFT JOIN learner_engagement_summary summary
    ON summary.user_id = requested.user_id
$$;

CREATE FUNCTION popular_courses(
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_limit integer DEFAULT 10
)
RETURNS TABLE (
  course_id uuid,
  course_title text,
  instructor_id uuid,
  enrollment_count bigint,
  post_count bigint,
  popularity_score bigint
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF p_end_date <= p_start_date THEN
    RAISE EXCEPTION 'End date must be after start date'
      USING ERRCODE = '22023';
  END IF;
  IF p_limit < 1 OR p_limit > 100 THEN
    RAISE EXCEPTION 'Limit must be between 1 and 100'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH enrollment_totals AS (
    SELECT e.course_id, count(*)::bigint AS total
    FROM enrollments e
    WHERE e.enrolled_at >= p_start_date
      AND e.enrolled_at < p_end_date
      AND e.status <> 'withdrawn'
    GROUP BY e.course_id
  ),
  post_totals AS (
    SELECT p.course_id, count(*)::bigint AS total
    FROM discussion_posts p
    WHERE p.created_at >= p_start_date
      AND p.created_at < p_end_date
      AND p.status = 'visible'
    GROUP BY p.course_id
  )
  SELECT c.id,
         c.title,
         c.instructor_id,
         COALESCE(et.total, 0),
         COALESCE(pt.total, 0),
         (COALESCE(et.total, 0) * 3 + COALESCE(pt.total, 0))::bigint
  FROM courses c
  LEFT JOIN enrollment_totals et ON et.course_id = c.id
  LEFT JOIN post_totals pt ON pt.course_id = c.id
  WHERE c.is_published
  ORDER BY popularity_score DESC, c.created_at DESC
  LIMIT p_limit;
END;
$$;

CREATE FUNCTION instructor_course_analytics(p_instructor_id uuid)
RETURNS TABLE (
  course_id uuid,
  course_title text,
  is_published boolean,
  enrollment_count bigint,
  completed_enrollments bigint,
  average_progress numeric,
  discussion_posts bigint,
  comments bigint
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    c.id,
    c.title,
    c.is_published,
    count(DISTINCT e.id) FILTER (WHERE e.status <> 'withdrawn'),
    count(DISTINCT e.id) FILTER (WHERE e.status = 'completed'),
    COALESCE(round(avg(progress.progress_percentage), 2), 0)::numeric,
    (SELECT count(*) FROM discussion_posts p
     WHERE p.course_id = c.id AND p.status = 'visible'),
    (SELECT count(*) FROM discussion_comments comments
     JOIN discussion_posts p ON p.id = comments.post_id
     WHERE p.course_id = c.id
       AND p.status = 'visible'
       AND comments.status = 'visible')
  FROM courses c
  LEFT JOIN enrollments e ON e.course_id = c.id
  LEFT JOIN LATERAL calculate_course_progress(
    e.student_id,
    c.id
  ) progress ON true
  WHERE c.instructor_id = p_instructor_id
  GROUP BY c.id
$$;

CREATE PROCEDURE generate_course_enrollment_report(
  p_start_date timestamptz,
  p_end_date timestamptz,
  p_sort_by text,
  INOUT p_result refcursor
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_sort_column text;
  report_row record;
  v_position bigint := 0;
BEGIN
  IF p_end_date <= p_start_date THEN
    RAISE EXCEPTION 'End date must be after start date'
      USING ERRCODE = '22023';
  END IF;

  v_sort_column := CASE p_sort_by
    WHEN 'TITLE' THEN 'course_title'
    WHEN 'ENROLLMENTS' THEN 'enrollment_count'
    ELSE NULL
  END;
  IF v_sort_column IS NULL THEN
    RAISE EXCEPTION 'Sort must be TITLE or ENROLLMENTS'
      USING ERRCODE = '22023';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS educonnect_enrollment_report (
    position bigint NOT NULL,
    course_id uuid NOT NULL,
    course_title text NOT NULL,
    enrollment_count bigint NOT NULL,
    completed_enrollments bigint NOT NULL
  ) ON COMMIT DROP;
  TRUNCATE TABLE pg_temp.educonnect_enrollment_report;

  FOR report_row IN EXECUTE format(
    'SELECT c.id AS course_id,
            c.title AS course_title,
            count(e.id)::bigint AS enrollment_count,
            count(e.id) FILTER (WHERE e.status = %L)::bigint AS completed_enrollments
       FROM courses c
       LEFT JOIN enrollments e
         ON e.course_id = c.id
        AND e.status <> %L
        AND e.enrolled_at >= $1
        AND e.enrolled_at < $2
      GROUP BY c.id
      ORDER BY %I %s, c.id',
    'completed',
    'withdrawn',
    v_sort_column,
    CASE WHEN p_sort_by = 'ENROLLMENTS' THEN 'DESC' ELSE 'ASC' END
  ) USING p_start_date, p_end_date
  LOOP
    v_position := v_position + 1;
    INSERT INTO pg_temp.educonnect_enrollment_report
      (position, course_id, course_title, enrollment_count, completed_enrollments)
    VALUES (
      v_position,
      report_row.course_id,
      report_row.course_title,
      report_row.enrollment_count,
      report_row.completed_enrollments
    );
  END LOOP;

  p_result := COALESCE(p_result, 'educonnect_enrollment_cursor');
  OPEN p_result FOR
    SELECT course_id, course_title, enrollment_count, completed_enrollments
    FROM pg_temp.educonnect_enrollment_report
    ORDER BY position;
EXCEPTION
  WHEN invalid_parameter_value THEN
    RAISE;
END;
$$;
