process.env.DATABASE_URL ??=
  'postgresql://educonnect_test:placeholder@127.0.0.1:5432/educonnect_test_db';
process.env.JWT_SECRET ??= 'unit-test-only-secret-with-more-than-thirty-two-characters';
process.env.JWT_EXPIRES_IN ??= '15m';
process.env.INSTRUCTOR_INVITE_CODE ??= 'test-instructor-invite';
process.env.NODE_ENV = 'test';
