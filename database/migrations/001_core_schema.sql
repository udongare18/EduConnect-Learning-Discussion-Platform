CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  CONSTRAINT roles_name_valid CHECK (name IN ('student', 'instructor', 'admin'))
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_normalized CHECK (email = lower(btrim(email))),
  CONSTRAINT users_email_nonempty CHECK (length(email) > 3),
  CONSTRAINT users_full_name_nonempty CHECK (length(btrim(full_name)) > 0),
  CONSTRAINT users_password_hash_nonempty CHECK (length(password_hash) > 0)
);

CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));
CREATE INDEX users_role_active_idx ON users (role_id, is_active);

CREATE TABLE user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  avatar_url text,
  bio text NOT NULL DEFAULT '',
  institution text NOT NULL DEFAULT '',
  program text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_name_nonempty CHECK (length(btrim(name)) > 0),
  CONSTRAINT categories_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  difficulty text NOT NULL DEFAULT 'beginner',
  thumbnail_url text,
  estimated_minutes integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courses_title_nonempty CHECK (length(btrim(title)) > 0),
  CONSTRAINT courses_difficulty_valid CHECK (
    difficulty IN ('beginner', 'intermediate', 'advanced')
  ),
  CONSTRAINT courses_estimated_minutes_nonnegative CHECK (estimated_minutes >= 0)
);

CREATE INDEX courses_published_category_difficulty_created_idx
  ON courses (is_published, category_id, difficulty, created_at DESC);
CREATE INDEX courses_instructor_created_idx
  ON courses (instructor_id, created_at DESC);

CREATE TABLE course_objectives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position integer NOT NULL,
  objective text NOT NULL,
  CONSTRAINT course_objectives_position_positive CHECK (position > 0),
  CONSTRAINT course_objectives_text_nonempty CHECK (length(btrim(objective)) > 0),
  CONSTRAINT course_objectives_course_position_unique UNIQUE (course_id, position)
);

CREATE TABLE course_prerequisites (
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  prerequisite_course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  PRIMARY KEY (course_id, prerequisite_course_id),
  CONSTRAINT course_prerequisites_not_self CHECK (course_id <> prerequisite_course_id)
);
CREATE INDEX course_prerequisites_required_idx
  ON course_prerequisites (prerequisite_course_id);

CREATE TABLE lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  video_url text,
  estimated_minutes integer NOT NULL DEFAULT 0,
  sequence_number integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lessons_title_nonempty CHECK (length(btrim(title)) > 0),
  CONSTRAINT lessons_estimated_minutes_nonnegative CHECK (estimated_minutes >= 0),
  CONSTRAINT lessons_sequence_positive CHECK (sequence_number > 0),
  CONSTRAINT lessons_course_sequence_unique UNIQUE (course_id, sequence_number)
);

CREATE TABLE enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'in_progress',
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT enrollments_status_valid CHECK (
    status IN ('in_progress', 'completed', 'withdrawn')
  ),
  CONSTRAINT enrollments_student_course_unique UNIQUE (student_id, course_id)
);
CREATE INDEX enrollments_student_enrolled_idx
  ON enrollments (student_id, enrolled_at DESC);
CREATE INDEX enrollments_course_status_idx
  ON enrollments (course_id, status);

CREATE TABLE lesson_progress (
  enrollment_id uuid NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enrollment_id, lesson_id)
);
CREATE INDEX lesson_progress_lesson_idx ON lesson_progress (lesson_id);

CREATE TABLE discussion_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'visible',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT discussion_posts_title_nonempty CHECK (length(btrim(title)) > 0),
  CONSTRAINT discussion_posts_content_nonempty CHECK (length(btrim(content)) > 0),
  CONSTRAINT discussion_posts_status_valid CHECK (
    status IN ('visible', 'hidden', 'removed')
  )
);
CREATE INDEX discussion_posts_course_created_idx
  ON discussion_posts (course_id, created_at DESC);
CREATE INDEX discussion_posts_author_created_idx
  ON discussion_posts (author_id, created_at DESC);

CREATE TABLE discussion_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES discussion_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  parent_comment_id uuid REFERENCES discussion_comments(id) ON DELETE CASCADE,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'visible',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT discussion_comments_content_nonempty CHECK (length(btrim(content)) > 0),
  CONSTRAINT discussion_comments_status_valid CHECK (
    status IN ('visible', 'hidden', 'removed')
  )
);
CREATE INDEX discussion_comments_post_created_idx
  ON discussion_comments (post_id, created_at);
CREATE INDEX discussion_comments_parent_idx
  ON discussion_comments (parent_comment_id);

CREATE TABLE post_likes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES discussion_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX post_likes_post_idx ON post_likes (post_id);

CREATE TABLE user_follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followed_id),
  CONSTRAINT user_follows_not_self CHECK (follower_id <> followed_id)
);
CREATE INDEX user_follows_followed_idx ON user_follows (followed_id, follower_id);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_action_nonempty CHECK (length(btrim(action)) > 0),
  CONSTRAINT audit_logs_entity_type_nonempty CHECK (length(btrim(entity_type)) > 0)
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id, created_at DESC);
