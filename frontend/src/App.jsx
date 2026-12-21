import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApolloProvider, useMutation, useQuery } from '@apollo/client/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  CircleAlert,
  ChevronDown,
  Clock3,
  Compass,
  GraduationCap,
  Heart,
  LogOut,
  MessageCircle,
  Moon,
  Pencil,
  Search,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { apolloClient } from './apollo/client.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth } from './context/useAuth.js';
import { userFacingErrorMessage } from './utils/error-message.js';
import {
  ADD_COMMENT_MUTATION,
  ADMIN_DASHBOARD_QUERY,
  ADMIN_CATEGORIES_QUERY,
  ADMIN_USERS_QUERY,
  CATEGORIES_QUERY,
  COMPLETE_LESSON_MUTATION,
  CREATE_CATEGORY_MUTATION,
  CREATE_COURSE_MUTATION,
  CREATE_LESSON_MUTATION,
  COURSE_LESSONS_QUERY,
  COURSE_QUERY,
  COURSES_QUERY,
  CREATE_POST_MUTATION,
  DELETE_COURSE_MUTATION,
  DELETE_LESSON_MUTATION,
  DELETE_QUIZ_MUTATION,
  DISCUSSION_FEED_QUERY,
  ENROLL_COURSE_MUTATION,
  FOLLOW_USER_MUTATION,
  INSTRUCTOR_DASHBOARD_QUERY,
  LEARNERS_QUERY,
  LIKE_POST_MUTATION,
  MODERATION_QUEUE_QUERY,
  MODERATE_COMMENT_MUTATION,
  MODERATE_POST_MUTATION,
  MY_ENROLLMENTS_QUERY,
  MANAGED_QUIZ_QUERY,
  PUBLISH_COURSE_MUTATION,
  REORDER_LESSONS_MUTATION,
  SAVE_QUIZ_ANSWER_MUTATION,
  SAVE_QUIZ_MUTATION,
  START_QUIZ_ATTEMPT_MUTATION,
  STUDENT_QUIZ_QUERY,
  SUBMIT_QUIZ_ATTEMPT_MUTATION,
  SET_USER_ACTIVE_MUTATION,
  SET_USER_ROLE_MUTATION,
  STUDENT_DASHBOARD_QUERY,
  UPDATE_COURSE_MUTATION,
  UPDATE_CATEGORY_MUTATION,
  UPDATE_LESSON_MUTATION,
  UNFOLLOW_USER_MUTATION,
  UNLIKE_POST_MUTATION,
} from './graphql/operations.js';
import './styles.css';

const ToastContext = createContext({ notify: () => {}, notifyError: () => {} });

function ErrorNotice({ error }) {
  return error ? (
    <div className="notice notice-error" role="alert">
      {userFacingErrorMessage(error)}
    </div>
  ) : null;
}

function LoadingState({ label = 'Loading your learning space' }) {
  return (
    <div className="loading-state" role="status">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  );
}

function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const value = useMemo(
    () => ({
      notify: (message) => setToast({ message, kind: 'success' }),
      notifyError: (message) => setToast({ message, kind: 'error' }),
    }),
    [],
  );
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
          {toast.kind === 'error' ? <CircleAlert size={18} /> : <CheckCircle2 size={18} />}
          {toast.message}
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

function useToast() {
  return useContext(ToastContext);
}

function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [darkMode, setDarkMode] = useState(
    () => window.localStorage.getItem('educonnect-theme') === 'dark',
  );

  useEffect(() => {
    const theme = darkMode ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('educonnect-theme', theme);
  }, [darkMode]);

  const navItems = user
    ? [
        { to: '/dashboard', label: 'Dashboard', icon: Compass },
        { to: '/courses', label: 'Explore courses', icon: BookOpen },
        { to: '/community', label: 'Community', icon: Users },
        { to: '/feed', label: 'Discussions', icon: MessageCircle },
      ]
    : [
        { to: '/courses', label: 'Explore courses', icon: BookOpen },
        { to: '/login', label: 'Community', icon: Users },
      ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/" aria-label="EduConnect home">
          <span className="brand-mark"><GraduationCap size={21} /></span>
          <span>edu<span>connect</span></span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <Link
              className={location.pathname === to ? 'nav-link active' : 'nav-link'}
              key={to}
              to={to}
            >
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="topbar-actions">
          <button
            className="icon-button theme-toggle"
            type="button"
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setDarkMode((value) => !value)}
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {user ? (
            <div className="account-menu">
              <span className="avatar">{user.fullName?.slice(0, 1).toUpperCase()}</span>
              <span className="account-name">{user.fullName}</span>
              <button
                className="icon-button"
                type="button"
                aria-label="Sign out"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <LogOut size={17} />
              </button>
            </div>
          ) : (
            <Link className="button button-primary topbar-sign-in" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </header>
      <main className="main-content">
        <Outlet />
      </main>
      <footer className="footer">
        <span>EduConnect · Learn with purpose, grow together.</span>
        <span>Built for curious minds.</span>
      </footer>
    </div>
  );
}

function ProtectedRoute() {
  const { user, isRestoring, authError, retrySession } = useAuth();
  const location = useLocation();
  if (isRestoring) return <LoadingState label="Restoring your learning session" />;
  if (authError) {
    return (
      <section className="page-section">
        <ErrorNotice error={authError} />
        <button className="button button-subtle" type="button" onClick={retrySession}>
          Retry connection
        </button>
      </section>
    );
  }
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}

function RoleRoute({ roles }) {
  const { user } = useAuth();
  return roles.includes(user?.role) ? <Outlet /> : <Navigate to="/dashboard" replace />;
}

function CourseCard({ course }) {
  return (
    <article className="course-card">
      <Link to={`/courses/${course.id}`} className="course-art" aria-label={`View ${course.title}`}>
        {course.thumbnailUrl ? (
          <img src={course.thumbnailUrl} alt="" loading="lazy" />
        ) : (
          <span className="art-symbol"><BookOpen size={36} /></span>
        )}
        <span className="art-label">{course.category?.name ?? 'Learning path'}</span>
      </Link>
      <div className="course-card-body">
        <div className="course-meta">
          <span className={`difficulty difficulty-${course.difficulty?.toLowerCase()}`}>
            {course.difficulty?.toLowerCase()}
          </span>
          <span><Clock3 size={14} /> {course.estimatedMinutes} min</span>
        </div>
        <h3><Link to={`/courses/${course.id}`}>{course.title}</Link></h3>
        <p>{course.description || 'Explore practical lessons designed to strengthen your skills.'}</p>
        <div className="course-card-bottom">
          <span className="instructor-name">{course.instructor?.fullName}</span>
          <span>{course.lessonCount} lessons</span>
        </div>
      </div>
    </article>
  );
}

function HomePage() {
  const { data, loading, error } = useQuery(COURSES_QUERY, {
    variables: { filter: { sort: 'POPULARITY', page: 1, pageSize: 3 } },
  });
  const { user } = useAuth();

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={15} /> A better way to learn together</span>
          <h1>Make learning<br /><span>mean more.</span></h1>
          <p>Build your skills with focused courses, then deepen your understanding through conversations with a community of learners.</p>
          <div className="hero-actions">
            <Link className="button button-primary" to="/courses">Explore courses <ArrowRight size={17} /></Link>
            <Link className="button button-subtle" to={user ? '/dashboard' : '/register'}>
              {user ? 'Go to your dashboard' : 'Create your free account'}
            </Link>
          </div>
          <div className="hero-proof">
            <span className="proof-avatar">A</span><span className="proof-avatar proof-two">M</span><span className="proof-avatar proof-three">J</span>
            <span>Learning is better when it’s shared.</span>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-course-card">
            <span className="hero-card-icon"><BookOpen size={24} /></span>
            <span className="mini-label">YOUR NEXT CHAPTER</span>
            <strong>Ideas become<br />understanding.</strong>
            <span className="mini-progress"><i /></span>
            <span className="hero-card-foot"><span>Keep your momentum</span><ArrowUpRight size={17} /></span>
          </div>
          <div className="floating-note"><MessageCircle size={16} /><span>Great question!</span></div>
          <div className="floating-stat"><span className="stat-dot" /> Growing together</div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><span className="eyebrow">Explore your potential</span><h2>Popular learning paths</h2></div>
          <Link className="text-link" to="/courses">Browse all courses <ArrowRight size={16} /></Link>
        </div>
        {loading ? <LoadingState label="Finding popular courses" /> : null}
        <ErrorNotice error={error} />
        <div className="course-grid">
          {data?.courses.nodes.map((course) => <CourseCard key={course.id} course={course} />)}
        </div>
        {!loading && data?.courses.nodes.length === 0 ? (
          <div className="empty-state"><BookOpen size={24} /><p>New learning paths are on their way.</p></div>
        ) : null}
      </section>

      <section className="value-band">
        <div><span className="value-icon"><BookOpen size={21} /></span><strong>Learn at your pace</strong><p>Clear lessons and progress that reflects your journey.</p></div>
        <div><span className="value-icon value-indigo"><MessageCircle size={21} /></span><strong>Think out loud</strong><p>Ask questions and learn from other perspectives.</p></div>
        <div><span className="value-icon value-amber"><Users size={21} /></span><strong>Grow together</strong><p>Find your community and support each other.</p></div>
      </section>
    </>
  );
}

function CoursesPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [filters, setFilters] = useState({ sort: 'NEWEST', page: 1, pageSize: 12 });
  const categoriesResult = useQuery(CATEGORIES_QUERY, { fetchPolicy: 'network-only' });
  const { data, loading, error } = useQuery(COURSES_QUERY, {
    variables: { filter: filters },
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: true,
  });

  function applySearch(event) {
    event.preventDefault();
    setFilters((current) => ({
      ...current,
      search: search.trim() || undefined,
      category: category.trim() || undefined,
      page: 1,
    }));
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div><span className="eyebrow">Find your next step</span><h1>Explore courses</h1><p>Practical learning, taught by people who care about your growth.</p></div>
      </div>
      <form className="course-filters" onSubmit={applySearch}>
        <label className="search-field">
          <Search size={18} />
          <span className="sr-only">Search courses</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search courses, topics, instructors" />
        </label>
        <label className="category-field">
          <span className="sr-only">Filter by category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">{categoriesResult.loading ? 'Loading categories…' : 'All categories'}</option>
            {categoriesResult.data?.categories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="select-field">
          <span className="sr-only">Difficulty</span>
          <select value={filters.difficulty ?? ''} onChange={(event) => setFilters((current) => ({ ...current, difficulty: event.target.value || undefined, page: 1 }))}>
            <option value="">All levels</option><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option>
          </select><ChevronDown size={16} />
        </label>
        <label className="select-field">
          <span className="sr-only">Sort courses</span>
          <select value={filters.sort} onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value, page: 1 }))}>
            <option value="NEWEST">Newest</option><option value="POPULARITY">Most popular</option><option value="TITLE">Title A–Z</option>
          </select><ChevronDown size={16} />
        </label>
        <button className="button button-primary" type="submit">Search</button>
      </form>
      {loading ? <LoadingState label="Loading courses" /> : null}
      <ErrorNotice error={error} />
      <ErrorNotice error={categoriesResult.error} />
      {!categoriesResult.loading && !categoriesResult.error && categoriesResult.data?.categories.length === 0 ? <p className="muted">No categories available. Please contact the administrator.</p> : null}
      {!loading && data ? (
        <>
          <div className="results-caption">{data.courses.totalCount} course{data.courses.totalCount === 1 ? '' : 's'} to explore</div>
          <div className="course-grid">
            {data.courses.nodes.map((course) => <CourseCard key={course.id} course={course} />)}
          </div>
          {data.courses.nodes.length === 0 ? <div className="empty-state"><Search size={24} /><h2>No courses found</h2><p>No courses match those filters yet. Try another search.</p></div> : null}
          {data.courses.totalCount > filters.pageSize ? (
            <div className="pagination">
              <button type="button" className="button button-subtle" disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</button>
              <span>Page {filters.page} of {Math.ceil(data.courses.totalCount / filters.pageSize)}</span>
              <button type="button" className="button button-subtle" disabled={filters.page * filters.pageSize >= data.courses.totalCount} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify, notifyError } = useToast();
  const { data, loading, error } = useQuery(COURSE_QUERY, { variables: { id } });
  const { data: enrollmentData, loading: enrollmentsLoading } = useQuery(MY_ENROLLMENTS_QUERY, { skip: user?.role !== 'STUDENT' });
  const [enroll, enrollState] = useMutation(ENROLL_COURSE_MUTATION, {
    refetchQueries: [MY_ENROLLMENTS_QUERY],
    awaitRefetchQueries: true,
  });
  const course = data?.course;
  const enrollment = enrollmentData?.myEnrollments.find((item) => item.course.id === id);
  const isEnrolled = Boolean(enrollment);
  const isCourseManager = Boolean(
    course && (user?.role === 'ADMIN' || course.instructor.id === user?.id),
  );
  const { data: lessonData, loading: lessonsLoading } = useQuery(COURSE_LESSONS_QUERY, {
    variables: { id },
    skip: !isCourseManager,
  });
  const [createLesson, createLessonState] = useMutation(CREATE_LESSON_MUTATION, {
    refetchQueries: [{ query: COURSE_LESSONS_QUERY, variables: { id } }],
  });
  const [deleteLesson] = useMutation(DELETE_LESSON_MUTATION, {
    refetchQueries: [
      { query: COURSE_LESSONS_QUERY, variables: { id } },
      INSTRUCTOR_DASHBOARD_QUERY,
    ],
  });
  const [updateLesson, updateLessonState] = useMutation(UPDATE_LESSON_MUTATION, {
    refetchQueries: [{ query: COURSE_LESSONS_QUERY, variables: { id } }],
  });
  const [reorderLessons, reorderLessonsState] = useMutation(REORDER_LESSONS_MUTATION, {
    refetchQueries: [{ query: COURSE_LESSONS_QUERY, variables: { id } }],
  });
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonDescription, setLessonDescription] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonMinutes, setLessonMinutes] = useState(10);
  const [lessonToDelete, setLessonToDelete] = useState(null);
  const [editingLessonId, setEditingLessonId] = useState(null);
  const [lessonEditForm, setLessonEditForm] = useState(null);

  if (loading) return <LoadingState label="Opening course" />;
  if (error) return <section className="page-section"><ErrorNotice error={error} /></section>;
  if (!course) return <section className="page-section"><div className="empty-state"><BookOpen size={24} /><h2>Course not found</h2><Link to="/courses">Return to courses</Link></div></section>;

  async function handleEnroll() {
    try {
      await enroll({ variables: { courseId: id } });
      notify('You’re enrolled. Your learning path is ready.');
      navigate(`/learn/${id}`);
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  async function handleCreateLesson(event) {
    event.preventDefault();
    if (!lessonDescription.trim()) {
      notifyError('Enter a lesson description.');
      return;
    }
    if (!lessonContent.trim() && !lessonVideoUrl.trim()) {
      notifyError('Add written learning content, a supported video URL, or both.');
      return;
    }
    if (lessonVideoUrl.trim() && !supportedVideoSource(lessonVideoUrl.trim())) {
      notifyError('Use a supported YouTube or direct video URL.');
      return;
    }
    try {
      await createLesson({
        variables: {
          courseId: id,
          input: {
            title: lessonTitle.trim(),
            description: lessonDescription.trim(),
            content: lessonContent,
            videoUrl: lessonVideoUrl.trim() || null,
            estimatedMinutes: Number(lessonMinutes),
          },
        },
      });
      setLessonTitle('');
      setLessonDescription('');
      setLessonContent('');
      setLessonVideoUrl('');
      setLessonMinutes(10);
      notify('Lesson added to your course.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  async function handleDeleteLesson() {
    if (!lessonToDelete) return;
    try {
      await deleteLesson({ variables: { id: lessonToDelete.id } });
      setLessonToDelete(null);
      notify('Lesson removed.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  function startEditingLesson(lesson) {
    setEditingLessonId(lesson.id);
    setLessonEditForm({
      title: lesson.title,
      description: lesson.description,
      content: lesson.content,
      videoUrl: lesson.videoUrl ?? '',
      estimatedMinutes: String(lesson.estimatedMinutes),
    });
  }

  async function handleUpdateLesson(event) {
    event.preventDefault();
    if (!lessonEditForm.description.trim()) {
      notifyError('Enter a lesson description.');
      return;
    }
    if (!lessonEditForm.content.trim() && !lessonEditForm.videoUrl.trim()) {
      notifyError('Add written learning content, a supported video URL, or both.');
      return;
    }
    if (lessonEditForm.videoUrl.trim() && !supportedVideoSource(lessonEditForm.videoUrl.trim())) {
      notifyError('Use a supported YouTube or direct video URL.');
      return;
    }
    try {
      await updateLesson({
        variables: {
          id: editingLessonId,
          input: {
            ...lessonEditForm,
            estimatedMinutes: Number(lessonEditForm.estimatedMinutes),
            videoUrl: lessonEditForm.videoUrl.trim() || null,
          },
        },
      });
      setEditingLessonId(null);
      setLessonEditForm(null);
      notify('Lesson updated.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  async function moveLesson(index, direction) {
    const lessons = lessonData?.course.lessons ?? [];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;
    const nextLessons = [...lessons];
    [nextLessons[index], nextLessons[targetIndex]] = [
      nextLessons[targetIndex],
      nextLessons[index],
    ];
    try {
      await reorderLessons({
        variables: { courseId: id, lessonIds: nextLessons.map((lesson) => lesson.id) },
      });
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  return (
    <section className="page-section">
      <Link className="back-link" to="/courses">← All courses</Link>
      <div className="course-detail-layout">
        <div className="course-detail-main">
          <div className="detail-art">{course.thumbnailUrl ? <img src={course.thumbnailUrl} alt="" /> : <BookOpen size={42} />}</div>
          <div className="course-meta detail-meta"><span className={`difficulty difficulty-${course.difficulty.toLowerCase()}`}>{course.difficulty.toLowerCase()}</span><span>{course.category.name}</span><span><Clock3 size={14} /> {course.estimatedMinutes} min</span></div>
          <h1>{course.title}</h1>
          <p className="detail-description">{course.description}</p>
          <div className="detail-instructor"><span className="avatar avatar-large">{course.instructor.fullName.slice(0, 1)}</span><div><span className="muted-label">Course instructor</span><strong>{course.instructor.fullName}</strong></div></div>
          <div className="detail-content">
            <h2>What you’ll learn</h2>
            {course.learningObjectives.length ? <ul className="objective-list">{course.learningObjectives.map((objective) => <li key={objective}><Check size={17} />{objective}</li>)}</ul> : <p>Explore the course lessons to build practical knowledge step by step.</p>}
            {course.prerequisites.length ? <div className="prerequisites"><h3>Recommended first</h3>{course.prerequisites.map((item) => <Link key={item.id} to={`/courses/${item.id}`}>{item.title}<ArrowRight size={15} /></Link>)}</div> : null}
          </div>
          {isCourseManager ? (
            <section className="lessons-panel">
              <div className="section-heading"><div><span className="eyebrow">Course content</span><h2>Lessons</h2></div><Link className="text-link" to={`/instructor/courses/${id}/edit`}>Course details <ArrowRight size={15} /></Link></div>
              {lessonsLoading ? <LoadingState label="Loading lessons" /> : null}
              {lessonData?.course.lessons.map((lesson, index) => (
                <article className="lesson-row" key={lesson.id}>
                  <span className={lesson.isCompleted ? 'lesson-number completed' : 'lesson-number'}>{lesson.isCompleted ? <Check size={15} /> : lesson.sequenceNumber}</span>
                  {isCourseManager && editingLessonId === lesson.id ? <form className="lesson-edit-form" onSubmit={handleUpdateLesson}>
                    <label className="form-field"><span>Title</span><input value={lessonEditForm.title} onChange={(event) => setLessonEditForm((current) => ({ ...current, title: event.target.value }))} required maxLength={180} /></label>
                    <label className="form-field"><span>Description</span><input value={lessonEditForm.description} onChange={(event) => setLessonEditForm((current) => ({ ...current, description: event.target.value }))} required maxLength={3000} /></label>
                    <label className="form-field"><span>Content</span><textarea value={lessonEditForm.content} onChange={(event) => setLessonEditForm((current) => ({ ...current, content: event.target.value }))} rows={3} maxLength={50000} /></label>
                    <label className="form-field"><span>Video URL</span><input type="url" value={lessonEditForm.videoUrl} onChange={(event) => setLessonEditForm((current) => ({ ...current, videoUrl: event.target.value }))} /></label>
                    <label className="form-field"><span>Estimated minutes</span><input type="number" min="1" max="10000" value={lessonEditForm.estimatedMinutes} onChange={(event) => setLessonEditForm((current) => ({ ...current, estimatedMinutes: event.target.value }))} required /></label>
                    <div className="lesson-edit-actions"><button className="button button-primary button-small" type="submit" disabled={updateLessonState.loading}>{updateLessonState.loading ? 'Saving…' : 'Save lesson'}</button><button className="button button-subtle button-small" type="button" onClick={() => setEditingLessonId(null)}>Cancel</button></div>
                  </form> : <div className="lesson-copy"><strong>{lesson.title}</strong><span>{lesson.description || `${lesson.estimatedMinutes} minute lesson`}</span>{lesson.content ? <details><summary>View learning content</summary><p>{lesson.content}</p></details> : null}{lesson.videoUrl ? <a href={lesson.videoUrl} target="_blank" rel="noreferrer">Open lesson video</a> : null}</div>}
                  {isCourseManager && editingLessonId !== lesson.id ? <div className="lesson-management">
                    <button className="icon-button" type="button" aria-label={`Move ${lesson.title} up`} disabled={index === 0 || reorderLessonsState.loading} onClick={() => moveLesson(index, -1)}><ArrowUp size={15} /></button>
                    <button className="icon-button" type="button" aria-label={`Move ${lesson.title} down`} disabled={index === lessonData.course.lessons.length - 1 || reorderLessonsState.loading} onClick={() => moveLesson(index, 1)}><ArrowDown size={15} /></button>
                    <button className="icon-button" type="button" aria-label={`Edit ${lesson.title}`} onClick={() => startEditingLesson(lesson)}><Pencil size={15} /></button>
                    <button className="icon-button lesson-delete" type="button" aria-label={`Delete ${lesson.title}`} onClick={() => setLessonToDelete(lesson)}><Trash2 size={15} /></button>
                  </div> : null}
                </article>
              ))}
              {lessonData?.course.lessons.length === 0 ? <p className="muted">The instructor is preparing lessons for this course.</p> : null}
              {isCourseManager ? <form className="lesson-create-form" onSubmit={handleCreateLesson}>
                <h3>Add a lesson</h3>
                <label className="form-field"><span>Lesson title</span><input value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} required maxLength={180} /></label>
                <label className="form-field"><span>Short description</span><input value={lessonDescription} onChange={(event) => setLessonDescription(event.target.value)} required maxLength={3000} /></label>
                <label className="form-field"><span>Learning content</span><textarea value={lessonContent} onChange={(event) => setLessonContent(event.target.value)} rows={4} maxLength={50000} /></label>
                <label className="form-field"><span>Video URL (optional)</span><input type="url" value={lessonVideoUrl} onChange={(event) => setLessonVideoUrl(event.target.value)} maxLength={2048} /></label>
                <label className="form-field"><span>Estimated minutes</span><input type="number" min="1" max="10000" value={lessonMinutes} onChange={(event) => setLessonMinutes(event.target.value)} required /></label>
                <button className="button button-primary" type="submit" disabled={createLessonState.loading}>{createLessonState.loading ? 'Adding lesson…' : 'Add lesson'}</button>
              </form> : null}
            </section>
          ) : null}
          {isCourseManager ? <InstructorQuizManager courseId={id} /> : null}
        </div>
        <aside className="course-enroll-card">
          <div className="enroll-card-art"><Sparkles size={25} /><span>YOUR NEXT CHAPTER</span></div>
          <h2>Start learning today</h2>
          <p>Go at your own pace and track your progress as you learn.</p>
          <div className="enroll-facts"><span><BookOpen size={16} /> {course.lessonCount} lessons</span><span><Clock3 size={16} /> {course.estimatedMinutes} minutes</span><span><Users size={16} /> {course.enrollmentCount} learners</span></div>
          {!user ? <Link className="button button-primary button-wide" to="/login">Sign in to enroll</Link> : user.role === 'STUDENT' && enrollmentsLoading ? <LoadingState label="Checking your enrollment" /> : user.role === 'STUDENT' && !isEnrolled ? (
            <button className="button button-primary button-wide" type="button" disabled={enrollState.loading} onClick={handleEnroll}>{enrollState.loading ? 'Enrolling…' : 'Enroll in course'} <ArrowRight size={16} /></button>
          ) : user.role === 'STUDENT' && isEnrolled ? <Link className="button button-primary button-wide" to={`/learn/${id}`}>{enrollment.progress.completedLessons ? 'Continue learning' : 'Start learning'} <ArrowRight size={16} /></Link> : isCourseManager ? <Link className="button button-primary button-wide" to={`/instructor/courses/${id}/edit`}>Manage this course <ArrowRight size={16} /></Link> : <p className="muted">Sign in as a student to enroll in this course.</p>}
          <ErrorNotice error={enrollState.error} />
        </aside>
      </div>
      {lessonToDelete ? <div className="modal-backdrop" role="presentation">
        <section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-lesson-title">
          <span className="confirm-icon"><Trash2 size={20} /></span>
          <h2 id="delete-lesson-title">Remove this lesson?</h2>
          <p>“{lessonToDelete.title}” and its completion records will be removed from this course.</p>
          <div className="confirm-actions"><button className="button button-subtle" type="button" onClick={() => setLessonToDelete(null)}>Keep lesson</button><button className="button button-danger" type="button" onClick={handleDeleteLesson}>Remove lesson</button></div>
        </section>
      </div> : null}
    </section>
  );
}

function supportedVideoSource(value) {
  if (!value) return null;
  let url;
  try {
    url = new URL(value);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
    const videoId = host === 'youtu.be'
      ? url.pathname.slice(1).split('/')[0]
      : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
    return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
      ? { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` }
      : null;
  }
  if (/\.(mp4|webm|ogg)$/i.test(url.pathname) && ['http:', 'https:'].includes(url.protocol)) {
    return { kind: 'direct', src: url.href };
  }
  return null;
}

function initialQuizQuestion() {
  return { prompt: '', options: ['', '', '', ''], correctOptionIndex: 0, marks: 1 };
}

function quizFormFromData(quiz) {
  if (!quiz) {
    return {
      title: '',
      description: '',
      passingPercentage: '70',
      durationMinutes: '',
      isRequired: true,
      questions: [initialQuizQuestion()],
    };
  }
  return {
    title: quiz.title,
    description: quiz.description,
    passingPercentage: String(quiz.passingPercentage),
    durationMinutes: quiz.durationMinutes ? String(quiz.durationMinutes) : '',
    isRequired: quiz.isRequired,
    questions: quiz.questions.map((question) => ({
      prompt: question.prompt,
      options: question.options.map((option) => option.text),
      correctOptionIndex: question.options.findIndex((option) => option.id === question.correctOptionId),
      marks: question.marks,
    })),
  };
}

function InstructorQuizManager({ courseId }) {
  const { notify, notifyError } = useToast();
  const quizResult = useQuery(MANAGED_QUIZ_QUERY, { variables: { courseId } });
  const [saveQuiz, saveState] = useMutation(SAVE_QUIZ_MUTATION, {
    refetchQueries: [{ query: MANAGED_QUIZ_QUERY, variables: { courseId } }],
  });
  const [deleteQuiz, deleteState] = useMutation(DELETE_QUIZ_MUTATION, {
    refetchQueries: [{ query: MANAGED_QUIZ_QUERY, variables: { courseId } }],
  });
  const [formState, setFormState] = useState(null);
  const form = formState ?? quizFormFromData(quizResult.data?.managedQuiz);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function updateForm(updater) {
    setFormState((current) => updater(current ?? quizFormFromData(quizResult.data?.managedQuiz)));
  }

  function updateQuestion(index, field, value) {
    updateForm((current) => ({
      ...current,
      questions: current.questions.map((question, questionIndex) =>
        questionIndex === index ? { ...question, [field]: value } : question,
      ),
    }));
  }

  function updateOption(questionIndex, optionIndex, value) {
    updateForm((current) => ({
      ...current,
      questions: current.questions.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.map((option, position) =>
                position === optionIndex ? value : option,
              ),
            }
          : question,
      ),
    }));
  }

  async function submitQuiz(event) {
    event.preventDefault();
    try {
      await saveQuiz({
        variables: {
          courseId,
          input: {
            ...form,
            passingPercentage: Number(form.passingPercentage),
            durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
            questions: form.questions.map((question) => ({
              ...question,
              marks: Number(question.marks),
            })),
          },
        },
      });
      notify('Quiz and questions saved.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  async function confirmQuizDelete() {
    try {
      await deleteQuiz({ variables: { courseId } });
      setConfirmDelete(false);
      setFormState(null);
      notify('Quiz deleted.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  if (quizResult.loading) return <section className="panel quiz-management"><LoadingState label="Loading quiz settings" /></section>;
  if (quizResult.error) return <section className="panel quiz-management"><ErrorNotice error={quizResult.error} /></section>;

  return (
    <section className="panel quiz-management">
      <div className="section-heading">
        <div><span className="eyebrow">Assessment</span><h2>{quizResult.data?.managedQuiz ? 'Manage course quiz' : 'Create a course quiz'}</h2></div>
        {quizResult.data?.managedQuiz ? <span className="status status-active">Quiz configured</span> : null}
      </div>
      <form className="quiz-editor" onSubmit={submitQuiz}>
        <label className="form-field"><span>Quiz title</span><input value={form.title} onChange={(event) => updateForm((current) => ({ ...current, title: event.target.value }))} required maxLength={180} /></label>
        <label className="form-field"><span>Description and instructions</span><textarea value={form.description} onChange={(event) => updateForm((current) => ({ ...current, description: event.target.value }))} rows={3} maxLength={5000} /></label>
        <div className="editor-row quiz-settings-row">
          <label className="form-field"><span>Passing percentage</span><input type="number" min="1" max="100" value={form.passingPercentage} onChange={(event) => updateForm((current) => ({ ...current, passingPercentage: event.target.value }))} required /></label>
          <label className="form-field"><span>Duration in minutes <small>Optional</small></span><input type="number" min="1" max="600" value={form.durationMinutes} onChange={(event) => updateForm((current) => ({ ...current, durationMinutes: event.target.value }))} /></label>
          <label className="quiz-required-toggle"><input type="checkbox" checked={form.isRequired} onChange={(event) => updateForm((current) => ({ ...current, isRequired: event.target.checked }))} /> Required for course completion</label>
        </div>
        <div className="quiz-question-list">
          {form.questions.map((question, questionIndex) => (
            <fieldset className="quiz-question-editor" key={questionIndex}>
              <legend>Question {questionIndex + 1}</legend>
              <label className="form-field"><span>Question</span><textarea value={question.prompt} onChange={(event) => updateQuestion(questionIndex, 'prompt', event.target.value)} required rows={2} maxLength={3000} /></label>
              <div className="quiz-option-editor">
                {question.options.map((option, optionIndex) => (
                  <label className="form-field" key={optionIndex}>
                    <span>Option {optionIndex + 1} {question.correctOptionIndex === optionIndex ? '· Correct answer' : ''}</span>
                    <div className="quiz-option-input"><input type="radio" name={`correct-${questionIndex}`} checked={question.correctOptionIndex === optionIndex} onChange={() => updateQuestion(questionIndex, 'correctOptionIndex', optionIndex)} aria-label={`Set option ${optionIndex + 1} as correct`} /><input value={option} onChange={(event) => updateOption(questionIndex, optionIndex, event.target.value)} required maxLength={500} /></div>
                  </label>
                ))}
              </div>
              <div className="quiz-question-footer">
                <label className="form-field"><span>Marks</span><input type="number" min="1" max="1000" value={question.marks} onChange={(event) => updateQuestion(questionIndex, 'marks', event.target.value)} required /></label>
                <button className="button button-subtle button-small" type="button" disabled={form.questions.length === 1} onClick={() => updateForm((current) => ({ ...current, questions: current.questions.filter((_, index) => index !== questionIndex) }))}>Remove question</button>
              </div>
            </fieldset>
          ))}
        </div>
        <div className="quiz-actions">
          <button className="button button-subtle" type="button" disabled={form.questions.length >= 100} onClick={() => updateForm((current) => ({ ...current, questions: [...current.questions, initialQuizQuestion()] }))}>Add question</button>
          <button className="button button-primary" type="submit" disabled={saveState.loading || quizResult.loading}>{saveState.loading ? 'Saving quiz…' : 'Save quiz'}</button>
          {quizResult.data?.managedQuiz ? <button className="button button-danger" type="button" onClick={() => setConfirmDelete(true)}>Delete quiz</button> : null}
        </div>
        <p className="editor-hint">Each question has four options and one correct answer. Quiz settings cannot be changed after students have attempted it, preserving assessment history.</p>
      </form>
      {confirmDelete ? <div className="modal-backdrop" role="presentation"><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-quiz-title"><span className="confirm-icon"><Trash2 size={20} /></span><h2 id="delete-quiz-title">Delete this quiz?</h2><p>Quiz history prevents removal once a student has started an attempt.</p><div className="confirm-actions"><button className="button button-subtle" type="button" onClick={() => setConfirmDelete(false)}>Keep quiz</button><button className="button button-danger" type="button" disabled={deleteState.loading} onClick={confirmQuizDelete}>{deleteState.loading ? 'Deleting…' : 'Delete quiz'}</button></div></section></div> : null}
    </section>
  );
}

function QuizAttemptPanel({ courseId, canAttempt, isCourseComplete }) {
  const { notify, notifyError } = useToast();
  const quizResult = useQuery(STUDENT_QUIZ_QUERY, {
    variables: { courseId },
    fetchPolicy: 'network-only',
  });
  const [startAttempt, startState] = useMutation(START_QUIZ_ATTEMPT_MUTATION, {
    refetchQueries: [{ query: STUDENT_QUIZ_QUERY, variables: { courseId } }],
  });
  const [saveAnswer, saveAnswerState] = useMutation(SAVE_QUIZ_ANSWER_MUTATION);
  const [submitAttempt, submitState] = useMutation(SUBMIT_QUIZ_ATTEMPT_MUTATION, {
    refetchQueries: [
      { query: STUDENT_QUIZ_QUERY, variables: { courseId } },
      MY_ENROLLMENTS_QUERY,
    ],
  });
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answerDraft, setAnswerDraft] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [timerState, setTimerState] = useState(null);
  const autoSubmitting = useRef(false);
  const pendingAnswerSave = useRef(Promise.resolve());
  const quiz = quizResult.data?.studentQuiz;
  const attempt = quiz?.activeAttempt;
  const attemptAnswers = Object.fromEntries(
    (attempt?.answers ?? []).map((answer) => [answer.questionId, answer.selectedOptionId]),
  );
  const answers = answerDraft && attempt?.id && answerDraft.attemptId === attempt.id
    ? answerDraft.answers
    : attemptAnswers;
  const attemptId = attempt?.id;
  const attemptExpiresAt = attempt?.expiresAt;
  const attemptStatus = attempt?.status;

  useEffect(() => {
    if (!attemptId || !attemptExpiresAt || attemptStatus !== 'IN_PROGRESS') return undefined;
    autoSubmitting.current = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(attemptExpiresAt).getTime() - Date.now()) / 1000));
      setTimerState({ attemptId, remaining });
      if (remaining === 0 && !autoSubmitting.current) {
        autoSubmitting.current = true;
        pendingAnswerSave.current
          .then(
            () => submitAttempt({ variables: { attemptId } }),
            () => submitAttempt({ variables: { attemptId } }),
          )
          .then(() => {
            setConfirmSubmit(false);
            notify('Time expired. Your saved answers were submitted.');
          })
          .catch((error) => notifyError(userFacingErrorMessage(error)));
      }
    };
    const timerId = window.setInterval(tick, 1000);
    return () => window.clearInterval(timerId);
  }, [attemptExpiresAt, attemptId, attemptStatus, notify, notifyError, submitAttempt]);

  async function beginAttempt() {
    try {
      await startAttempt({ variables: { quizId: quiz.id } });
      setQuestionIndex(0);
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  async function chooseAnswer(questionId, optionId) {
    const previous = answers[questionId];
    setAnswerDraft({
      attemptId: attempt.id,
      answers: { ...answers, [questionId]: optionId },
    });
    try {
      const request = saveAnswer({
        variables: { attemptId: attempt.id, questionId, optionId },
      });
      pendingAnswerSave.current = request;
      await request;
    } catch (error) {
      setAnswerDraft({
        attemptId: attempt.id,
        answers: { ...answers, [questionId]: previous },
      });
      notifyError(userFacingErrorMessage(error));
    }
  }

  async function finishAttempt() {
    setConfirmSubmit(false);
    try {
      await submitAttempt({ variables: { attemptId: attempt.id } });
      notify('Your quiz has been submitted.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  if (quizResult.loading) return <section className="panel quiz-panel"><LoadingState label="Loading course assessment" /></section>;
  if (quizResult.error) return <section className="panel quiz-panel"><ErrorNotice error={quizResult.error} /></section>;
  if (!quiz) return <section className="panel quiz-panel"><h2>Course assessment</h2><p className="muted">No quiz has been added to this course.</p></section>;

  const activeQuestion = quiz.questions[questionIndex];
  const latestAttempt = quiz.attempts.find((item) => item.status === 'SUBMITTED');
  const timeLeft = timerState && timerState.attemptId === attempt?.id
    ? timerState.remaining
    : null;
  const displayTime = !attempt?.expiresAt
    ? null
    : timeLeft === null
      ? 'Checking…'
      : `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`;

  return (
    <section className="panel quiz-panel">
      <div className="section-heading"><div><span className="eyebrow">{quiz.isRequired ? 'Required assessment' : 'Optional assessment'}</span><h2>{quiz.title}</h2></div>{isCourseComplete ? <span className="status status-active">Course complete</span> : null}</div>
      <p className="quiz-instructions">{quiz.description || `Answer ${quiz.questions.length} questions. You need ${quiz.passingPercentage}% to pass.`}</p>
      <div className="quiz-summary"><span>{quiz.questions.length} questions</span><span>{quiz.questions.reduce((total, question) => total + question.marks, 0)} total marks</span><span>Pass mark {quiz.passingPercentage}%</span>{quiz.durationMinutes ? <span>{quiz.durationMinutes} minutes</span> : null}</div>
      {!canAttempt && !attempt ? <p className="notice notice-info">Complete all lessons before starting this quiz.</p> : null}
      {!attempt && canAttempt ? <button className="button button-primary" type="button" onClick={beginAttempt} disabled={startState.loading}>{startState.loading ? 'Opening quiz…' : latestAttempt ? 'Retry quiz' : 'Start quiz'} <ArrowRight size={16} /></button> : null}
      {attempt ? (
        <div className="quiz-attempt">
          <div className="quiz-attempt-top"><span>Question {questionIndex + 1} of {quiz.questions.length}</span>{displayTime !== null ? <span className={timeLeft !== null && timeLeft <= 60 ? 'quiz-timer quiz-timer-warning' : 'quiz-timer'} aria-live="polite"><Clock3 size={15} /> {displayTime}</span> : null}</div>
          <div className="quiz-progress-track"><i style={{ width: `${((questionIndex + 1) / quiz.questions.length) * 100}%` }} /></div>
          {activeQuestion ? <fieldset className="student-question"><legend>{activeQuestion.prompt}</legend>{activeQuestion.options.map((option) => <label className={answers[activeQuestion.id] === option.id ? 'quiz-answer selected' : 'quiz-answer'} key={option.id}><input type="radio" name={`answer-${activeQuestion.id}`} checked={answers[activeQuestion.id] === option.id} disabled={saveAnswerState.loading || submitState.loading || timeLeft === 0} onChange={() => chooseAnswer(activeQuestion.id, option.id)} /><span>{option.text}</span></label>)}</fieldset> : null}
          <div className="quiz-question-navigation"><button className="button button-subtle" type="button" disabled={questionIndex === 0} onClick={() => setQuestionIndex((current) => current - 1)}>Previous question</button>{questionIndex < quiz.questions.length - 1 ? <button className="button button-subtle" type="button" onClick={() => setQuestionIndex((current) => current + 1)}>Next question</button> : null}<button className="button button-primary" type="button" disabled={submitState.loading || saveAnswerState.loading || timeLeft === 0} onClick={() => setConfirmSubmit(true)}>Submit quiz</button></div>
        </div>
      ) : null}
      {latestAttempt ? <div className="quiz-result-card"><div><span className="eyebrow">Latest result · Attempt {latestAttempt.attemptNumber}</span><strong>{latestAttempt.score}/{latestAttempt.totalMarks} marks · {latestAttempt.percentage}%</strong></div><span className={latestAttempt.passed ? 'status status-active' : 'status'}>{latestAttempt.passed ? 'Passed' : 'Not passed'}</span></div> : null}
      {quiz.attempts.length > 0 ? <details className="quiz-history"><summary>Attempt history ({quiz.attempts.length})</summary>{quiz.attempts.map((item) => <div className="quiz-history-row" key={item.id}><span>Attempt {item.attemptNumber} · {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : 'In progress'}</span><strong>{item.status === 'SUBMITTED' ? `${item.score}/${item.totalMarks} · ${item.percentage}% · ${item.passed ? 'Passed' : 'Not passed'}` : 'In progress'}</strong></div>)}</details> : null}
      {confirmSubmit ? <div className="modal-backdrop" role="presentation"><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="submit-quiz-title"><span className="confirm-icon"><CheckCircle2 size={20} /></span><h2 id="submit-quiz-title">Submit your quiz?</h2><p>You can’t change answers after submitting. Unanswered questions will receive zero marks.</p><div className="confirm-actions"><button className="button button-subtle" type="button" onClick={() => setConfirmSubmit(false)}>Review answers</button><button className="button button-primary" type="button" disabled={submitState.loading} onClick={finishAttempt}>{submitState.loading ? 'Submitting…' : 'Submit quiz'}</button></div></section></div> : null}
    </section>
  );
}

function LearningWorkspace() {
  const { id } = useParams();
  const { data: courseData, loading: courseLoading, error: courseError } = useQuery(COURSE_QUERY, {
    variables: { id },
    fetchPolicy: 'network-only',
  });
  const lessonsResult = useQuery(COURSE_LESSONS_QUERY, {
    variables: { id },
    fetchPolicy: 'network-only',
  });
  const enrollmentResult = useQuery(MY_ENROLLMENTS_QUERY, {
    fetchPolicy: 'network-only',
  });
  const { notify, notifyError } = useToast();
  const [completeLesson, completeState] = useMutation(COMPLETE_LESSON_MUTATION, {
    refetchQueries: [
      { query: COURSE_LESSONS_QUERY, variables: { id } },
      MY_ENROLLMENTS_QUERY,
    ],
  });
  const [selectedLessonId, setSelectedLessonId] = useState('');
  const course = courseData?.course;
  const lessons = lessonsResult.data?.course?.lessons ?? [];
  const enrollment = enrollmentResult.data?.myEnrollments.find((item) => item.course.id === id);
  const currentLesson = lessons.find((lesson) => lesson.id === selectedLessonId)
    ?? lessons.find((lesson) => !lesson.isCompleted)
    ?? lessons[lessons.length - 1];
  const currentIndex = lessons.findIndex((lesson) => lesson.id === currentLesson?.id);
  const progress = enrollment?.progress;
  const video = currentLesson?.videoUrl ? supportedVideoSource(currentLesson.videoUrl) : null;

  async function markComplete() {
    if (!currentLesson) return;
    try {
      await completeLesson({ variables: { lessonId: currentLesson.id } });
      notify('Lesson marked complete. Your progress is saved.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  if (courseLoading || lessonsResult.loading || enrollmentResult.loading) return <LoadingState label="Opening your learning workspace" />;
  if (courseError || lessonsResult.error || enrollmentResult.error) return <section className="page-section"><ErrorNotice error={courseError || lessonsResult.error || enrollmentResult.error} /></section>;
  if (!course || !enrollment) return <section className="page-section"><div className="empty-state"><BookOpen size={24} /><h2>Enrolled course not found</h2><Link to="/courses">Browse courses</Link></div></section>;

  const canAttemptQuiz = Boolean(progress && progress.totalLessons > 0 && progress.completedLessons === progress.totalLessons);

  return (
    <section className="page-section learning-workspace">
      <Link className="back-link" to={`/courses/${id}`}>← Course overview</Link>
      <header className="workspace-header"><div><span className="eyebrow">Your learning workspace</span><h1>{course.title}</h1><p>{course.category.name} · {course.difficulty.toLowerCase()} · {course.estimatedMinutes} minutes</p></div><div className="workspace-progress"><div className="workspace-progress-label"><span>Lesson progress</span><strong>{Math.round(progress.progressPercentage)}%</strong></div><div className="progress-track"><i style={{ width: `${progress.progressPercentage}%` }} /></div><span>{progress.completedLessons} of {progress.totalLessons} lessons complete · {progress.isComplete ? 'Course complete' : 'In progress'}</span></div></header>
      {lessons.length === 0 ? <div className="empty-state"><BookOpen size={24} /><p>Your instructor is preparing course lessons.</p></div> : (
        <div className="workspace-layout">
          <aside className="lesson-sidebar panel"><div className="section-heading"><div><span className="eyebrow">Course contents</span><h2>Lessons</h2></div></div>{lessons.map((lesson, index) => <button className={currentLesson?.id === lesson.id ? 'lesson-nav-item active' : 'lesson-nav-item'} type="button" key={lesson.id} onClick={() => setSelectedLessonId(lesson.id)}><span className={lesson.isCompleted ? 'lesson-number completed' : 'lesson-number'}>{lesson.isCompleted ? <Check size={15} /> : index + 1}</span><span><strong>{lesson.title}</strong><small>{lesson.estimatedMinutes} min</small></span></button>)}</aside>
          <article className="workspace-lesson panel">
            {currentLesson ? <>
              <div className="workspace-lesson-meta"><span>Lesson {currentIndex + 1} of {lessons.length}</span><span><Clock3 size={14} /> {currentLesson.estimatedMinutes} min</span></div>
              <h2>{currentLesson.title}</h2>
              <p className="lesson-description">{currentLesson.description}</p>
              {video?.kind === 'youtube' ? <div className="video-frame"><iframe src={video.src} title={`${currentLesson.title} video`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div> : null}
              {video?.kind === 'direct' ? <div className="video-frame"><video controls preload="metadata" src={video.src}><track kind="captions" /></video></div> : null}
              {currentLesson.content ? <div className="learning-material"><h3>Learning material</h3><div className="learning-content">{currentLesson.content}</div></div> : null}
              {!currentLesson.content && !video ? <div className="notice notice-error">This lesson has no learning material. Please contact the instructor.</div> : null}
              <div className="workspace-lesson-actions"><button className="button button-subtle" type="button" disabled={currentIndex <= 0} onClick={() => setSelectedLessonId(lessons[currentIndex - 1]?.id)}>Previous lesson</button>{currentLesson.isCompleted ? <span className="complete-label"><CheckCircle2 size={16} /> Lesson complete</span> : <button className="button button-primary" type="button" disabled={completeState.loading || (!currentLesson.content && !video)} onClick={markComplete}>{completeState.loading ? 'Saving progress…' : 'Mark as complete'}</button>}<button className="button button-subtle" type="button" disabled={currentIndex >= lessons.length - 1} onClick={() => setSelectedLessonId(lessons[currentIndex + 1]?.id)}>Next lesson</button></div>
            </> : null}
          </article>
        </div>
      )}
      <QuizAttemptPanel courseId={id} canAttempt={canAttemptQuiz} isCourseComplete={progress.isComplete} />
    </section>
  );
}

function CourseEditorPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const { data: courseData, loading: courseLoading, error: courseError } = useQuery(COURSE_QUERY, {
    variables: { id },
    skip: !isEditing,
  });
  const course = courseData?.course;

  if (courseLoading) return <LoadingState label="Loading course details" />;
  if (courseError) return <section className="page-section"><ErrorNotice error={courseError} /></section>;
  if (isEditing && !course) return <section className="page-section"><div className="empty-state"><BookOpen size={24} /><h2>Course not found</h2><Link to="/dashboard">Return to dashboard</Link></div></section>;

  return <CourseEditorForm id={id} course={course} />;
}

function CourseEditorForm({ id, course }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const isEditing = Boolean(id);
  const categoriesResult = useQuery(CATEGORIES_QUERY, { fetchPolicy: 'network-only' });
  const [createCourse, createState] = useMutation(CREATE_COURSE_MUTATION);
  const [updateCourse, updateState] = useMutation(UPDATE_COURSE_MUTATION);
  const [publishCourse, publishState] = useMutation(PUBLISH_COURSE_MUTATION);
  const [deleteCourse, deleteState] = useMutation(DELETE_COURSE_MUTATION);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmationTitle, setConfirmationTitle] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [form, setForm] = useState(() => course ? {
      title: course.title,
      description: course.description,
      categoryId: course.category.id,
      difficulty: course.difficulty,
      thumbnailUrl: course.thumbnailUrl ?? '',
      estimatedMinutes: String(course.estimatedMinutes),
      learningObjectives: course.learningObjectives.join('\n'),
    } : {
      title: '',
      description: '',
      categoryId: '',
      difficulty: 'BEGINNER',
      thumbnailUrl: '',
      estimatedMinutes: '0',
      learningObjectives: '',
    });
    const categories = categoriesResult.data?.categories ?? [];
    const selectedCategory = categories.find((category) => category.id === form.categoryId);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submitCourse(event) {
    event.preventDefault();
    setErrorMessage('');
    const input = {
      title: form.title.trim(),
      description: form.description.trim(),
      categoryId: form.categoryId,
      difficulty: form.difficulty,
      thumbnailUrl: form.thumbnailUrl.trim() || null,
      estimatedMinutes: Number(form.estimatedMinutes),
      learningObjectives: form.learningObjectives.split('\n').map((item) => item.trim()).filter(Boolean),
      prerequisiteCourseIds: course?.prerequisites.map((item) => item.id) ?? [],
    };
    try {
      const result = isEditing
        ? await updateCourse({
            variables: {
              id,
              input: {
                ...input,
                ...(selectedCategory || !course || form.categoryId !== course.category.id
                  ? {}
                  : { categoryId: undefined }),
              },
            },
          })
        : await createCourse({ variables: { input } });
      const savedCourse = isEditing ? result.data.updateCourse : result.data.createCourse;
      notify(isEditing ? 'Course changes saved.' : 'Course created. Add lessons to prepare it for learners.');
      navigate(`/courses/${savedCourse.id}`);
    } catch (error) {
      setErrorMessage(userFacingErrorMessage(error));
    }
  }

  async function togglePublished() {
    try {
      await publishCourse({ variables: { id, isPublished: !course.isPublished } });
      notify(course.isPublished ? 'Course unpublished.' : 'Course published.');
    } catch (error) {
      setErrorMessage(userFacingErrorMessage(error));
    }
  }

  async function confirmCourseDelete() {
    try {
      await deleteCourse({ variables: { id, confirmationTitle } });
      notify('Course deleted.');
      navigate('/dashboard');
    } catch (error) {
      setErrorMessage(userFacingErrorMessage(error));
    }
  }

  return (
    <section className="page-section editor-page">
      <Link className="back-link" to="/dashboard">← Instructor dashboard</Link>
      <div className="page-heading"><div><span className="eyebrow">{isEditing ? 'Course management' : 'Build a learning path'}</span><h1>{isEditing ? 'Edit course' : 'Create a course'}</h1><p>Clear course information helps learners decide whether this path is right for them.</p></div></div>
      {isEditing ? <nav className="course-workflow" aria-label="Course workflow"><span className="workflow-current">1. Details</span><Link to={`/courses/${id}`}>2. Lessons & quiz <ArrowRight size={14} /></Link><Link to={`/courses/${id}`}>3. Preview course</Link></nav> : null}
      {errorMessage ? <div className="notice notice-error" role="alert">{errorMessage}</div> : null}
      <ErrorNotice error={categoriesResult.error} />
      <form className="course-editor panel" onSubmit={submitCourse}>
        <label className="form-field"><span>Course title</span><input name="title" value={form.title} onChange={updateField} required maxLength={180} /></label>
        <label className="form-field"><span>Description</span><textarea name="description" value={form.description} onChange={updateField} required maxLength={10000} rows={5} /></label>
        <div className="editor-row">
          <label className="form-field"><span>Category</span><select name="categoryId" value={form.categoryId} onChange={updateField} required disabled={categoriesResult.loading || categories.length === 0}><option value="" disabled>{categoriesResult.loading ? 'Loading categories…' : categories.length ? 'Select a category' : 'No categories available. Please contact the administrator.'}</option>{course && !selectedCategory ? <option value={course.category.id} disabled>{course.category.name} (inactive)</option> : null}{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select>{!categoriesResult.loading && !categoriesResult.error && categories.length === 0 ? <small>No categories available. Please contact the administrator.</small> : null}</label>
          <label className="form-field"><span>Difficulty</span><select name="difficulty" value={form.difficulty} onChange={updateField}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></label>
          <label className="form-field"><span>Estimated minutes</span><input name="estimatedMinutes" type="number" min="0" max="100000" value={form.estimatedMinutes} onChange={updateField} required /></label>
        </div>
        <label className="form-field"><span>Thumbnail URL (optional)</span><input name="thumbnailUrl" type="url" value={form.thumbnailUrl} onChange={updateField} maxLength={2048} placeholder="https://example.edu/course-image.jpg" /></label>
        <label className="form-field"><span>Learning objectives <small>One objective per line</small></span><textarea name="learningObjectives" value={form.learningObjectives} onChange={updateField} maxLength={15000} rows={5} placeholder={'Understand the core concepts\nApply the skills in a practical project'} /></label>
        <div className="form-footer"><span>{form.learningObjectives.split('\n').filter((item) => item.trim()).length} objectives</span><button className="button button-primary" type="submit" disabled={createState.loading || updateState.loading || categoriesResult.loading || !form.categoryId || (!categories.length && !course)}>{createState.loading || updateState.loading ? 'Saving…' : isEditing ? 'Save course' : 'Create course'} <ArrowRight size={16} /></button></div>
      </form>
      {isEditing ? <div className="course-admin-actions">
        <button className="button button-subtle" type="button" disabled={publishState.loading} onClick={togglePublished}>{course.isPublished ? 'Unpublish course' : 'Publish course'}</button>
        <button className="button button-danger" type="button" onClick={() => setConfirmDelete(true)}>Delete course</button>
      </div> : <p className="editor-hint">Add at least one lesson before publishing. Your draft will remain visible only to you and administrators.</p>}
      {confirmDelete ? <div className="modal-backdrop" role="presentation">
        <section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-course-title">
          <span className="confirm-icon"><Trash2 size={20} /></span>
          <h2 id="delete-course-title">Delete this course?</h2>
          <p>Enter the exact course title to confirm. Courses with enrollments must be unpublished instead.</p>
          <label className="form-field"><span>Course title</span><input value={confirmationTitle} onChange={(event) => setConfirmationTitle(event.target.value)} /></label>
          <div className="confirm-actions"><button className="button button-subtle" type="button" onClick={() => { setConfirmDelete(false); setConfirmationTitle(''); }}>Cancel</button><button className="button button-danger" type="button" disabled={deleteState.loading || confirmationTitle !== course.title} onClick={confirmCourseDelete}>{deleteState.loading ? 'Deleting…' : 'Delete course'}</button></div>
        </section>
      </div> : null}
    </section>
  );
}

function MetricCard({ label, value, icon: Icon, caption, trend }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={18} /></span></div>
      <strong>{value}</strong>
      <span className="metric-caption">{trend ? <ArrowUpRight size={14} /> : null}{caption}</span>
    </article>
  );
}

function StudentDashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useQuery(STUDENT_DASHBOARD_QUERY, {
    fetchPolicy: 'network-only',
  });
  if (loading) return <LoadingState label="Preparing your dashboard" />;
  if (error) return <section className="page-section"><ErrorNotice error={error} /></section>;
  const dashboard = data.studentDashboard;

  return (
    <section className="page-section dashboard-page">
      <div className="dashboard-welcome">
        <div><span className="eyebrow">Your learning space</span><h1>Welcome back, {user.fullName.split(' ')[0]}.</h1><p>Small steps add up. Here’s where your learning is taking you.</p></div>
        <Link className="button button-primary" to="/courses">Find a course <ArrowRight size={16} /></Link>
      </div>
      <div className="metrics-grid">
        <MetricCard label="Enrolled courses" value={dashboard.totalEnrollments} icon={BookOpen} caption="Your active learning paths" />
        <MetricCard label="In progress" value={dashboard.inProgressCourses} icon={Clock3} caption="Pick up where you left off" />
        <MetricCard label="Completed" value={dashboard.completedCourses} icon={CheckCircle2} caption="Knowledge earned" />
        <MetricCard label="Overall progress" value={`${Math.round(dashboard.overallProgress)}%`} icon={ArrowUpRight} caption="Across your courses" trend />
      </div>
      <div className="dashboard-grid">
        <section className="panel learning-panel">
          <div className="section-heading"><div><span className="eyebrow">Keep your momentum</span><h2>Continue learning</h2></div><Link className="text-link" to="/courses">Explore more <ArrowRight size={15} /></Link></div>
          {dashboard.recentEnrollments.length ? dashboard.recentEnrollments.map((item) => (
            <Link className="learning-item" to={`/learn/${item.course.id}`} key={item.id}>
              <span className="learning-thumb"><BookOpen size={19} /></span>
              <span className="learning-copy"><strong>{item.course.title}</strong><span>{item.progress.completedLessons} of {item.progress.totalLessons} lessons</span><span className="progress-track"><i style={{ width: `${item.progress.progressPercentage}%` }} /></span></span>
              <span className="progress-value">{Math.round(item.progress.progressPercentage)}%</span>
            </Link>
          )) : <div className="empty-inline"><p>Your learning journey starts with a course.</p><Link to="/courses">Browse courses <ArrowRight size={15} /></Link></div>}
        </section>
        <section className="panel community-panel">
          <div className="section-heading"><div><span className="eyebrow">Learn out loud</span><h2>Recent conversations</h2></div><Link className="text-link" to="/feed">View feed <ArrowRight size={15} /></Link></div>
          {dashboard.recentActivity.length ? dashboard.recentActivity.slice(0, 3).map((post) => <PostCard key={post.id} post={post} compact />) : <div className="empty-inline"><MessageCircle size={21} /><p>Join a course discussion to see fresh perspectives here.</p><Link to="/courses">Find a course <ArrowRight size={15} /></Link></div>}
        </section>
      </div>
      <section className="learning-tip"><span><Sparkles size={18} /></span><div><strong>Make a little progress today</strong><p>Returning to a lesson for a few minutes can help new ideas stick.</p></div><Link to="/courses">Keep going <ArrowRight size={15} /></Link></section>
    </section>
  );
}

function InstructorDashboard() {
  const { data, loading, error } = useQuery(INSTRUCTOR_DASHBOARD_QUERY);
  if (loading) return <LoadingState label="Loading instructor analytics" />;
  if (error) return <section className="page-section"><ErrorNotice error={error} /></section>;
  const dashboard = data.instructorDashboard;
  return (
    <section className="page-section dashboard-page">
      <div className="dashboard-welcome"><div><span className="eyebrow">Instructor workspace</span><h1>Your course impact</h1><p>Follow enrollment, learner progress, and course conversations.</p></div><Link className="button button-primary" to="/instructor/courses/new">Create a course <ArrowRight size={16} /></Link></div>
      <div className="metrics-grid">
        <MetricCard label="Your courses" value={dashboard.totalCourses} icon={BookOpen} caption={`${dashboard.publishedCourses} published`} />
        <MetricCard label="Published" value={dashboard.publishedCourses} icon={CheckCircle2} caption={`${dashboard.unpublishedCourses} in draft`} />
        <MetricCard label="Learners" value={dashboard.totalEnrollments} icon={Users} caption="Across your courses" />
        <MetricCard label="Average completion" value={`${Math.round(dashboard.averageCompletionPercentage)}%`} icon={ArrowUpRight} caption="Learner progress" trend />
      </div>
      <section className="panel table-panel">
        <div className="section-heading"><div><span className="eyebrow">Course analytics</span><h2>Course performance</h2></div></div>
        {dashboard.courses.length ? (
          <div className="table-scroll"><table><thead><tr><th>Course</th><th>Status</th><th>Learners</th><th>Completed</th><th>Progress</th><th>Discussions</th></tr></thead><tbody>
            {dashboard.courses.map((course) => <tr key={course.courseId}><td><strong>{course.courseTitle}</strong></td><td><span className={course.isPublished ? 'status status-active' : 'status'}>{course.isPublished ? 'Published' : 'Draft'}</span></td><td>{course.enrollmentCount}</td><td>{course.completedEnrollments}</td><td>{Math.round(course.averageProgress)}%</td><td>{course.discussionPosts} posts · {course.comments} replies</td></tr>)}
          </tbody></table></div>
        ) : <div className="empty-inline"><p>You don’t have any courses yet.</p><Link to="/courses">Explore the catalog</Link></div>}
      </section>
    </section>
  );
}

function AdminDashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useQuery(ADMIN_DASHBOARD_QUERY);
  const moderation = useQuery(MODERATION_QUEUE_QUERY, {
    variables: { page: 1, pageSize: 20 },
  });
  const categoriesResult = useQuery(ADMIN_CATEGORIES_QUERY);
  const [search, setSearch] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [filter, setFilter] = useState({ page: 1, pageSize: 25 });
  const usersResult = useQuery(ADMIN_USERS_QUERY, { variables: { filter } });
  const { notify, notifyError } = useToast();
  const [setActive] = useMutation(SET_USER_ACTIVE_MUTATION, { refetchQueries: [ADMIN_USERS_QUERY] });
  const [setRole] = useMutation(SET_USER_ROLE_MUTATION, { refetchQueries: [ADMIN_USERS_QUERY] });
  const [createCategory, createCategoryState] = useMutation(CREATE_CATEGORY_MUTATION, {
    refetchQueries: [ADMIN_CATEGORIES_QUERY, CATEGORIES_QUERY],
  });
  const [updateCategory, updateCategoryState] = useMutation(UPDATE_CATEGORY_MUTATION, {
    refetchQueries: [ADMIN_CATEGORIES_QUERY, CATEGORIES_QUERY],
  });
  const [moderatePost] = useMutation(MODERATE_POST_MUTATION, {
    refetchQueries: [
      { query: MODERATION_QUEUE_QUERY, variables: { page: 1, pageSize: 20 } },
      ADMIN_DASHBOARD_QUERY,
    ],
  });
  const [moderateComment] = useMutation(MODERATE_COMMENT_MUTATION, {
    refetchQueries: [{ query: MODERATION_QUEUE_QUERY, variables: { page: 1, pageSize: 20 } }],
  });

  if (loading) return <LoadingState label="Loading platform reports" />;
  if (error) return <section className="page-section"><ErrorNotice error={error} /></section>;
  const stats = data.adminDashboard;
  function searchUsers(event) {
    event.preventDefault();
    setFilter((current) => ({ ...current, search: search.trim() || undefined, page: 1 }));
  }

  async function updateUser(action, variables) {
    try {
      await action({ variables });
      notify('Account updated.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  async function addCategory(event) {
    event.preventDefault();
    try {
      await createCategory({ variables: { name: categoryName.trim() } });
      setCategoryName('');
      notify('Category added to the course catalog.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  async function saveCategory(event) {
    event.preventDefault();
    try {
      await updateCategory({
        variables: { id: editingCategory.id, name: editingCategory.name },
      });
      setEditingCategory(null);
      notify('Category name updated.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  return (
    <section className="page-section dashboard-page">
      <div className="dashboard-welcome"><div><span className="eyebrow">Platform overview</span><h1>Admin dashboard</h1><p>Monitor learning activity and manage the EduConnect community.</p></div><span className="admin-badge"><Shield size={16} /> Administrator</span></div>
      <div className="metrics-grid metrics-grid-wide">
        <MetricCard label="Users" value={stats.totalUsers} icon={Users} caption={`${stats.totalStudents} students · ${stats.totalInstructors} instructors`} />
        <MetricCard label="Courses" value={stats.totalCourses} icon={BookOpen} caption="Across the platform" />
        <MetricCard label="Enrollments" value={stats.totalEnrollments} icon={GraduationCap} caption={`${stats.completedEnrollments} completed`} />
        <MetricCard label="Discussion posts" value={stats.totalDiscussionPosts} icon={MessageCircle} caption={`${stats.totalComments} comments`} />
        <MetricCard label="Likes" value={stats.totalLikes} icon={Heart} caption={`${stats.totalFollows} learner follows`} />
      </div>
      <section className="panel category-admin-panel">
        <div className="section-heading"><div><span className="eyebrow">Course catalog</span><h2>Manage categories</h2></div></div>
        <p className="muted">Categories in this list are stored in PostgreSQL. Deactivate categories to hide them from new course selection without affecting existing courses.</p>
        <form className="category-create-form" onSubmit={addCategory}><label className="form-field"><span>New category name</span><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required maxLength={100} /></label><button className="button button-primary" type="submit" disabled={createCategoryState.loading}>{createCategoryState.loading ? 'Adding…' : 'Add category'}</button></form>
        {categoriesResult.loading ? <LoadingState label="Loading categories" /> : null}
        <ErrorNotice error={categoriesResult.error} />
        {categoriesResult.data?.adminCategories.length ? <div className="category-admin-list">{categoriesResult.data.adminCategories.map((category) => <div className="category-admin-row" key={category.id}>
          {editingCategory?.id === category.id ? <form className="category-rename-form" onSubmit={saveCategory}><label className="sr-only" htmlFor={`category-${category.id}`}>Category name</label><input id={`category-${category.id}`} value={editingCategory.name} onChange={(event) => setEditingCategory((current) => ({ ...current, name: event.target.value }))} required maxLength={100} /><button className="button button-primary button-small" type="submit" disabled={updateCategoryState.loading}>Save</button><button className="button button-subtle button-small" type="button" onClick={() => setEditingCategory(null)}>Cancel</button></form> : <><div><strong>{category.name}</strong><span className={category.isActive ? 'status status-active' : 'status'}>{category.isActive ? 'Active' : 'Inactive'}</span></div><div className="category-admin-actions"><button className="button button-subtle button-small" type="button" onClick={() => setEditingCategory({ id: category.id, name: category.name })}>Rename</button><button className="button button-subtle button-small" type="button" disabled={updateCategoryState.loading} onClick={() => updateCategory({ variables: { id: category.id, isActive: !category.isActive } }).then(() => notify(category.isActive ? 'Category deactivated.' : 'Category activated.')).catch((mutationError) => notifyError(userFacingErrorMessage(mutationError)))}>{category.isActive ? 'Deactivate' : 'Activate'}</button></div></>}
        </div>)}</div> : null}
        {!categoriesResult.loading && !categoriesResult.error && categoriesResult.data?.adminCategories.length === 0 ? <p className="muted">No categories available. Please contact the administrator.</p> : null}
      </section>
      <div className="dashboard-grid">
        <section className="panel table-panel">
          <div className="section-heading"><div><span className="eyebrow">Community care</span><h2>Manage users</h2></div></div>
          <form className="admin-search" onSubmit={searchUsers}><label className="search-field"><Search size={17} /><span className="sr-only">Search users</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search names or email" /></label><button className="button button-primary button-small" type="submit">Search</button></form>
          {usersResult.loading ? <LoadingState label="Loading user accounts" /> : null}
          <ErrorNotice error={usersResult.error} />
          {usersResult.data ? <div className="table-scroll"><table><thead><tr><th>Learner</th><th>Role</th><th>Account</th><th>Actions</th></tr></thead><tbody>
            {usersResult.data.adminUsers.nodes.map((account) => <tr key={account.id}><td><strong>{account.fullName}</strong><span className="table-subtext">{account.email}</span></td><td>{account.role.toLowerCase()}</td><td><span className={account.isActive ? 'status status-active' : 'status'}>{account.isActive ? 'Active' : 'Inactive'}</span></td><td><div className="table-actions">
              <button type="button" className="button button-subtle button-small" disabled={account.id === user.id} onClick={() => updateUser(setActive, { userId: account.id, isActive: !account.isActive })}>{account.isActive ? 'Deactivate' : 'Activate'}</button>
              {account.role !== 'ADMIN' ? <button type="button" className="button button-subtle button-small" onClick={() => updateUser(setRole, { userId: account.id, role: account.role === 'STUDENT' ? 'INSTRUCTOR' : 'STUDENT' })}>Make {account.role === 'STUDENT' ? 'instructor' : 'student'}</button> : null}
            </div></td></tr>)}
          </tbody></table></div> : null}
        </section>
        <section className="panel popular-panel">
          <div className="section-heading"><div><span className="eyebrow">Last 30 days</span><h2>Popular courses</h2></div></div>
          {stats.popularCourses.length ? stats.popularCourses.map((course, index) => <div className="popular-course" key={course.courseId}><span className="popular-rank">0{index + 1}</span><div><strong>{course.courseTitle}</strong><span>{course.enrollmentCount} enrollments · {course.postCount} discussions</span></div><span className="popular-score">{course.popularityScore}</span></div>) : <div className="empty-inline"><p>No course activity has been recorded yet.</p></div>}
          <div className="engagement-summary"><span><Heart size={16} /> {stats.totalLikes} likes</span><span><Users size={16} /> {stats.totalFollows} follows</span></div>
        </section>
      </div>
      <section className="moderation-panel">
        <div className="section-heading">
          <div><span className="eyebrow">Community standards</span><h2>Discussion moderation</h2></div>
        </div>
        {moderation.loading ? <LoadingState label="Loading moderation queue" /> : null}
        <ErrorNotice error={moderation.error} />
        {moderation.data?.moderationQueue.nodes.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            canModerate
            onModerate={(status) => updateUser(moderatePost, { id: post.id, status })}
            onModerateComment={(id, status) => updateUser(moderateComment, { id, status })}
          />
        ))}
        {!moderation.loading && moderation.data?.moderationQueue.nodes.length === 0 ? (
          <div className="empty-inline"><p>No discussion posts need review.</p></div>
        ) : null}
      </section>
    </section>
  );
}

function CommentText({ comment, canModerate, onModerate }) {
  return (
    <>
      <strong>{comment.author.fullName}</strong>
      <p>{comment.content}</p>
      {canModerate ? <div className="comment-moderation">
        <span className="status">{comment.status.toLowerCase()}</span>
        {comment.status !== 'VISIBLE' ? <button type="button" onClick={() => onModerate(comment.id, 'VISIBLE')}>Restore</button> : null}
        {comment.status === 'VISIBLE' ? <button type="button" onClick={() => onModerate(comment.id, 'HIDDEN')}>Hide</button> : null}
        {comment.status !== 'REMOVED' ? <button type="button" onClick={() => onModerate(comment.id, 'REMOVED')}>Remove</button> : null}
      </div> : null}
    </>
  );
}

function PostCard({
  post,
  compact = false,
  canModerate = false,
  onModerate,
  onModerateComment,
}) {
  const [reactionOverride, setReactionOverride] = useState(null);
  const [comment, setComment] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyContent, setReplyContent] = useState('');
  const { notify, notifyError } = useToast();
  const [likePost, likeState] = useMutation(LIKE_POST_MUTATION);
  const [unlikePost, unlikeState] = useMutation(UNLIKE_POST_MUTATION);
  const [addComment, commentState] = useMutation(ADD_COMMENT_MUTATION, {
    refetchQueries: [{ query: DISCUSSION_FEED_QUERY, variables: { page: 1, pageSize: 20 } }],
  });

  const overrideMatchesPost = reactionOverride
    && reactionOverride.postId === post.id
    && reactionOverride.serverLiked === post.viewerHasLiked
    && reactionOverride.serverLikeCount === post.likeCount;
  const liked = overrideMatchesPost ? reactionOverride.liked : post.viewerHasLiked;
  const likeCount = overrideMatchesPost ? reactionOverride.likeCount : post.likeCount;

  async function toggleLike() {
    const nextLiked = !liked;
    setReactionOverride({
      postId: post.id,
      serverLiked: post.viewerHasLiked,
      serverLikeCount: post.likeCount,
      liked: nextLiked,
      likeCount: likeCount + (nextLiked ? 1 : -1),
    });
    try {
      await (nextLiked ? likePost : unlikePost)({ variables: { id: post.id } });
    } catch (error) {
      setReactionOverride(null);
      notifyError(userFacingErrorMessage(error));
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    if (!comment.trim()) return;
    try {
      await addComment({ variables: { input: { postId: post.id, content: comment.trim() } } });
      setComment('');
      notify('Your comment was added.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  async function submitReply(event, parentCommentId) {
    event.preventDefault();
    if (!replyContent.trim()) return;
    try {
      await addComment({
        variables: {
          input: {
            postId: post.id,
            parentCommentId,
            content: replyContent.trim(),
          },
        },
      });
      setReplyContent('');
      setReplyingTo(null);
      notify('Your reply was added.');
    } catch (error) {
      notifyError(userFacingErrorMessage(error));
    }
  }

  return (
    <article className={compact ? 'post-card post-compact' : 'post-card'}>
      <div className="post-header">
        <span className="avatar">{post.author.fullName.slice(0, 1).toUpperCase()}</span>
        <div><strong>{post.author.fullName}</strong><span>{post.course.title} · {new Date(post.createdAt).toLocaleDateString()}</span></div>
      </div>
      <h3>{post.title}</h3>
      <p className="post-content">{post.content}</p>
      {canModerate ? (
        <div className="moderation-actions">
          <span className={post.status === 'VISIBLE' ? 'status status-active' : 'status'}>{post.status.toLowerCase()}</span>
          {post.status !== 'VISIBLE' ? <button className="button button-subtle button-small" type="button" onClick={() => onModerate('VISIBLE')}>Restore post</button> : null}
          {post.status === 'VISIBLE' ? <button className="button button-subtle button-small" type="button" onClick={() => onModerate('HIDDEN')}>Hide</button> : null}
          {post.status !== 'REMOVED' ? <button className="button button-danger button-small" type="button" onClick={() => onModerate('REMOVED')}>Remove</button> : null}
        </div>
      ) : (
        <div className="post-actions">
          <button type="button" className={liked ? 'post-action liked' : 'post-action'} aria-pressed={liked} disabled={likeState.loading || unlikeState.loading} onClick={toggleLike}><Heart size={17} fill={liked ? 'currentColor' : 'none'} /> {likeCount} likes</button>
          <span className="post-action"><MessageCircle size={17} /> {post.commentCount} comments</span>
        </div>
      )}
      {!compact && (post.status === 'VISIBLE' || canModerate) ? (
        <>
          {post.comments.length ? (
            <div className="comments-list">
              {post.comments.map((item) => (
                <div className="comment-item" key={item.id}>
                  <span className="comment-avatar">{item.author.fullName.slice(0, 1)}</span>
                  <div>
                    <CommentText comment={item} canModerate={canModerate} onModerate={onModerateComment} />
                    {item.replies.map((reply) => (
                      <div className="reply-item" key={reply.id}>
                        <CommentText comment={reply} canModerate={canModerate} onModerate={onModerateComment} />
                      </div>
                    ))}
                    {!canModerate && post.status === 'VISIBLE' && item.status === 'VISIBLE' ? (
                      <>
                        <button
                          className="button button-subtle button-small"
                          type="button"
                          onClick={() => setReplyingTo(replyingTo === item.id ? null : item.id)}
                        >
                          {replyingTo === item.id ? 'Cancel reply' : 'Reply'}
                        </button>
                        {replyingTo === item.id ? (
                          <form className="comment-form" onSubmit={(event) => submitReply(event, item.id)}>
                            <label className="sr-only" htmlFor={`reply-${item.id}`}>Write a reply</label>
                            <input
                              id={`reply-${item.id}`}
                              value={replyContent}
                              onChange={(event) => setReplyContent(event.target.value)}
                              placeholder="Write a reply…"
                              maxLength={2000}
                            />
                            <button className="button button-subtle button-small" type="submit" disabled={commentState.loading || !replyContent.trim()}>Reply</button>
                          </form>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {!canModerate && post.status === 'VISIBLE' ? <form className="comment-form" onSubmit={submitComment}><label className="sr-only" htmlFor={`comment-${post.id}`}>Write a comment</label><input id={`comment-${post.id}`} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add to the conversation…" maxLength={2000} /><button className="button button-subtle button-small" type="submit" disabled={commentState.loading || !comment.trim()}>Comment</button></form> : null}
        </>
      ) : null}
    </article>
  );
}

function FeedPage() {
  const { user } = useAuth();
  const { data, loading, error, fetchMore } = useQuery(DISCUSSION_FEED_QUERY, {
    variables: { page: 1, pageSize: 20 },
    fetchPolicy: 'network-only',
  });
  const { data: enrollmentsData } = useQuery(MY_ENROLLMENTS_QUERY, {
    skip: user.role !== 'STUDENT',
  });
  const { data: instructorCoursesData } = useQuery(COURSES_QUERY, {
    variables: { filter: { page: 1, pageSize: 50 } },
    skip: user.role !== 'INSTRUCTOR',
  });
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const { notify, notifyError } = useToast();
  const [createPost, createState] = useMutation(CREATE_POST_MUTATION, {
    refetchQueries: [{ query: DISCUSSION_FEED_QUERY, variables: { page: 1, pageSize: 20 } }],
  });
  const availableCourses = user.role === 'STUDENT'
    ? (enrollmentsData?.myEnrollments ?? []).map((item) => item.course)
    : (instructorCoursesData?.courses.nodes ?? []).filter(
        (course) => course.instructor.id === user.id,
      );
  const selectedCourseId = availableCourses.some((course) => course.id === courseId)
    ? courseId
    : availableCourses[0]?.id ?? '';

  async function submitPost(event) {
    event.preventDefault();
    try {
      await createPost({ variables: { input: { courseId: selectedCourseId, title: title.trim(), content: content.trim() } } });
      setTitle('');
      setContent('');
      notify('Your discussion post is live.');
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  return (
    <section className="page-section feed-page">
      <div className="page-heading"><div><span className="eyebrow">A space for good questions</span><h1>Course discussions</h1><p>Share what you’re learning and build on each other’s ideas.</p></div></div>
      {availableCourses.length ? <form className="create-post panel" onSubmit={submitPost}>
        <div className="section-heading"><div><span className="eyebrow">Start a conversation</span><h2>What’s on your mind?</h2></div></div>
        <label className="form-field"><span>Course</span><select value={selectedCourseId} onChange={(event) => setCourseId(event.target.value)}>{availableCourses.map((course) => <option value={course.id} key={course.id}>{course.title}</option>)}</select></label>
        <label className="form-field"><span>Post title</span><input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={180} placeholder="Give your discussion a clear title" /></label>
        <label className="form-field"><span>Your post</span><textarea value={content} onChange={(event) => setContent(event.target.value)} required maxLength={12000} rows={4} placeholder="Ask a question, share an insight, or invite another perspective…" /></label>
        <div className="form-footer"><span>{content.length}/12000</span><button className="button button-primary" type="submit" disabled={createState.loading || !selectedCourseId}>{createState.loading ? 'Posting…' : 'Publish post'} <ArrowRight size={16} /></button></div>
      </form> : <div className="notice notice-info">{user.role === 'STUDENT' ? <>Enroll in a course to join its discussions. <Link to="/courses">Explore courses</Link></> : 'There are no courses available for you to discuss.'}</div>}
      {loading ? <LoadingState label="Loading conversations" /> : null}
      <ErrorNotice error={error} />
      <div className="feed-list">{data?.personalizedFeed.nodes.map((post) => <PostCard key={post.id} post={post} />)}</div>
      {!loading && data?.personalizedFeed.nodes.length === 0 ? <div className="empty-state"><MessageCircle size={26} /><h2>It’s quiet here — for now.</h2><p>Join a course and start a discussion with fellow learners.</p></div> : null}
      {data?.personalizedFeed.nodes.length < data?.personalizedFeed.totalCount ? (
        <button
          className="button button-subtle load-more"
          type="button"
          onClick={() => fetchMore({
            variables: {
              page: Math.ceil(data.personalizedFeed.nodes.length / 20) + 1,
              pageSize: 20,
            },
            updateQuery: (previous, { fetchMoreResult }) => fetchMoreResult
              ? {
                  ...previous,
                  personalizedFeed: {
                    ...fetchMoreResult.personalizedFeed,
                    nodes: [
                      ...previous.personalizedFeed.nodes,
                      ...fetchMoreResult.personalizedFeed.nodes,
                    ],
                  },
                }
              : previous,
          })}
        >
          Load more conversations
        </button>
      ) : null}
    </section>
  );
}

function CommunityPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState({ page: 1, pageSize: 24 });
  const { data, loading, error } = useQuery(LEARNERS_QUERY, { variables: { filter } });
  const [followUser, { loading: followLoading }] = useMutation(FOLLOW_USER_MUTATION, {
    optimisticResponse: { followUser: true },
    update(cache, { data }, { variables }) {
      if (!data?.followUser) return;
      const cacheId = cache.identify({ __typename: 'User', id: variables.userId });
      cache.modify({
        id: cacheId,
        fields: {
          isFollowedByViewer: () => true,
          followerCount: (count = 0) => count + 1,
        },
      });
    },
    refetchQueries: [LEARNERS_QUERY],
  });
  const [unfollowUser, { loading: unfollowLoading }] = useMutation(UNFOLLOW_USER_MUTATION, {
    optimisticResponse: { unfollowUser: true },
    update(cache, { data }, { variables }) {
      if (!data?.unfollowUser) return;
      const cacheId = cache.identify({ __typename: 'User', id: variables.userId });
      cache.modify({
        id: cacheId,
        fields: {
          isFollowedByViewer: () => false,
          followerCount: (count = 0) => Math.max(0, count - 1),
        },
      });
    },
    refetchQueries: [LEARNERS_QUERY],
  });
  const { notify, notifyError } = useToast();
  const followPending = followLoading || unfollowLoading;

  async function searchLearners(event) {
    event.preventDefault();
    setFilter((current) => ({ ...current, search: search.trim() || undefined, page: 1 }));
  }

  async function toggleFollow(learner) {
    const wasFollowing = learner.isFollowedByViewer;
    try {
      const { data } = await (wasFollowing ? unfollowUser : followUser)({
        variables: { userId: learner.id },
      });
      if (!data?.[wasFollowing ? 'unfollowUser' : 'followUser']) {
        notifyError('Unable to update your follow status. Please try again.');
        return;
      }
      notify(wasFollowing ? `You unfollowed ${learner.fullName}.` : `You’re now following ${learner.fullName}.`);
    } catch (mutationError) {
      notifyError(userFacingErrorMessage(mutationError));
    }
  }

  return (
    <section className="page-section">
      <div className="page-heading"><div><span className="eyebrow">Learning is a team effort</span><h1>Meet the community</h1><p>Find learners, follow their journey, and share ideas along the way.</p></div></div>
      <form className="community-search" onSubmit={searchLearners}><label className="search-field"><Search size={18} /><span className="sr-only">Search learners</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by learner name" /></label><button className="button button-primary" type="submit">Search learners</button></form>
      {loading ? <LoadingState label="Finding learners" /> : null}<ErrorNotice error={error} />
      <div className="learner-grid">{data?.learners.nodes.map((learner) => <article className="learner-card" key={learner.id}>
        <span className="learner-avatar">{learner.fullName.slice(0, 1).toUpperCase()}</span><span className="learner-role">{learner.role.toLowerCase()}</span><h3>{learner.fullName}</h3>
        <p>{learner.profile.bio || learner.profile.program || 'A curious mind on a learning journey.'}</p>
        <span className="learner-affiliation">{learner.profile.institution || 'EduConnect learner'}</span>
        <div className="learner-stats"><span>{learner.followerCount} followers</span><span>{learner.followingCount} following</span></div>
        {user.role === 'STUDENT' ? <button className={learner.isFollowedByViewer ? 'button button-subtle button-wide' : 'button button-primary button-wide'} type="button" disabled={followPending} onClick={() => toggleFollow(learner)}>{learner.isFollowedByViewer ? 'Following' : 'Follow learner'}</button> : null}
      </article>)}</div>
      {!loading && data?.learners.nodes.length === 0 ? <div className="empty-state"><Users size={25} /><h2>No learners found</h2><p>Try a different name.</p></div> : null}
    </section>
  );
}

function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const isRegister = mode === 'register';
  const [role, setRole] = useState('STUDENT');
  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    setErrorMessage('');
    const form = new FormData(event.currentTarget);
    if (
      isRegister &&
      form.get('password') !== form.get('confirmPassword')
    ) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        await register({
          fullName: form.get('fullName'),
          email: form.get('email'),
          password: form.get('password'),
          confirmPassword: form.get('confirmPassword'),
          role,
          ...(role === 'INSTRUCTOR' ? { invitationCode: form.get('invitationCode') } : {}),
        });
      } else {
        await login({ email: form.get('email'), password: form.get('password') });
      }
      const destination = location.state?.from?.pathname;
      if (destination) navigate(destination, { replace: true });
    } catch (error) {
      setErrorMessage(userFacingErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-aside">
        <Link className="brand brand-light" to="/"><span className="brand-mark"><GraduationCap size={21} /></span><span>edu<span>connect</span></span></Link>
        <div><span className="eyebrow">A community for curious minds</span><h1>Bring your<br />next idea<br /><span>to life.</span></h1><p>Learn a little. Ask a question. Help someone else see things differently.</p></div>
        <span className="auth-aside-foot">A place to learn — and belong.</span>
      </div>
      <div className="auth-form-wrap">
        <div className="auth-form-box">
          <span className="eyebrow">{isRegister ? 'Start your journey' : 'Welcome back'}</span>
          <h2>{isRegister ? 'Create your account' : 'Sign in to EduConnect'}</h2>
          <p>{isRegister ? 'Your next learning chapter starts here.' : 'Pick up where your curiosity left off.'}</p>
          {errorMessage ? <div className="notice notice-error" role="alert">{errorMessage}</div> : null}
          <form className="auth-form" onSubmit={submit}>
            {isRegister ? <label className="form-field"><span>Full name</span><input name="fullName" autoComplete="name" required maxLength={120} /></label> : null}
            <label className="form-field"><span>Email address</span><input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
            <label className="form-field"><span>Password</span><input name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={8} pattern={isRegister ? '(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}' : undefined} title="Use 8+ characters with uppercase, lowercase, a number, and a special character." /></label>
            {isRegister ? <>
              <label className="form-field"><span>Confirm password</span><input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} /></label>
              <label className="form-field"><span>I’m joining as a</span><select value={role} onChange={(event) => setRole(event.target.value)}><option value="STUDENT">Student</option><option value="INSTRUCTOR">Instructor</option></select></label>
              {role === 'INSTRUCTOR' ? <label className="form-field"><span>Instructor invitation code</span><input name="invitationCode" type="password" required /></label> : null}
            </> : null}
            <button className="button button-primary button-wide auth-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={16} /></button>
          </form>
          <div className="auth-switch">{isRegister ? 'Already have an account?' : 'New to EduConnect?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></div>
          <Link className="text-link auth-home-link" to="/">Back to home <ArrowRight size={15} /></Link>
        </div>
      </div>
    </section>
  );
}

function DashboardRouter() {
  const { user } = useAuth();
  if (user.role === 'ADMIN') return <AdminDashboard />;
  if (user.role === 'INSTRUCTOR') return <InstructorDashboard />;
  return <StudentDashboard />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="courses" element={<CoursesPage />} />
        <Route path="courses/:id" element={<CourseDetailPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<RoleRoute roles={['INSTRUCTOR', 'ADMIN']} />}>
            <Route path="instructor/courses/new" element={<CourseEditorPage />} />
            <Route path="instructor/courses/:id/edit" element={<CourseEditorPage />} />
          </Route>
          <Route element={<RoleRoute roles={['STUDENT']} />}>
            <Route path="learn/:id" element={<LearningWorkspace />} />
          </Route>
        </Route>
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<DashboardRouter />} />
          <Route element={<RoleRoute roles={['STUDENT', 'INSTRUCTOR', 'ADMIN']} />}>
            <Route path="feed" element={<FeedPage />} />
            <Route path="community" element={<CommunityPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ApolloProvider client={apolloClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider><AppRoutes /></ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ApolloProvider>
  );
}
