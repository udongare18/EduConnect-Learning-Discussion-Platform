import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { usersRepository } from '../repositories/users.repository.js';
import { unauthenticated } from '../utils/graphql-errors.js';

function getBearerToken(header) {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? null;
}

export async function createContext({ req }) {
  const authorization = req.headers.authorization;
  const token = getBearerToken(authorization);
  let user = null;

  if (authorization && !token) {
    throw unauthenticated();
  }

  if (token) {
    let claims;
    try {
      claims = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: 'educonnect',
        audience: 'educonnect-web',
      });
      if (typeof claims === 'string' || typeof claims.sub !== 'string') {
        throw new Error('Invalid token subject.');
      }
    } catch {
      throw unauthenticated();
    }

    user = await usersRepository.findById(claims.sub);
    if (!user?.is_active) {
      throw unauthenticated();
    }
  }

  return { user };
}
