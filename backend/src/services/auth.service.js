import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { usersRepository } from '../repositories/users.repository.js';
import { badInput, conflict, unauthenticated } from '../utils/graphql-errors.js';

const passwordSchema = z
  .string()
  .min(8)
  .regex(/[A-Z]/, 'Password must contain an uppercase letter.')
  .regex(/[a-z]/, 'Password must contain a lowercase letter.')
  .regex(/\d/, 'Password must contain a number.')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character.');

const registerSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    password: passwordSchema,
    confirmPassword: z.string(),
    role: z.enum(['student', 'instructor']).default('student'),
    invitationCode: z.string().optional(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

function assertJwtConfiguration() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }
  return secret;
}

function sameSecret(candidate, expected) {
  if (!candidate || !expected) return false;
  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return (
    candidateBuffer.length === expectedBuffer.length &&
    timingSafeEqual(candidateBuffer, expectedBuffer)
  );
}

function createToken(user) {
  return jwt.sign({ role: user.role }, assertJwtConfiguration(), {
    algorithm: 'HS256',
    subject: user.id,
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    issuer: 'educonnect',
    audience: 'educonnect-web',
  });
}

function publicUser(user) {
  const safeUser = { ...user };
  delete safeUser.password_hash;
  return safeUser;
}

export const authService = {
  async register(input) {
    assertJwtConfiguration();
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw badInput(issue.message, { field: issue.path.join('.') });
    }

    const values = parsed.data;
    if (
      values.role === 'instructor' &&
      !sameSecret(values.invitationCode, process.env.INSTRUCTOR_INVITE_CODE)
    ) {
      throw badInput('A valid instructor invitation code is required.');
    }

    const email = values.email.toLowerCase();
    const passwordHash = await bcrypt.hash(values.password, 12);

    try {
      const user = await usersRepository.create({
        email,
        passwordHash,
        fullName: values.fullName,
        role: values.role,
      });
      return { token: createToken(user), user: publicUser(user) };
    } catch (error) {
      if (error.code === '23505') {
        throw conflict('This email address is already registered.');
      }
      throw error;
    }
  },

  async login(input) {
    assertJwtConfiguration();
    const email = z.string().trim().email().safeParse(input.email);
    const password = z.string().min(1).safeParse(input.password);
    if (!email.success || !password.success) {
      throw unauthenticated();
    }

    const user = await usersRepository.findByEmail(email.data.toLowerCase());
    const validPassword =
      user?.is_active && (await bcrypt.compare(password.data, user.password_hash));

    if (!validPassword) {
      throw unauthenticated();
    }

    return { token: createToken(user), user: publicUser(user) };
  },

  async updateProfile(userId, input) {
    const profileSchema = z.object({
      fullName: z.string().trim().min(1).max(120).optional(),
      avatarUrl: z
        .string()
        .url()
        .max(2048)
        .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol))
        .nullable()
        .optional(),
      bio: z.string().max(1000).optional(),
      institution: z.string().max(160).optional(),
      program: z.string().max(160).optional(),
    });
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) {
      throw badInput(parsed.error.issues[0].message);
    }
    return publicUser(await usersRepository.updateProfile(userId, parsed.data));
  },
};
